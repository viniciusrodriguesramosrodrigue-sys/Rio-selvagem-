import { sanitizeSkin } from './profileService';
import { createInitialSave, DEFAULT_SETTINGS } from './storage';
import {
  ArtificialLureId,
  BoatId,
  FishId,
  FishIndexEntry,
  KeptFish,
  NaturalBaitId,
  PlayerProfile,
  ReelId,
  RodId,
  SaveData,
} from './types';

export interface GameSession {
  uid: string;
  username: string;
  mode: 'server' | 'local';
  profile: PlayerProfile | null;
  save: SaveData | null;
}

const USERNAME_RE = /^[a-z0-9_.-]{3,24}$/;
const LOCAL_ACCOUNTS_KEY = 'rio_selvagem_local_accounts_v1';

// Server bearer token kept strictly in JS memory (never written to localStorage/sessionStorage)
let memoryToken: string | null = null;

interface LocalAccountRecord {
  uid: string;
  username: string;
  salt: string;
  passwordHash: string;
  profile: PlayerProfile | null;
  save: Partial<SaveData> | null;
}

function getApiBase(): string {
  const raw = (import.meta.env.VITE_SERVER_URL as string | undefined) ?? '';
  return raw.trim().replace(/\/+$/, '');
}

function normalizeSave(uid: string, raw: Partial<SaveData> | null | undefined): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const base = createInitialSave();
  const baitCounts: Record<NaturalBaitId, number> = {
    ...base.baitCounts,
    ...((raw.baitCounts as Partial<Record<NaturalBaitId, number>> | undefined) ?? {}),
  };
  return {
    money: typeof raw.money === 'number' && Number.isFinite(raw.money) ? Math.max(0, raw.money) : base.money,
    xp: typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, raw.xp) : 0,
    totalCaught: typeof raw.totalCaught === 'number' ? Math.max(0, raw.totalCaught) : 0,
    ownedRods: Array.isArray(raw.ownedRods) ? (raw.ownedRods as RodId[]) : [],
    equippedRod: typeof raw.equippedRod === 'string' ? (raw.equippedRod as RodId) : null,
    ownedReels: Array.isArray(raw.ownedReels) ? (raw.ownedReels as ReelId[]) : [],
    rodReels: (raw.rodReels as Partial<Record<RodId, ReelId>> | undefined) ?? {},
    ownedBoats: Array.isArray(raw.ownedBoats) ? (raw.ownedBoats as BoatId[]) : [],
    equippedBoat: typeof raw.equippedBoat === 'string' ? (raw.equippedBoat as BoatId) : null,
    baitCounts,
    ownedLures: Array.isArray(raw.ownedLures) ? (raw.ownedLures as ArtificialLureId[]) : [],
    equippedBait: typeof raw.equippedBait === 'string' ? (raw.equippedBait as SaveData['equippedBait']) : 'minhoca',
    keepnet: Array.isArray(raw.keepnet) ? (raw.keepnet as KeptFish[]) : [],
    fishIndex: (raw.fishIndex as Partial<Record<FishId, FishIndexEntry>> | undefined) ?? {},
    activeQuestId: typeof raw.activeQuestId === 'string' ? raw.activeQuestId : null,
    activeQuestProgress: typeof raw.activeQuestProgress === 'number' ? Math.max(0, raw.activeQuestProgress) : 0,
    completedQuestIds: Array.isArray(raw.completedQuestIds) ? (raw.completedQuestIds as string[]) : [],
    settings: { ...DEFAULT_SETTINGS },
  };
  void uid;
}

function normalizeProfile(uid: string, raw: unknown): PlayerProfile | null {
  if (!raw || typeof raw !== 'object') return null;
  const d = raw as Record<string, unknown>;
  if (typeof d.displayName !== 'string' || d.displayName.trim().length < 2) return null;
  return {
    uid,
    displayName: d.displayName.trim().slice(0, 32),
    birthDate: typeof d.birthDate === 'string' ? d.birthDate : '2005-01-01',
    skin: sanitizeSkin(d.skin as Partial<PlayerProfile['skin']> | undefined),
  };
}

function readLocalAccounts(): Record<string, LocalAccountRecord> {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, LocalAccountRecord>) : {};
  } catch {
    return {};
  }
}

function writeLocalAccounts(map: Record<string, LocalAccountRecord>): void {
  try {
    localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage quota errors
  }
}

