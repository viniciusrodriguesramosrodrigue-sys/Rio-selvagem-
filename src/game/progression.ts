import { FishSpecies } from './types';

export const MAX_LEVEL = 100;

/**
 * Challenging XP curve up to Level 100.
 * Lvl 1→2 = 95 XP, Lvl 10→11 ≈ 3,660 XP, Lvl 50→51 ≈ 47,200 XP, Lvl 99→100 ≈ 140,800 XP.
 */
export function xpForNextLevel(level: number): number {
  if (level >= MAX_LEVEL) return 0;
  const clamped = Math.max(1, Math.floor(level));
  return Math.round(95 * Math.pow(clamped, 1.59));
}

export interface LevelProgress {
  level: number;
  currentXp: number;
  nextLevelXp: number;
  progress: number;
  totalXp: number;
  isMax: boolean;
}

export function getLevelFromTotalXp(totalXp: number): LevelProgress {
  let remaining = Math.max(0, Math.floor(Number.isFinite(totalXp) ? totalXp : 0));
  let level = 1;

  while (level < MAX_LEVEL) {
    const need = xpForNextLevel(level);
    if (remaining < need) {
      return {
        level,
        currentXp: remaining,
        nextLevelXp: need,
        progress: need > 0 ? remaining / need : 1,
        totalXp: Math.max(0, Math.floor(totalXp)),
        isMax: false,
      };
    }
    remaining -= need;
    level += 1;
  }

  return {
    level: MAX_LEVEL,
    currentXp: 0,
    nextLevelXp: 0,
    progress: 1,
    totalXp: Math.max(0, Math.floor(totalXp)),
    isMax: true,
  };
}

/**
 * Modest, earned XP per fish catch scaled by species difficulty, stamina, pull power, and weight.
 * Small species (Tilápia) ~8–20 XP; mid predators (Tucunaré/Dourado) ~22–68 XP;
 * giants (Pirarucu/Piraíba/Jaú) ~65–210 XP so reaching Level 100 takes real dedication.
 */
export function calcFishXp(species: FishSpecies, weightKg: number, isNight: boolean): number {
  const difficulty =
    species.pullPower * 16 +
    species.stamina * 8 +
    Math.pow(species.maxWeightKg, 0.42) * 3.4;
  const weightRatio = Math.max(
    0,
    Math.min(1, (weightKg - species.minWeightKg) / Math.max(0.1, species.maxWeightKg - species.minWeightKg))
  );
  const weightBonus = Math.pow(weightKg, 0.48) * 5.2 + weightRatio * 18;
  const nightBonus = isNight && (species.activityPeriod === 'noturno' || species.activityPeriod === 'crepuscular') ? 1.14 : 1.0;

  // Deliberately modest scaling so Level 100 feels prestigious and tough!
  const raw = (difficulty * 0.46 + weightBonus * 0.58) * nightBonus;
  return Math.max(6, Math.round(raw));
}
