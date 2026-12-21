import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import { DEFAULT_SETTINGS, createInitialSave } from './storage';
import {
  ArtificialLureId,
  BoatId,
  FishId,
  FishIndexEntry,
  KeptFish,
  NaturalBaitId,
  PlayerHatStyle,
  PlayerProfile,
  PlayerSkin,
  ReelId,
  RodId,
  SaveData,
} from './types';

export const DEFAULT_SKIN: PlayerSkin = {
  skinTone: '#d6a37c',
  shirtColor: '#2d6a4f',
  shortsColor: '#3d4f5f',
  hatStyle: 'palha',
  hatColor: '#c9a459',
  hairColor: '#2a1c14',
  glasses: false,
};

export const SKIN_TONES = [
  { label: 'Clara', hex: '#f1c7a6' },
  { label: 'Dourada', hex: '#e2b187' },
  { label: 'Parda', hex: '#d6a37c' },
  { label: 'Canela', hex: '#b67d52' },
  { label: 'Castanha', hex: '#8f5b37' },
  { label: 'Escura', hex: '#5e3a23' },
];

export const SHIRT_COLORS = [
  { label: 'Verde Mata', hex: '#2d6a4f' },
  { label: 'Bege Linho', hex: '#e2d7be' },
  { label: 'Vermelho Rio', hex: '#9e3226' },
  { label: 'Azul Fundo', hex: '#264f73' },
  { label: 'Ocre Barro', hex: '#b8762c' },
  { label: 'Cinza Pedra', hex: '#4b555c' },
  { label: 'Preto Noite', hex: '#242220' },
  { label: 'Mostarda', hex: '#c79a2b' },
];

export const SHORTS_COLORS = [
  { label: 'Jeans', hex: '#3d4f5f' },
  { label: 'Cáqui', hex: '#8c7751' },
  { label: 'Musgo', hex: '#465839' },
  { label: 'Marrom', hex: '#543c2a' },
  { label: 'Chumbo', hex: '#2c2f33' },
  { label: 'Areia', hex: '#c2b08d' },
];

export const HAIR_COLORS = [
  { label: 'Preto', hex: '#1c1714' },
  { label: 'Castanho', hex: '#4a2e1b' },
  { label: 'Ruivo', hex: '#8c3d1e' },
  { label: 'Loiro', hex: '#c9a155' },
  { label: 'Grisalho', hex: '#8f8b84' },
  { label: 'Branco', hex: '#d9d4cb' },
];

export const HAT_COLORS = [
  { label: 'Palha', hex: '#c9a459' },
  { label: 'Verde', hex: '#2f5940' },
  { label: 'Vermelho', hex: '#a63326' },
  { label: 'Azul', hex: '#264d70' },
  { label: 'Caqui', hex: '#7a6747' },
  { label: 'Preto', hex: '#242220' },
];

export const HAT_STYLES: { id: PlayerHatStyle; label: string }[] = [
  { id: 'palha', label: 'Palha' },
  { id: 'bone', label: 'Boné' },
  { id: 'pescador', label: 'Pescador' },
  { id: 'none', label: 'Sem chapéu' },
];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const VALID_HATS: PlayerHatStyle[] = ['none', 'bone', 'palha', 'pescador'];

export function sanitizeHex(value: unknown, fallback: string): string {
  return typeof value === 'string' && HEX_RE.test(value) ? value.toLowerCase() : fallback;
}

export function sanitizeSkin(raw: Partial<PlayerSkin> | null | undefined): PlayerSkin {
  const hatStyle: PlayerHatStyle =
    raw?.hatStyle && VALID_HATS.includes(raw.hatStyle) ? raw.hatStyle : DEFAULT_SKIN.hatStyle;
  return {
    skinTone: sanitizeHex(raw?.skinTone, DEFAULT_SKIN.skinTone),
    shirtColor: sanitizeHex(raw?.shirtColor, DEFAULT_SKIN.shirtColor),
    shortsColor: sanitizeHex(raw?.shortsColor, DEFAULT_SKIN.shortsColor),
    hatStyle,
    hatColor: sanitizeHex(raw?.hatColor, DEFAULT_SKIN.hatColor),
    hairColor: sanitizeHex(raw?.hairColor, DEFAULT_SKIN.hairColor),
    glasses: typeof raw?.glasses === 'boolean' ? raw.glasses : DEFAULT_SKIN.glasses,
  };
}

