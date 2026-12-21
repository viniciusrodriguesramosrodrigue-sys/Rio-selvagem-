import { isArtificialLure, isSpinningRodId } from './catalog';
import { ArtificialLureId, GameSettings, NaturalBaitId, ReelId, RodId, SaveData } from './types';

const STORAGE_KEY = 'rio_selvagem_save_v3';

export const DEFAULT_SETTINGS: GameSettings = {
  performanceMode: 'equilibrado',
  showFps: true,
  soundVolume: 0.78,
  waterVolume: 0.55,
  cameraSensitivity: 1.0,
  invertY: false,
};

const VALID_RODS: RodId[] = [
  'bambu',
  'molinete_1',
  'molinete_2',
  'molinete_3',
  'molinete_4',
  'molinete_5',
  'exclusiva_caboclo',
  'exclusiva_explosiva',
  'exclusiva_lenda',
];

const VALID_REELS: ReelId[] = [
  'carretel_1',
  'carretel_2',
  'carretel_3',
  'carretel_4',
  'carretel_5',
];

export function createInitialSave(): SaveData {
  // Start with ONLY 15 minhocas and NO rod — visit Seu Zé to claim the free starter Vara de Bambu!
  const baitCounts: Record<NaturalBaitId, number> = {
    minhoca: 15,
    fruta: 0,
    carne: 0,
    figado: 0,
    peixe_vivo: 0,
  };

  return {
    money: 50,
    ownedRods: [],
    equippedRod: null,
    ownedReels: [],
    rodReels: {},
    ownedBoats: [],
    equippedBoat: null,
    baitCounts,
    ownedLures: [] as ArtificialLureId[],
    equippedBait: 'minhoca',
    keepnet: [],
    fishIndex: {},
    totalCaught: 0,
    xp: 0,
    activeQuestId: null,
    activeQuestProgress: 0,
    completedQuestIds: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const base = createInitialSave();
    const ownedRods = Array.isArray(parsed.ownedRods)
      ? parsed.ownedRods.filter((r): r is RodId => VALID_RODS.includes(r))
      : [];
    const equippedRod =
      parsed.equippedRod && ownedRods.includes(parsed.equippedRod)
        ? parsed.equippedRod
        : ownedRods[0] ?? null;

    const ownedReels = Array.isArray(parsed.ownedReels)
      ? parsed.ownedReels.filter((r): r is ReelId => VALID_REELS.includes(r))
      : [];
    const rodReels: Partial<Record<RodId, ReelId>> = {};
    if (parsed.rodReels && typeof parsed.rodReels === 'object') {
      for (const [rodKey, reelVal] of Object.entries(parsed.rodReels)) {
        if (VALID_RODS.includes(rodKey as RodId) && VALID_REELS.includes(reelVal as ReelId) && ownedReels.includes(reelVal as ReelId)) {
          rodReels[rodKey as RodId] = reelVal as ReelId;
        }
      }
    }

    const ownedLures = Array.isArray(parsed.ownedLures) ? parsed.ownedLures : [];
    const baitCounts = { ...base.baitCounts, ...(parsed.baitCounts ?? {}) };
    let equippedBait = parsed.equippedBait ?? 'minhoca';
    const isLureEquipped = isArtificialLure(equippedBait);
    if (isSpinningRodId(equippedRod) && !isLureEquipped && ownedLures.length > 0) {
      equippedBait = ownedLures[0];
    } else if (equippedRod === 'bambu' && isLureEquipped) {
      const order: NaturalBaitId[] = ['minhoca', 'fruta', 'carne', 'figado', 'peixe_vivo'];
      equippedBait = order.find((b) => (baitCounts[b] ?? 0) > 0) ?? 'minhoca';
    }

    return {
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? parsed.money : base.money,
      ownedRods,
      equippedRod,
      ownedReels,
      rodReels,
      ownedBoats: Array.isArray(parsed.ownedBoats) ? parsed.ownedBoats : [],
      equippedBoat: parsed.equippedBoat ?? null,
      baitCounts,
      ownedLures,
      equippedBait,
      keepnet: Array.isArray(parsed.keepnet) ? parsed.keepnet : [],
      fishIndex: parsed.fishIndex ?? {},
      totalCaught: typeof parsed.totalCaught === 'number' ? parsed.totalCaught : 0,
      xp: typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, parsed.xp) : 0,
      activeQuestId: typeof parsed.activeQuestId === 'string' ? parsed.activeQuestId : null,
      activeQuestProgress:
        typeof parsed.activeQuestProgress === 'number' && Number.isFinite(parsed.activeQuestProgress)
          ? Math.max(0, parsed.activeQuestProgress)
          : 0,
      completedQuestIds: Array.isArray(parsed.completedQuestIds) ? parsed.completedQuestIds : [],
      settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
    };
  } catch {
    return createInitialSave();
  }
}

export function persistSave(data: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function clearSave(): SaveData {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return createInitialSave();
}
