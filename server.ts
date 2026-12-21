import express, { Request, Response, NextFunction } from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 5;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const USERNAME_RE = /^[a-z0-9_.-]{3,24}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const VALID_HATS = new Set(['none', 'bone', 'palha', 'pescador']);
const VALID_PHASES = new Set([
  'idle',
  'charging',
  'casting',
  'waiting',
  'retrieving',
  'nibble',
  'bite',
  'fighting',
  'inspecting',
  'lost',
]);

// Server signing secret: reads from env or generates a strong in-memory fallback
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 days
const DATA_DIR = path.resolve(__dirname, 'data');
const ACCOUNTS_FILE = path.resolve(DATA_DIR, 'accounts.json');

type HatStyle = 'none' | 'bone' | 'palha' | 'pescador';

interface NetSkin {
  skinTone: string;
  shirtColor: string;
  shortsColor: string;
  hatStyle: HatStyle;
  hatColor: string;
  hairColor: string;
  glasses: boolean;
}

interface StoredProfile {
  uid: string;
  displayName: string;
  birthDate: string;
  skin: NetSkin;
}

interface StoredAccount {
  uid: string;
  username: string;
  salt: string;
  passwordHash: string;
  profile: StoredProfile | null;
  save: Record<string, unknown> | null;
  createdAt: number;
  updatedAt: number;
}

interface NetPlayer {
  id: string;
  uid: string;
  name: string;
  level: number;
  skin: NetSkin;
  x: number;
  y: number;
  z: number;
  yaw: number;
  rodId: string | null;
  phase: string;
  bx: number;
  by: number;
  bz: number;
  inBoat: boolean;
  sitting: boolean;
}

interface ClientConn {
  id: string;
  ws: WebSocket;
  roomId: string | null;
  lastStateAt: number;
  lastCatchAt: number;
  lastChatAt: number;
  player: NetPlayer | null;
}

interface Room {
  id: string;
  name: string;
  number: number;
  clients: Map<string, ClientConn>;
}

const accounts = new Map<string, StoredAccount>();
const authRateMap = new Map<string, { count: number; resetAt: number }>();
const rooms = new Map<string, Room>();
let nextClientNum = 1;
let nextRoomNum = 1;

function loadAccountsFromDisk(): void {
  try {
    if (!fs.existsSync(ACCOUNTS_FILE)) return;
    const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return;
    for (const entry of parsed) {
      if (
        entry &&
        typeof entry === 'object' &&
        typeof (entry as StoredAccount).username === 'string' &&
        typeof (entry as StoredAccount).uid === 'string'
      ) {
        const acc = entry as StoredAccount;
        accounts.set(acc.username.toLowerCase(), acc);
      }
    }
  } catch {
    // Start with empty store if unreadable
  }
}

function saveAccountsToDisk(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const resolvedTarget = path.resolve(ACCOUNTS_FILE);
    if (!resolvedTarget.startsWith(DATA_DIR + path.sep)) return;
    const tmpPath = path.resolve(DATA_DIR, `accounts.${process.pid}.tmp`);
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(tmpPath, JSON.stringify(Array.from(accounts.values())), 'utf8');
    fs.renameSync(tmpPath, resolvedTarget);
  } catch {
    // Keep serving from memory if disk is read-only
  }
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHex: string): boolean {
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function signToken(uid: string, username: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, username, exp: Date.now() + TOKEN_TTL_MS }),
    'utf8'
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: string; username: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      uid?: unknown;
      username?: unknown;
      exp?: unknown;
    };
    if (
      typeof parsed.uid !== 'string' ||
      typeof parsed.username !== 'string' ||
      typeof parsed.exp !== 'number' ||
      parsed.exp < Date.now()
    ) {
      return null;
    }
    return { uid: parsed.uid, username: parsed.username };
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token || null;
}

function checkRateLimit(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const entry = authRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    authRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 40) {
    res.status(429).json({ error: 'Muitas tentativas. Aguarde um minuto.' });
    return;
  }
  next();
}

function safeHex(val: unknown, fallback: string): string {
  return typeof val === 'string' && HEX_RE.test(val) ? val.toLowerCase() : fallback;
}

