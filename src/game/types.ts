export type RodId =
  | 'bambu'
  | 'molinete_1'
  | 'molinete_2'
  | 'molinete_3'
  | 'molinete_4'
  | 'molinete_5'
  | 'exclusiva_caboclo'
  | 'exclusiva_explosiva'
  | 'exclusiva_lenda';

export type ReelId =
  | 'carretel_1'
  | 'carretel_2'
  | 'carretel_3'
  | 'carretel_4'
  | 'carretel_5';

export type NaturalBaitId =
  | 'minhoca'
  | 'fruta'
  | 'carne'
  | 'figado'
  | 'peixe_vivo';

export type ArtificialLureId =
  | 'helice'
  | 'popper'
  | 'meia_agua'
  | 'jig'
  | 'colher'
  | 'sapo_selvagem'
  | 'helice_furia';

export type BaitId = NaturalBaitId | ArtificialLureId;

export type BoatId = 'canoa' | 'voadeira';

export type FishId =
  | 'piranha'
  | 'pirarucu'
  | 'pirarara'
  | 'tambaqui'
  | 'jau'
  | 'pintado'
  | 'dourado'
  | 'matrinxa'
  | 'tilapia'
  | 'traira'
  | 'trairao'
  | 'tucunare'
  // 10 new Amazonian species (total = 22!)
  | 'aruana'
  | 'pacu'
  | 'piraiba'
  | 'cachara'
  | 'cachorra'
  | 'apaiari'
  | 'bicuda'
  | 'curimbata'
  | 'pescada'
  | 'jacunda';

export type HabitatZone = 'margem' | 'meio' | 'fundo' | 'lagoa';

export type ActivityPeriod = 'diurno' | 'noturno' | 'crepuscular' | 'ambos';

export type PerformanceMode = 'economico' | 'equilibrado' | 'alto';

export type FishingPhase =
  | 'idle'
  | 'charging'
  | 'casting'
  | 'waiting'
  | 'retrieving'
  | 'nibble'
  | 'bite'
  | 'fighting'
  | 'inspecting'
  | 'lost';

export interface FishSpecies {
  id: FishId;
  name: string;
  scientificName: string;
  minWeightKg: number;
  maxWeightKg: number;
  minLengthCm: number;
  maxLengthCm: number;
  valuePerKg: number;
  stamina: number;
  pullPower: number;
  jumpChance: number;
  agility: number;
  activityPeriod: ActivityPeriod;
  preferredBaits: BaitId[];
  preferredZones: HabitatZone[];
  description: string;
  bodyLength: number;
  bodyHeight: number;
  bodyWidth: number;
  tailType: 'forked' | 'rounded' | 'paddle' | 'crescent';
  hasBarbels?: boolean;
  barbelLength?: number;
  flatHead?: boolean;
  hasAdiposeFin?: boolean;
  longDorsal?: boolean;
  upturnedJaw?: boolean;
  eyeColor: string;
  bellyColor: string;
  backColor: string;
  accentColor: string;
}

export interface RodItem {
  id: RodId;
  name: string;
  price: number;
  description: string;
  maxCastDist: number;
  lineStrengthKg: number;
  /** Maximum fish weight that will reliably take this rod (starter Bambu only catches small fish!) */
  maxCatchWeightKg: number;
  reelPower: number;
  flexFactor: number;
  isSpinning: boolean;
  blankColor: string;
  trimColor: string;
  reelColor: string;
  exclusive?: boolean;
  exclusiveSource?: string;
}

export interface ReelItem {
  id: ReelId;
  name: string;
  price: number;
  description: string;
  reelPowerBonus: number;
  lineStrengthBonusKg: number;
  castDistBonus: number;
  bodyColor: string;
  accentColor: string;
  scale: number;
}

export interface BaitItem {
  id: BaitId;
  name: string;
  category: 'natural' | 'artificial';
  price: number;
  bundleQty: number;
  description: string;
  targetHint: string;
  bobberTint: string;
  lureDepth?: 'superficie' | 'meia_agua' | 'fundo';
  twitchBonus?: number;
  exclusive?: boolean;
  exclusiveSource?: string;
}

export interface BoatItem {
  id: BoatId;
  name: string;
  price: number;
  description: string;
  maxSpeed: number;
  turnSpeed: number;
}

export interface FishIndexEntry {
  caughtCount: number;
  bestWeightKg: number;
  bestLengthCm: number;
  firstCaughtAt: number;
}

export interface KeptFish {
  uid: string;
  fishId: FishId;
  name: string;
  weightKg: number;
  lengthCm: number;
  value: number;
  caughtAt: number;
  usedBogaGrip: boolean;
}

export interface GameSettings {
  performanceMode: PerformanceMode;
  showFps: boolean;
  soundVolume: number;
  waterVolume: number;
  cameraSensitivity: number;
  invertY: boolean;
}

export interface SaveData {
  money: number;
  ownedRods: RodId[];
  equippedRod: RodId | null;
  ownedReels: ReelId[];
  rodReels: Partial<Record<RodId, ReelId>>;
  ownedBoats: BoatId[];
  equippedBoat: BoatId | null;
  baitCounts: Record<NaturalBaitId, number>;
  ownedLures: ArtificialLureId[];
  equippedBait: BaitId;
  keepnet: KeptFish[];
  fishIndex: Partial<Record<FishId, FishIndexEntry>>;
  totalCaught: number;
  xp: number;
  activeQuestId: string | null;
  activeQuestProgress: number;
  completedQuestIds: string[];
  settings: GameSettings;
}

export interface CatchResult {
  fish: FishSpecies;
  weightKg: number;
  lengthCm: number;
  value: number;
  isNewSpecies: boolean;
  isNewRecord: boolean;
  usedBogaGrip: boolean;
  xpGained?: number;
  leveledUpTo?: number;
}

export interface HudSnapshot {
  phase: FishingPhase;
  castPower: number;
  lineTension: number;
  rodLoad: number;
  fishStamina: number;
  fishDistance: number;
  lureDistance: number;
  lureAttraction: number;
  isArtificialActive: boolean;
  dragSetting: number;
  isFishSurging: boolean;
  isFishJumping: boolean;
  isHeadShaking: boolean;
  isLanding: boolean;
  isReeling: boolean;
  equippedRodIsSpinning: boolean;
  inBoat: boolean;
  nearShop: boolean;
  nearJao: boolean;
  nearBoatDock: boolean;
  nearPondBench: boolean;
  sittingOnBench: boolean;
  currentZone: HabitatZone;
  fps: number;
  statusMessage: string;
  boatSpeedKmh: number;
  lineOut: number;
  catchResult: CatchResult | null;
}

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

export type PlayerHatStyle = 'none' | 'bone' | 'palha' | 'pescador';

export interface PlayerSkin {
  skinTone: string;
  shirtColor: string;
  shortsColor: string;
  hatStyle: PlayerHatStyle;
  hatColor: string;
  hairColor: string;
  glasses: boolean;
}

export interface PlayerProfile {
  uid: string;
  displayName: string;
  birthDate: string;
  skin: PlayerSkin;
}