export async function loadPlayerProfile(uid: string): Promise<PlayerProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid,
      displayName: typeof d.displayName === 'string' ? d.displayName : 'Pescador',
      birthDate: typeof d.birthDate === 'string' ? d.birthDate : '2000-01-01',
      skin: sanitizeSkin(d.skin as Partial<PlayerSkin> | undefined),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createPlayerProfile(profile: PlayerProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  const cleanName = profile.displayName.trim().slice(0, 32);
  const cleanSkin = sanitizeSkin(profile.skin);
  try {
    await setDoc(doc(db, 'users', profile.uid), {
      uid: profile.uid,
      displayName: cleanName,
      birthDate: profile.birthDate,
      skin: cleanSkin,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updatePlayerProfile(profile: PlayerProfile): Promise<void> {
  const path = `users/${profile.uid}`;
  const cleanName = profile.displayName.trim().slice(0, 32);
  const cleanSkin = sanitizeSkin(profile.skin);
  try {
    await updateDoc(doc(db, 'users', profile.uid), {
      displayName: cleanName,
      birthDate: profile.birthDate,
      skin: cleanSkin,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadCloudSave(uid: string): Promise<SaveData | null> {
  const path = `users/${uid}/saves/main`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'saves', 'main'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const base = createInitialSave();
    const baitCounts: Record<NaturalBaitId, number> = {
      ...base.baitCounts,
      ...((d.baitCounts as Partial<Record<NaturalBaitId, number>> | undefined) ?? {}),
    };
    return {
      money: typeof d.money === 'number' && Number.isFinite(d.money) ? Math.max(0, d.money) : base.money,
      xp: typeof d.xp === 'number' && Number.isFinite(d.xp) ? Math.max(0, d.xp) : 0,
      totalCaught: typeof d.totalCaught === 'number' ? Math.max(0, d.totalCaught) : 0,
      ownedRods: Array.isArray(d.ownedRods) ? (d.ownedRods as RodId[]) : [],
      equippedRod: typeof d.equippedRod === 'string' ? (d.equippedRod as RodId) : null,
      ownedReels: Array.isArray(d.ownedReels) ? (d.ownedReels as ReelId[]) : [],
      rodReels: (d.rodReels as Partial<Record<RodId, ReelId>> | undefined) ?? {},
      ownedBoats: Array.isArray(d.ownedBoats) ? (d.ownedBoats as BoatId[]) : [],
      equippedBoat: typeof d.equippedBoat === 'string' ? (d.equippedBoat as BoatId) : null,
      baitCounts,
      ownedLures: Array.isArray(d.ownedLures) ? (d.ownedLures as ArtificialLureId[]) : [],
      equippedBait: typeof d.equippedBait === 'string' ? (d.equippedBait as SaveData['equippedBait']) : 'minhoca',
      keepnet: Array.isArray(d.keepnet) ? (d.keepnet as KeptFish[]) : [],
      fishIndex: (d.fishIndex as Partial<Record<FishId, FishIndexEntry>> | undefined) ?? {},
      activeQuestId: typeof d.activeQuestId === 'string' ? d.activeQuestId : null,
      activeQuestProgress: typeof d.activeQuestProgress === 'number' ? Math.max(0, d.activeQuestProgress) : 0,
      completedQuestIds: Array.isArray(d.completedQuestIds) ? (d.completedQuestIds as string[]) : [],
      settings: { ...DEFAULT_SETTINGS },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function persistCloudSave(uid: string, save: SaveData): Promise<void> {
  const path = `users/${uid}/saves/main`;
  const payload = {
    uid,
    money: Math.min(99999999, Math.max(0, Math.round(save.money))),
    xp: Math.min(999999999, Math.max(0, Math.round(save.xp))),
    totalCaught: Math.min(9999999, Math.max(0, Math.round(save.totalCaught))),
    equippedRod: save.equippedRod ?? null,
    ownedRods: save.ownedRods.slice(0, 20),
    ownedReels: save.ownedReels.slice(0, 20),
    rodReels: save.rodReels,
    ownedBoats: save.ownedBoats.slice(0, 10),
    equippedBoat: save.equippedBoat ?? null,
    baitCounts: save.baitCounts,
    ownedLures: save.ownedLures.slice(0, 20),
    equippedBait: save.equippedBait,
    activeQuestId: save.activeQuestId ?? null,
    activeQuestProgress: Math.min(1000, Math.max(0, Math.round(save.activeQuestProgress))),
    completedQuestIds: save.completedQuestIds.slice(0, 50),
    keepnet: save.keepnet.slice(0, 24),
    fishIndex: save.fishIndex,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'users', uid, 'saves', 'main'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}