function safeNum(val: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof val === 'number' && Number.isFinite(val) ? val : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeSkin(raw: unknown): NetSkin {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const hatRaw = typeof obj.hatStyle === 'string' ? obj.hatStyle : 'palha';
  return {
    skinTone: safeHex(obj.skinTone, '#d6a37c'),
    shirtColor: safeHex(obj.shirtColor, '#2d6a4f'),
    shortsColor: safeHex(obj.shortsColor, '#3d4f5f'),
    hatStyle: (VALID_HATS.has(hatRaw) ? hatRaw : 'palha') as HatStyle,
    hatColor: safeHex(obj.hatColor, '#c9a459'),
    hairColor: safeHex(obj.hairColor, '#2a1c14'),
    glasses: Boolean(obj.glasses),
  };
}

function sanitizeProfile(uid: string, raw: unknown): StoredProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const displayName =
    typeof obj.displayName === 'string' ? obj.displayName.replace(/[\u0000-\u001F\u007F]/g, '').trim() : '';
  const birthDate = typeof obj.birthDate === 'string' ? obj.birthDate : '';
  if (displayName.length < 2 || displayName.length > 32) return null;
  if (!DATE_RE.test(birthDate)) return null;
  return {
    uid,
    displayName,
    birthDate,
    skin: sanitizeSkin(obj.skin),
  };
}

function sanitizeSavePayload(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const d = raw as Record<string, unknown>;
  const strArr = (v: unknown, max: number) =>
    Array.isArray(v)
      ? v.filter((x): x is string => typeof x === 'string' && x.length <= 40).slice(0, max)
      : [];
  const keepnet = Array.isArray(d.keepnet) ? d.keepnet.slice(0, 24) : [];
  const baitCounts =
    d.baitCounts && typeof d.baitCounts === 'object' && !Array.isArray(d.baitCounts)
      ? d.baitCounts
      : {};
  const rodReels =
    d.rodReels && typeof d.rodReels === 'object' && !Array.isArray(d.rodReels) ? d.rodReels : {};
  const fishIndex =
    d.fishIndex && typeof d.fishIndex === 'object' && !Array.isArray(d.fishIndex)
      ? d.fishIndex
      : {};
  return {
    money: Math.round(safeNum(d.money, 0, 99999999, 0)),
    xp: Math.round(safeNum(d.xp, 0, 999999999, 0)),
    totalCaught: Math.round(safeNum(d.totalCaught, 0, 9999999, 0)),
    equippedRod: typeof d.equippedRod === 'string' ? d.equippedRod.slice(0, 40) : null,
    ownedRods: strArr(d.ownedRods, 25),
    ownedReels: strArr(d.ownedReels, 25),
    rodReels,
    ownedBoats: strArr(d.ownedBoats, 15),
    equippedBoat: typeof d.equippedBoat === 'string' ? d.equippedBoat.slice(0, 40) : null,
    baitCounts,
    ownedLures: strArr(d.ownedLures, 25),
    equippedBait: typeof d.equippedBait === 'string' ? d.equippedBait.slice(0, 40) : 'minhoca',
    activeQuestId: typeof d.activeQuestId === 'string' ? d.activeQuestId.slice(0, 40) : null,
    activeQuestProgress: Math.round(safeNum(d.activeQuestProgress, 0, 1000, 0)),
    completedQuestIds: strArr(d.completedQuestIds, 60),
    keepnet,
    fishIndex,
  };
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    try {
      ws.send(JSON.stringify(payload));
    } catch {
      // ignore closed socket race
    }
  }
}

function broadcastRoom(room: Room, payload: Record<string, unknown>, excludeId?: string): void {
  const raw = JSON.stringify(payload);
  for (const [id, conn] of room.clients) {
    if (id === excludeId) continue;
    if (conn.ws.readyState === WebSocket.OPEN) {
      try {
        conn.ws.send(raw);
      } catch {
        // ignore closed socket race
      }
    }
  }
}