function randomHex(bytes: number): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hashLocalPassword(password: string, salt: string): Promise<string> {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function validateCredentials(
  username: string,
  password: string
): { cleanUser: string; error: string | null } {
  const cleanUser = username.trim().toLowerCase();
  if (!USERNAME_RE.test(cleanUser)) {
    return {
      cleanUser,
      error: 'Use 3 a 24 letras, números ou _ . - (sem espaços).',
    };
  }
  if (password.length < 4 || password.length > 64) {
    return {
      cleanUser,
      error: 'A senha precisa ter pelo menos 4 caracteres.',
    };
  }
  return { cleanUser, error: null };
}

async function tryServerAuth(
  endpoint: '/api/auth/register' | '/api/auth/login',
  username: string,
  password: string
): Promise<{ ok: true; session: GameSession } | { ok: false; fatal: boolean; error: string }> {
  const base = getApiBase();
  try {
    const res = await fetch(`${base}${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, fatal: false, error: 'Servidor indisponível.' };
    }
    const data = (await res.json()) as {
      token?: string;
      uid?: string;
      username?: string;
      profile?: unknown;
      save?: Partial<SaveData> | null;
      error?: string;
    };
    if (!res.ok) {
      return {
        ok: false,
        fatal: res.status >= 400 && res.status < 500 && res.status !== 404,
        error: data.error || 'Não foi possível entrar agora.',
      };
    }
    if (!data.token || !data.uid || !data.username) {
      return { ok: false, fatal: false, error: 'Resposta inválida do servidor.' };
    }
    memoryToken = data.token;
    return {
      ok: true,
      session: {
        uid: data.uid,
        username: data.username,
        mode: 'server',
        profile: normalizeProfile(data.uid, data.profile),
        save: normalizeSave(data.uid, data.save),
      },
    };
  } catch {
    return { ok: false, fatal: false, error: 'Sem servidor.' };
  }
}

export async function registerGameAccount(username: string, password: string): Promise<GameSession> {
  const { cleanUser, error } = validateCredentials(username, password);
  if (error) throw new Error(error);

  const serverRes = await tryServerAuth('/api/auth/register', cleanUser, password);
  if (serverRes.ok) return serverRes.session;
  if (serverRes.fatal) throw new Error(serverRes.error);

  // Offline / standalone Capacitor APK fallback so player can ALWAYS create an account and play
  const all = readLocalAccounts();
  if (all[cleanUser]) {
    throw new Error('Esse usuário já existe neste celular. Mude para Entrar.');
  }
  const uid = `loc_${randomHex(8)}`;
  const salt = randomHex(12);
  const passwordHash = await hashLocalPassword(password, salt);
  all[cleanUser] = {
    uid,
    username: cleanUser,
    salt,
    passwordHash,
    profile: null,
    save: null,
  };
  writeLocalAccounts(all);
  memoryToken = null;
  return { uid, username: cleanUser, mode: 'local', profile: null, save: null };
}

export async function loginGameAccount(username: string, password: string): Promise<GameSession> {
  const cleanUser = username.trim().toLowerCase();
  if (!cleanUser || !password) {
    throw new Error('Preencha usuário e senha.');
  }

  const serverRes = await tryServerAuth('/api/auth/login', cleanUser, password);
  if (serverRes.ok) return serverRes.session;
  if (serverRes.fatal) throw new Error(serverRes.error);

  const all = readLocalAccounts();
  const record = all[cleanUser];
  if (!record) {
    throw new Error('Usuário não encontrado. Clique em Criar.');
  }
  const checkHash = await hashLocalPassword(password, record.salt);
  if (checkHash !== record.passwordHash) {
    throw new Error('Usuário ou senha incorretos.');
  }
  memoryToken = null;
  return {
    uid: record.uid,
    username: record.username,
    mode: 'local',
    profile: normalizeProfile(record.uid, record.profile),
    save: normalizeSave(record.uid, record.save),
  };
}

export async function saveGameProfile(session: GameSession, profile: PlayerProfile): Promise<void> {
  const cleanProfile: PlayerProfile = {
    uid: session.uid,
    displayName: profile.displayName.trim().slice(0, 32),
    birthDate: profile.birthDate,
    skin: sanitizeSkin(profile.skin),
  };

  if (session.mode === 'server' && memoryToken) {
    const res = await fetch(`${getApiBase()}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memoryToken}`,
      },
      body: JSON.stringify(cleanProfile),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || 'Não foi possível salvar seu perfil.');
    }
    return;
  }

  const all = readLocalAccounts();
  const record = all[session.username];
  if (record) {
    record.profile = cleanProfile;
    writeLocalAccounts(all);
  }
}

export async function saveGameProgress(session: GameSession, save: SaveData): Promise<void> {
  if (session.mode === 'server' && memoryToken) {
    await fetch(`${getApiBase()}/api/save`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${memoryToken}`,
      },
      body: JSON.stringify(save),
    }).catch(() => {});
    return;
  }

  const all = readLocalAccounts();
  const record = all[session.username];
  if (record) {
    record.save = { ...save, settings: { ...DEFAULT_SETTINGS } };
    writeLocalAccounts(all);
  }
}

export function logoutGameAccount(): void {
  memoryToken = null;
}
