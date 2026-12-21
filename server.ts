import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_PLAYERS_PER_ROOM = 5;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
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

const rooms = new Map<string, Room>();
let nextClientNum = 1;
let nextRoomNum = 1;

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

async function startServer(): Promise<void> {
  const app = express();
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

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Real-time low-latency WebSocket server on the exact same port (3000)
  const wss = new WebSocketServer({ server, path: '/ws', perMessageDeflate: false });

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