function pickOrCreateRoom(): Room {
  const openRooms: Room[] = [];
  for (const room of rooms.values()) {
    if (room.clients.size < MAX_PLAYERS_PER_ROOM) {
      openRooms.push(room);
    }
  }
  if (openRooms.length > 0) {
    // True random server matchmaking like Fishing Planet!
    return openRooms[Math.floor(Math.random() * openRooms.length)];
  }
  const num = nextRoomNum++;
  const id = `amz-${num}`;
  const room: Room = {
    id,
    name: `Amazônia #${num}`,
    number: num,
    clients: new Map(),
  };
  rooms.set(id, room);
  return room;
}

function removeFromRoom(conn: ClientConn): void {
  if (!conn.roomId) return;
  const room = rooms.get(conn.roomId);
  const oldRoomId = conn.roomId;
  conn.roomId = null;
  if (!room) return;
  room.clients.delete(conn.id);
  broadcastRoom(room, { type: 'player:left', id: conn.id, roomCount: room.clients.size });
  if (room.clients.size === 0) {
    rooms.delete(oldRoomId);
  }
}

loadAccountsFromDisk();

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '128kb' }));

  const server = http.createServer(app);

  app.get('/api/health', (_req, res) => {
    let totalPlayers = 0;
    for (const room of rooms.values()) {
      totalPlayers += room.clients.size;
    }
    res.json({
      status: 'ok',
      rooms: rooms.size,
      players: totalPlayers,
      maxPerRoom: MAX_PLAYERS_PER_ROOM,
    });
  });

  // In-game Account Registration (works 100% inside Capacitor APK & WebView — no Google/Email block!)
  app.post('/api/auth/register', checkRateLimit, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawUser = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!USERNAME_RE.test(rawUser)) {
      res.status(400).json({
        error: 'Usuário deve ter 3 a 24 letras, números ou _ . - (sem espaços).',
      });
      return;
    }
    if (password.length < 4 || password.length > 64) {
      res.status(400).json({ error: 'A senha precisa ter pelo menos 4 caracteres.' });
      return;
    }
    if (accounts.has(rawUser)) {
      res.status(409).json({ error: 'Esse usuário já existe. Mude para a aba Entrar.' });
      return;
    }

    const uid = `u_${crypto.randomBytes(10).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const now = Date.now();
    const account: StoredAccount = {
      uid,
      username: rawUser,
      salt,
      passwordHash: hashPassword(password, salt),
      profile: null,
      save: null,
      createdAt: now,
      updatedAt: now,
    };
    accounts.set(rawUser, account);
    saveAccountsToDisk();

    const token = signToken(account.uid, account.username);
    res.status(201).json({
      token,
      uid: account.uid,
      username: account.username,
      profile: account.profile,
      save: account.save,
    });
  });

  // In-game Account Login
  app.post('/api/auth/login', checkRateLimit, (req, res) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawUser = typeof body.username === 'string' ? body.username.trim().toLowerCase() : '';
    const password = typeof body.password === 'string' ? body.password : '';

    if (!rawUser || !password) {
      res.status(400).json({ error: 'Preencha usuário e senha.' });
      return;
    }

    const account = accounts.get(rawUser);
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      res.status(401).json({ error: 'Usuário ou senha incorretos.' });
      return;
    }

    const token = signToken(account.uid, account.username);
    res.json({
      token,
      uid: account.uid,
      username: account.username,
      profile: account.profile,
      save: account.save,
    });
  });

  function requireAuth(req: Request, res: Response): StoredAccount | null {
    const token = extractBearer(req);
    if (!token) {
      res.status(401).json({ error: 'Sessão inválida.' });
      return null;
    }
    const claims = verifyToken(token);
    if (!claims) {
      res.status(401).json({ error: 'Sessão expirada. Entre novamente.' });
      return null;
    }
    const account = accounts.get(claims.username);
    if (!account || account.uid !== claims.uid) {
      res.status(401).json({ error: 'Conta não encontrada.' });
      return null;
    }
    return account;
  }

  app.get('/api/me', (req, res) => {
    const account = requireAuth(req, res);
    if (!account) return;
    res.json({
      uid: account.uid,
      username: account.username,
      profile: account.profile,
      save: account.save,
    });
  });

  app.put('/api/profile', (req, res) => {
    const account = requireAuth(req, res);
    if (!account) return;
    const clean = sanitizeProfile(account.uid, req.body);
    if (!clean) {
      res.status(400).json({ error: 'Nome ou data de nascimento inválidos.' });
      return;
    }
    account.profile = clean;
    account.updatedAt = Date.now();
    saveAccountsToDisk();
    res.json({ ok: true, profile: clean });
  });

  app.put('/api/save', (req, res) => {
    const account = requireAuth(req, res);
    if (!account) return;
    const cleanSave = sanitizeSavePayload(req.body);
    if (!cleanSave) {
      res.status(400).json({ error: 'Dados de progresso inválidos.' });
      return;
    }
    account.save = cleanSave;
    account.updatedAt = Date.now();
    saveAccountsToDisk();
    res.json({ ok: true });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // HMR is disabled in this runtime: serve Vite's client API stubs without opening an HMR WebSocket.
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
const linkSheetsMap = new Map();
if ("document" in globalThis) {
  document.querySelectorAll("style[data-vite-dev-id]").forEach((el) => {
    sheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
  document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id]').forEach((el) => {
    linkSheetsMap.set(el.getAttribute("data-vite-dev-id"), el);
  });
}
export function updateStyle(id, content) {
  if (linkSheetsMap.has(id)) return;
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    document.head.appendChild(style);
  } else if (style.textContent !== content) {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  if (linkSheetsMap.has(id)) {
    document.querySelectorAll('link[rel="stylesheet"][data-vite-dev-id="' + CSS.escape(id) + '"]').forEach((el) => el.remove());
    linkSheetsMap.delete(id);
  }
  const style = sheetsMap.get(id);
  if (style && style.parentNode) style.parentNode.removeChild(style);
  sheetsMap.delete(id);
}
export function createHotContext() {
  const noop = () => {};
  return {
    data: {},
    accept: noop,
    acceptExports: noop,
    dispose: noop,
    prune: noop,
    decline: noop,
    invalidate: noop,
    on: noop,
    off: noop,
    send: noop,
  };
}
export function injectQuery(url) { return url; }
export class ErrorOverlay extends HTMLElement {}
`);
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Real-time low-latency WebSocket server on the exact same port (3000)
  const wss = new WebSocketServer({ noServer: true, perMessageDeflate: false });
  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (reqUrl.pathname === '/ws') {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit('connection', ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket) => {
    const conn: ClientConn = {
      id: `p_${Date.now().toString(36)}_${nextClientNum++}`,
      ws,
      roomId: null,
      lastStateAt: 0,
      lastCatchAt: 0,
      lastChatAt: 0,
      player: null,
    };

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = msg.type;

      if (type === 'ping') {
        sendJson(ws, { type: 'pong', t: typeof msg.t === 'number' ? msg.t : Date.now() });
        return;
      }

      if (type === 'join') {
        removeFromRoom(conn);
        const room = pickOrCreateRoom();
        const rawName = typeof msg.name === 'string' ? msg.name.trim() : 'Pescador';
        const name = (rawName.length >= 2 ? rawName : 'Pescador').slice(0, 32);
        const uid = typeof msg.uid === 'string' ? msg.uid.slice(0, 128) : conn.id;
        const level = Math.round(safeNum(msg.level, 1, 100, 1));
        const skin = sanitizeSkin(msg.skin);

        const player: NetPlayer = {
          id: conn.id,
          uid,
          name,
          level,
          skin,
          x: safeNum(msg.x, -120, 120, 0),
          y: safeNum(msg.y, -5, 25, 1.15),
          z: safeNum(msg.z, -120, 120, 11.4),
          yaw: safeNum(msg.yaw, -Math.PI * 4, Math.PI * 4, 0),
          rodId: typeof msg.rodId === 'string' ? msg.rodId.slice(0, 40) : null,
          phase: typeof msg.phase === 'string' && VALID_PHASES.has(msg.phase) ? msg.phase : 'idle',
          bx: 0,
          by: 0,
          bz: 0,
          inBoat: Boolean(msg.inBoat),
          sitting: Boolean(msg.sitting),
        };

        conn.player = player;
        conn.roomId = room.id;
        room.clients.set(conn.id, conn);

        const others: NetPlayer[] = [];
        for (const [otherId, otherConn] of room.clients) {
          if (otherId !== conn.id && otherConn.player) {
            others.push(otherConn.player);
          }
        }

        sendJson(ws, {
          type: 'room:init',
          selfId: conn.id,
          roomId: room.id,
          roomName: room.name,
          maxPlayers: MAX_PLAYERS_PER_ROOM,
          roomCount: room.clients.size,
          players: others,
        });

        broadcastRoom(
          room,
          {
            type: 'player:joined',
            player,
            roomCount: room.clients.size,
          },
          conn.id
        );
        return;
      }

      if (!conn.roomId || !conn.player) return;
      const room = rooms.get(conn.roomId);
      if (!room) return;

      if (type === 'state') {
        const now = Date.now();
        // Server-side rate cap (~18 Hz max) to keep ping crisp & prevent spam
        if (now - conn.lastStateAt < 50) return;
        conn.lastStateAt = now;

        const p = conn.player;
        p.x = safeNum(msg.x, -120, 120, p.x);
        p.y = safeNum(msg.y, -5, 25, p.y);
        p.z = safeNum(msg.z, -120, 120, p.z);
        p.yaw = safeNum(msg.yaw, -Math.PI * 4, Math.PI * 4, p.yaw);
        p.rodId = typeof msg.rodId === 'string' ? msg.rodId.slice(0, 40) : null;
        p.phase = typeof msg.phase === 'string' && VALID_PHASES.has(msg.phase) ? msg.phase : 'idle';
        p.bx = safeNum(msg.bx, -140, 140, 0);
        p.by = safeNum(msg.by, -12, 20, 0);
        p.bz = safeNum(msg.bz, -140, 140, 0);
        p.inBoat = Boolean(msg.inBoat);
        p.sitting = Boolean(msg.sitting);

        broadcastRoom(
          room,
          {
            type: 'player:state',
            id: conn.id,
            x: p.x,
            y: p.y,
            z: p.z,
            yaw: p.yaw,
            rodId: p.rodId,
            phase: p.phase,
            bx: p.bx,
            by: p.by,
            bz: p.bz,
            inBoat: p.inBoat,
            sitting: p.sitting,
          },
          conn.id
        );
        return;
      }

      if (type === 'profile') {
        const rawName = typeof msg.name === 'string' ? msg.name.trim() : conn.player.name;
        conn.player.name = (rawName.length >= 2 ? rawName : conn.player.name).slice(0, 32);
        conn.player.level = Math.round(safeNum(msg.level, 1, 100, conn.player.level));
        conn.player.skin = sanitizeSkin(msg.skin);
        broadcastRoom(room, { type: 'player:joined', player: conn.player, roomCount: room.clients.size }, conn.id);
        return;
      }

      if (type === 'catch') {
        const now = Date.now();
        if (now - conn.lastCatchAt < 1200) return;
        conn.lastCatchAt = now;
        const fishName = typeof msg.fishName === 'string' ? msg.fishName.slice(0, 40) : 'Peixe';
        const weightKg = safeNum(msg.weightKg, 0.05, 500, 0.5);
        broadcastRoom(
          room,
          {
            type: 'room:catch',
            id: conn.id,
            name: conn.player.name,
            fishName,
            weightKg: Math.round(weightKg * 100) / 100,
          },
          conn.id
        );
        return;
      }

      if (type === 'chat') {
        const now = Date.now();
        if (now - conn.lastChatAt < 500) return;
        const raw = typeof msg.text === 'string' ? msg.text : '';
        // Strip control characters while preserving full Unicode / emojis
        const clean = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 160);
        if (!clean) return;
        conn.lastChatAt = now;
        const msgId = `m_${now.toString(36)}_${nextClientNum++}`;
        broadcastRoom(room, {
          type: 'room:chat',
          msgId,
          senderId: conn.id,
          senderUid: conn.player.uid,
          senderName: conn.player.name,
          senderLevel: conn.player.level,
          text: clean,
          ts: now,
        });
      }
    });

    ws.on('close', () => {
      removeFromRoom(conn);
    });
    ws.on('error', () => {
      removeFromRoom(conn);
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Rio Selvagem online server running on http://0.0.0.0:${PORT}`);
  });
}

void startServer();
