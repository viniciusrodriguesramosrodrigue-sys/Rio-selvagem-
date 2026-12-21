import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { AmazonAudio } from './audio';
import {
  BAIT_BY_ID,
  BOAT_BY_ID,
  BOGA_GRIP_WEIGHT_KG,
  FISH_SPECIES,
  getEffectiveRodStats,
  isArtificialLure,
  pickFishForCast,
  ROD_BY_ID,
  rollFishMetrics,
} from './catalog';
import { calcFishXp } from './progression';
import { buildFishModel, FishRig, updateFishSwim } from './models/fishBuilder';
import {
  animateNaturalBait,
  applyRodBend,
  BoatRig,
  buildBobber,
  buildBoatModel,
  buildFirstPersonArmsRig,
  buildLureModel,
  buildNaturalBaitModel,
  buildRodModel,
  FirstPersonArmsRig,
  NaturalBaitRig,
  RodRig,
  syncRodGuideLine,
} from './models/gearAndBoats';
import { buildRemotePlayerRig, RemotePlayerRig } from './models/remotePlayer';
import { RemotePlayerData, RemotePlayerStateDelta } from './multiplayer';
import {
  ArtificialLureId,
  BaitId,
  BoatId,
  CatchResult,
  FishingPhase,
  FishSpecies,
  GameSettings,
  HabitatZone,
  HudSnapshot,
  NaturalBaitId,
  PerformanceMode,
  PlayerSkin,
  ReelId,
  RodId,
} from './types';
import {
  BOAT_SPAWN_POSITION,
  buildAmazonWorld,
  CABIN_POSITION,
  DOCK_DECK_Y,
  getNearRiverEdgeZ,
  getTerrainHeightAt,
  getWaterHeightAt,
  isPointInPond,
  POND_BENCH_FACING_YAW,
  POND_BENCH_POS,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_DECK_POS,
  POND_RADIUS_X,
  POND_RADIUS_Z,
  RIVER_FAR_BANK_Z,
  SHOP_POSITION,
  WATER_Y,
  WorldHandles,
} from './worldBuilder';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _tipPos = new THREE.Vector3();
const _endPos = new THREE.Vector3();
const _lookDir = new THREE.Vector3();

interface SplashParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

interface AmbientFish {
  rig: FishRig;
  centerX: number;
  centerZ: number;
  radius: number;
  speed: number;
  angle: number;
  depth: number;
}

interface ActiveFightState {
  species: FishSpecies;
  weightKg: number;
  lengthCm: number;
  value: number;
  rig: FishRig;
  pos: THREE.Vector3;
  stamina: number;
  tension: number;
  rodLoad: number;
  surgeTimer: number;
  isSurging: boolean;
  dartDir: number;
  dartTimer: number;
  jumpY: number;
  jumpVelY: number;
  isJumping: boolean;
  jumpCooldown: number;
  headShakeTimer: number;
  isHeadShaking: boolean;
  overloadTime: number;
  slackTime: number;
  lineOut: number;
  maxLineOut: number;
  isLanding: boolean;
  landingT: number;
  landingStart: THREE.Vector3;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onConsumeBait: (baitId: BaitId) => boolean;
  onFishCaught: (result: CatchResult) => void;
  onWaterSplash?: (intensity: number) => void;
}

const EYE_HEIGHT = 1.66;
const PLAYER_RADIUS = 0.42;

export class FishingEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private world: WorldHandles;
  private fpArms: FirstPersonArmsRig;
  private audio = new AmazonAudio();
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;
  private maxAniso: number;

  private clock = new THREE.Clock();
  private elapsed = 0;
  private frameId = 0;
  private disposed = false;

  // Gear (starts null until player claims free Vara de Bambu from Seu Zé!)
  private rodId: RodId | null = null;
  private reelId: ReelId | null = null;
  private baitId: BaitId = 'minhoca';
  private rodRig: RodRig | null = null;
  private bobber: THREE.Group;
  private lureGroup: THREE.Group | null = null;
  private lureSpinPart: THREE.Object3D | null = null;
  private idleLureGroup: THREE.Group | null = null;
  private idleLureSpin: THREE.Object3D | null = null;
  private idleNaturalBaitRig: NaturalBaitRig | null = null;
  private wasNightSpawn = false;
  private lineMesh: THREE.Line;
  private linePositions: Float32Array;
  private lineSegs = 24;

  // Boat
  private equippedBoatId: BoatId | null = null;
  private boatRig: BoatRig | null = null;
  private inBoat = false;
  private boatPos = BOAT_SPAWN_POSITION.clone();
  private boatYaw = 0;
  private boatSpeed = 0;
  private boatWakeTimer = 0;

  // First-person player state (with physical turning inertia & rod sway!)
  private playerPos = new THREE.Vector3(0, DOCK_DECK_Y, 11.4);
  private camYaw = 0; // 0 = looking straight out over the Amazon river (+Z)
  private camPitch = -0.14;
  private camYawVel = 0;
  private camPitchVel = 0;
  private camRoll = 0;
  private rodTurnSwayX = 0;
  private rodTurnSwayY = 0;
  private rodGroundLift = 0;
  private walkAnim = 0;
  private cameraShake = 0;
  private sittingOnBench = false;
  private sitBlend = 0;

  // Live online multiplayer remote players (max 4 others per room)
  private remotePlayers = new Map<string, RemotePlayerRig>();
  private _remoteTipTmp = new THREE.Vector3();

  // Input state
  private moveX = 0;
  private moveY = 0;
  private keys = new Set<string>();
  private isDraggingCam = false;
  private activeDragPointerId: number | null = null;
  private lastDragX = 0;
  private lastDragY = 0;
  private cameraSensitivity = 1.0;
  private invertY = false;

  // Fishing & retrieve state
  private phase: FishingPhase = 'idle';
  private castPower = 0;
  private castDir = 1;
  private castStart = new THREE.Vector3();
  private castTarget = new THREE.Vector3();
  private castFlightT = 0;
  private castFlightDur = 0.72;
  private bobberPos = new THREE.Vector3();
  private bobberDip = 0;
  private waitTimer = 0;
  private nibblesLeft = 0;
  private nibbleTimer = 0;
  private biteWindowTimer = 0;

  // Artificial lure physics
  private isArtificialActive = false;
  private lureAttraction = 0; // 0..1
  private lureTwitchAnim = 0;
  private lureTwitchOffset = 0;
  private lureDistance = 0;

  private fight: ActiveFightState | null = null;
  private inspectedRig: FishRig | null = null;
  private inspectRotY = Math.PI * 0.48;
  private inspectRotX = 0;
  private inspectVelY = 0;
  private inspectAnimT = 0;
  private inspectGripX = 0.16;
  private inspectGripY = -0.26;
  private inspectGripZ = -0.76;
  private inspectFishBaseY = -0.14;
  private inspectFishBaseZ = 0.12;

  private isReeling = false;
  private isPumping = false;
  private dragSetting = 0.55;
  private statusMessage = '';
  private statusTimer = 0;
  private catchResult: CatchResult | null = null;
  private currentZone: HabitatZone = 'margem';
  private started = false;
  private pausedForModal = false;

  // Effects & Day/Night cycle (starts at warm golden hour 0.72 -> sunset -> starry night -> dawn -> day!)
  private timeOfDay = 0.72;
  private splashes: SplashParticle[] = [];
  private ambientFish: AmbientFish[] = [];
  private biteRing: THREE.Mesh;

  // Camera-locked fishing line target + idle pendulum hanging line
  private lineTargetPos = new THREE.Vector3();
  private lineTargetSag = 0.2;
  private lineTargetActive = false;
  private idleBobber: THREE.Group;
  private pendTipPrev = new THREE.Vector3();
  private pendOffset = new THREE.Vector2(0, 0);
  private pendVel = new THREE.Vector2(0, 0);
  private hasPendPrev = false;

  // FPS tracking
  private fpsFrames = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private hudEmitAccum = 0;
  private settings: GameSettings;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handlePointerDownBound: (e: PointerEvent) => void;
  private handlePointerMoveBound: (e: PointerEvent) => void;
  private handlePointerUpBound: (e: PointerEvent) => void;
  private handleContextLostBound: (e: Event) => void;
  private handleContextRestoredBound: () => void;

  constructor(container: HTMLElement, initialSettings: GameSettings, callbacks: EngineCallbacks) {
    this.container = container;
    this.settings = { ...initialSettings };
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.setPixelRatio(this.computePixelRatio(this.settings.performanceMode));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && this.settings.performanceMode !== 'economico';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    this.camera = new THREE.PerspectiveCamera(66, w / Math.max(1, h), 0.1, 360);
    this.scene.add(this.camera);

    // Attach First-Person Arms, Hands, Rod, Boga Grip & Passaguá to camera space!
    this.fpArms = buildFirstPersonArmsRig();
    this.camera.add(this.fpArms.root);
    this.fpArms.root.visible = false; // hidden only on scenic start screen

    this.world = buildAmazonWorld(this.scene, this.maxAniso, this.isSoftwareGl);

    // Bobber must be initialized before swapRod calls rebuildActiveTackleVisual
    this.bobber = buildBobber(BAIT_BY_ID[this.baitId].bobberTint);
    this.bobber.visible = false;
    this.scene.add(this.bobber);

    this.swapRod(null);

    // Bite ring marker
    this.biteRing = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.48, 28),
      new THREE.MeshBasicMaterial({
        color: 0xffd27a,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.biteRing.rotation.x = -Math.PI / 2;
    this.scene.add(this.biteRing);

    // Fishing line
    this.linePositions = new Float32Array((this.lineSegs + 1) * 3);
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf4f8f0, transparent: true, opacity: 0.9 });
    this.lineMesh = new THREE.Line(lineGeo, lineMat);
    this.lineMesh.frustumCulled = false;
    this.lineMesh.visible = false;
    this.scene.add(this.lineMesh);

    // Miniature bobber hanging partway down the idle dangling line when using NATURAL bait
    this.idleBobber = buildBobber(BAIT_BY_ID[this.baitId].bobberTint);
    this.idleBobber.scale.setScalar(0.42);
    this.idleBobber.visible = false;
    this.scene.add(this.idleBobber);

    this.spawnAmbientFish();

    // Water splash particle pool (64 reusable spheres = zero per-frame allocations!)
    const dropGeo = new THREE.SphereGeometry(0.088, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({ color: 0xecf7fa, transparent: true, opacity: 0.86 });
    for (let i = 0; i < 64; i++) {
      const m = new THREE.Mesh(dropGeo, dropMat);
      m.visible = false;
      this.scene.add(m);
      this.splashes.push({ mesh: m, vel: new THREE.Vector3(), life: 0, maxLife: 0.6 });
    }

    this.applySettings(this.settings);
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Scenic start camera angle overlooking dock, palms, shop, and golden Amazon river
    this.camera.position.set(-4.0, 3.8, 17.5);
    this.camera.lookAt(1.5, 1.9, 2.0);

    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handlePointerDownBound = this.onPointerDown.bind(this);
    this.handlePointerMoveBound = this.onPointerMove.bind(this);
    this.handlePointerUpBound = this.onPointerUp.bind(this);
    this.handleContextLostBound = (e: Event) => e.preventDefault();
    this.handleContextRestoredBound = () => this.onResize();

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownBound);
    window.addEventListener('pointermove', this.handlePointerMoveBound);
    window.addEventListener('pointerup', this.handlePointerUpBound);
    window.addEventListener('pointercancel', this.handlePointerUpBound);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestoredBound);

    this.clock.start();
    this.tick();
  }

  private computePixelRatio(mode: PerformanceMode): number {
    if (this.isSoftwareGl) return 1;
    const dpr = window.devicePixelRatio || 1;
    if (mode === 'economico') return Math.min(dpr, 0.75);
    if (mode === 'equilibrado') return Math.min(dpr, 1.05);
    return Math.min(dpr, 1.4);
  }

  private spawnAmbientFish(): void {
    const spots: Array<{ idx: number; x: number; z: number; r: number; d: number }> = [
      { idx: 0, x: -6.5, z: 12.0, r: 4.0, d: -0.45 },
      { idx: 2, x: 5.5, z: 16.5, r: 4.8, d: -0.52 },
      { idx: 5, x: -10.5, z: 22.0, r: 5.5, d: -0.62 },
      { idx: 6, x: 2.0, z: 28.0, r: 6.5, d: -0.7 },
      { idx: 12, x: POND_CENTER_X + 3.5, z: POND_CENTER_Z + 1.5, r: 6.2, d: -0.44 },
      { idx: 17, x: POND_CENTER_X - 4.0, z: POND_CENTER_Z - 2.5, r: 5.5, d: -0.4 },
      { idx: 18, x: POND_CENTER_X + 0.5, z: POND_CENTER_Z - 5.2, r: 4.8, d: -0.46 },
    ];
    spots.forEach((sp) => {
      const species = FISH_SPECIES[sp.idx % FISH_SPECIES.length];
      // Lightweight lowDetail geometry for silky mobile FPS!
      const rig = buildFishModel(species, 0.88, this.maxAniso, true);
      this.scene.add(rig.root);
      this.ambientFish.push({
        rig,
        centerX: sp.x,
        centerZ: sp.z,
        radius: sp.r,
        speed: 0.25 + Math.random() * 0.24,
        angle: Math.random() * Math.PI * 2,
        depth: sp.d,
      });
    });
  }

  public unlockAmbientAudio(): void {
    this.audio.unlock();
  }

  public startGame(): void {
    this.started = true;
    this.fpArms.root.visible = true;
    this.audio.unlock();
    this.pushStatus(
      this.rodId ? 'Segure Lançar para arremessar' : 'Vá até a Lojinha do Seu Zé pegar sua vara grátis!'
    );
  }

  public setModalPaused(paused: boolean): void {
    this.pausedForModal = paused;
    if (paused) {
      this.isReeling = false;
      this.isPumping = false;
    }
  }

  public getQuestContext(): { isNight: boolean; zone: HabitatZone } {
    return {
      isNight: this.getNightFactor() >= 0.45,
      zone: this.currentZone,
    };
  }

  public applySettings(settings: GameSettings): void {
    this.settings = { ...settings };
    this.cameraSensitivity = settings.cameraSensitivity;
    this.invertY = settings.invertY;
    this.audio.setVolumes(settings.soundVolume, settings.waterVolume);
    this.renderer.setPixelRatio(this.computePixelRatio(settings.performanceMode));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.performanceMode !== 'economico';
    this.world.setQuality(settings.performanceMode);
  }

  public applyPlayerSkin(skin: PlayerSkin): void {
    this.fpArms.skinMat.color.set(skin.skinTone);
    this.fpArms.sleeveMat.color.set(skin.shirtColor);
  }

  public getNetworkState(): Omit<RemotePlayerStateDelta, 'id'> {
    return {
      x: this.playerPos.x,
      y: this.playerPos.y,
      z: this.playerPos.z,
      yaw: this.camYaw,
      rodId: this.rodId,
      phase: this.phase,
      bx: this.bobberPos.x,
      by: this.bobberPos.y,
      bz: this.bobberPos.z,
      inBoat: this.inBoat,
      sitting: this.sittingOnBench,
    };
  }

  public upsertRemotePlayer(data: RemotePlayerData): void {
    // Idempotent: replace existing avatar cleanly if player updated skin/profile or reconnected
    const existing = this.remotePlayers.get(data.id);
    if (existing) {
      this.scene.remove(existing.root);
      this.scene.remove(existing.line);
      existing.dispose();
      this.remotePlayers.delete(data.id);
    }
    const rig = buildRemotePlayerRig(data);
    this.scene.add(rig.root);
    this.scene.add(rig.line);
    this.remotePlayers.set(data.id, rig);
  }

  public updateRemotePlayerState(delta: RemotePlayerStateDelta): void {
    const rig = this.remotePlayers.get(delta.id);
    if (!rig) return;
    rig.targetPos.set(delta.x, delta.y - 0.05, delta.z);
    rig.targetYaw = delta.yaw;
    rig.rodId = delta.rodId;
    rig.rodGroup.visible = Boolean(delta.rodId);
    rig.phase = delta.phase;
    rig.bobberPos.set(delta.bx, delta.by, delta.bz);
    rig.sitting = delta.sitting;
    rig.inBoat = delta.inBoat;
  }

  public removeRemotePlayer(id: string): void {
    const rig = this.remotePlayers.get(id);
    if (!rig) return;
    this.scene.remove(rig.root);
    this.scene.remove(rig.line);
    rig.dispose();
    this.remotePlayers.delete(id);
  }

  public clearRemotePlayers(): void {
    for (const rig of this.remotePlayers.values()) {
      this.scene.remove(rig.root);
      this.scene.remove(rig.line);
      rig.dispose();
    }
    this.remotePlayers.clear();
  }

  private updateRemotePlayers(delta: number): void {
    for (const rig of this.remotePlayers.values()) {
      const dx = rig.targetPos.x - rig.root.position.x;
      const dz = rig.targetPos.z - rig.root.position.z;
      const moveDist = Math.hypot(dx, dz);

      rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, rig.targetPos.x, 12, delta);
      rig.root.position.y = THREE.MathUtils.damp(rig.root.position.y, rig.targetPos.y, 12, delta);
      rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, rig.targetPos.z, 12, delta);

      let yawDiff = rig.targetYaw - rig.root.rotation.y;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      rig.root.rotation.y += yawDiff * Math.min(1, delta * 12);

      // Walk leg swing when moving, seated posture when on bench/boat
      if (rig.sitting || rig.inBoat) {
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, -1.35, 10, delta);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -1.35, 10, delta);
      } else if (moveDist > 0.04) {
        rig.walkCycle += delta * 10;
        const swing = Math.sin(rig.walkCycle) * 0.48;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
      } else {
        rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, 0, 10, delta);
        rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, 0, 10, delta);
      }

      const isFishing =
        rig.rodGroup.visible &&
        (rig.phase === 'waiting' ||
          rig.phase === 'retrieving' ||
          rig.phase === 'nibble' ||
          rig.phase === 'bite' ||
          rig.phase === 'fighting');

      const targetArmX = rig.phase === 'fighting' ? -0.92 : isFishing ? -0.7 : -0.58;
      rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetArmX, 8, delta);

      if (isFishing) {
        rig.root.updateMatrixWorld(true);
        rig.rodTip.getWorldPosition(this._remoteTipTmp);
        const pts = rig.linePositions;
        pts[0] = this._remoteTipTmp.x;
        pts[1] = this._remoteTipTmp.y;
        pts[2] = this._remoteTipTmp.z;
        pts[3] = rig.bobberPos.x;
        pts[4] = rig.bobberPos.y;
        pts[5] = rig.bobberPos.z;
        rig.line.geometry.attributes.position.needsUpdate = true;
        rig.line.visible = true;
      } else {
        rig.line.visible = false;
      }
    }
  }

  public swapRod(rodId: RodId | null, reelId: ReelId | null = null): void {
    if (this.rodRig) {
      this.fpArms.rodMount.remove(this.rodRig.root);
      this.rodRig = null;
    }
    this.rodId = rodId;
    this.reelId = rodId && ROD_BY_ID[rodId]?.isSpinning ? reelId : null;
    if (rodId) {
      this.rodRig = buildRodModel(rodId, this.maxAniso, this.reelId);
      this.fpArms.rodMount.add(this.rodRig.root);
    }
    this.rebuildActiveTackleVisual();
  }

  public setBait(baitId: BaitId): void {
    this.baitId = baitId;
    this.isArtificialActive = isArtificialLure(baitId);
    this.rebuildActiveTackleVisual();
  }

  private rebuildActiveTackleVisual(): void {
    const oldBobVis = this.bobber ? this.bobber.visible : false;
    if (this.bobber) {
      this.scene.remove(this.bobber);
    }
    this.bobber = buildBobber(BAIT_BY_ID[this.baitId].bobberTint);
    this.bobber.visible = oldBobVis && !this.isArtificialActive;
    this.scene.add(this.bobber);

    if (this.idleBobber) {
      this.scene.remove(this.idleBobber);
    }
    this.idleBobber = buildBobber(BAIT_BY_ID[this.baitId].bobberTint);
    this.idleBobber.scale.setScalar(0.42);
    this.idleBobber.visible = false;
    this.scene.add(this.idleBobber);

    if (this.lureGroup) {
      this.scene.remove(this.lureGroup);
      this.lureGroup = null;
      this.lureSpinPart = null;
    }
    if (this.idleLureGroup) {
      this.scene.remove(this.idleLureGroup);
      this.idleLureGroup = null;
      this.idleLureSpin = null;
    }
    if (this.idleNaturalBaitRig) {
      this.scene.remove(this.idleNaturalBaitRig.root);
      this.idleNaturalBaitRig = null;
    }
    if (this.isArtificialActive) {
      const built = buildLureModel(this.baitId as ArtificialLureId);
      this.lureGroup = built.root;
      this.lureSpinPart = built.spinPart;
      this.lureGroup.visible = false;
      this.scene.add(this.lureGroup);

      // Dedicated dangling miniature 3D lure hanging right off the rod tip when idle (NO bobber!)
      const builtIdle = buildLureModel(this.baitId as ArtificialLureId);
      this.idleLureGroup = builtIdle.root;
      this.idleLureSpin = builtIdle.spinPart;
      this.idleLureGroup.scale.setScalar(0.84);
      this.idleLureGroup.visible = false;
      this.scene.add(this.idleLureGroup);
    } else {
      // Dedicated animated 3D natural bait hanging on a curved silver hook from the rod tip!
      const natRig = buildNaturalBaitModel(this.baitId as NaturalBaitId);
      natRig.root.scale.setScalar(1.38);
      natRig.root.visible = false;
      this.scene.add(natRig.root);
      this.idleNaturalBaitRig = natRig;
    }
  }

  public setEquippedBoat(boatId: BoatId | null): void {
    if (this.equippedBoatId === boatId) return;
    if (this.inBoat) this.exitBoat();
    if (this.boatRig) {
      this.scene.remove(this.boatRig.root);
      this.boatRig = null;
    }
    this.equippedBoatId = boatId;
    if (boatId) {
      this.boatRig = buildBoatModel(boatId, this.maxAniso);
      this.boatPos.copy(BOAT_SPAWN_POSITION);
      this.boatYaw = 0;
      this.boatSpeed = 0;
      this.boatRig.root.position.copy(this.boatPos);
      this.scene.add(this.boatRig.root);
    }
  }

  public setMoveInput(x: number, y: number): void {
    this.moveX = x;
    this.moveY = y;
  }

  public setDragSetting(val: number): void {
    this.dragSetting = THREE.MathUtils.clamp(val, 0.2, 1.0);
  }

  public setReeling(reeling: boolean): void {
    this.audio.unlock();
    this.isReeling = reeling;
  }

  public setPumping(pumping: boolean): void {
    this.audio.unlock();
    this.isPumping = pumping;
  }

  /** Artificial lure "Dar Toque" (Twitch / Pop!) action — exact Fishing Planet feel! */
  public triggerLureTwitch(): void {
    this.audio.unlock();
    if (this.phase !== 'retrieving' || !this.isArtificialActive) return;
    const bait = BAIT_BY_ID[this.baitId];
    const bonus = bait.twitchBonus ?? 0.28;
    this.lureTwitchAnim = 1.0;
    this.lureTwitchOffset = 0.7;
    this.lureAttraction = Math.min(1.0, this.lureAttraction + bonus);
    this.world.pushRipple(this.bobberPos.x, this.bobberPos.z, this.elapsed, bait.lureDepth === 'superficie' ? 1.15 : 0.65);
    this.spawnSplash(this.bobberPos.x, this.bobberPos.z, bait.lureDepth === 'superficie' ? 10 : 4, bait.lureDepth === 'superficie' ? 0.75 : 0.4);
    this.audio.playSplash(bait.lureDepth === 'superficie' ? 0.55 : 0.25);

    // Pull lure slightly toward angler on each twitch
    _v2.subVectors(this.bobberPos, this.playerPos);
    _v2.y = 0;
    const d = _v2.length();
    if (d > 2.5) {
      _v2.normalize();
      this.bobberPos.x -= _v2.x * 0.65;
      this.bobberPos.z -= _v2.z * 0.65;
      this.lureDistance = Math.max(0, d - 0.65);
    }

    // Immediate strike roll if attraction built up!
    if (this.lureAttraction >= 0.62 && Math.random() < this.lureAttraction * 0.68) {
      this.triggerBite();
    }
  }

  public toggleBoat(): void {
    this.audio.unlock();
    if (!this.equippedBoatId || !this.boatRig) {
      this.pushStatus('Compre um barco na Lojinha do Seu Zé');
      return;
    }
    if (this.inBoat) {
      this.exitBoat();
    } else {
      if (this.phase !== 'idle' && this.phase !== 'lost') {
        this.cancelCast();
      }
      this.inBoat = true;
      this.boatSpeed = 0;
      this.pushStatus(`Navegando de ${BOAT_BY_ID[this.equippedBoatId].name}`);
    }
  }

  private exitBoat(): void {
    this.inBoat = false;
    this.boatSpeed = 0;
    this.audio.updateBoatMotor(0, false);
    if (this.boatRig) {
      this.boatPos.copy(BOAT_SPAWN_POSITION);
      this.boatYaw = 0;
      this.boatRig.root.position.copy(this.boatPos);
      this.boatRig.root.rotation.set(0, 0, 0);
    }
    this.playerPos.set(6.8, DOCK_DECK_Y, 6.2);
    this.camYaw = Math.PI * 0.5;
    this.pushStatus('Voltou ao trapiche');
  }

  public handleMainActionDown(): void {
    this.audio.unlock();
    if (!this.started || this.pausedForModal || this.phase === 'inspecting') return;

    if (this.phase === 'idle' || this.phase === 'lost') {
      if (!this.rodId || !this.rodRig) {
        this.pushStatus('Pegue sua Vara de Bambu grátis com o Seu Zé!');
        return;
      }
      if (!this.canCastHere()) {
        this.pushStatus('Aproxime-se do rio ou da Lagoa Calma para lançar');
        return;
      }
      if (this.isArtificialActive && this.rodId === 'bambu') {
        this.pushStatus('Vara de Bambu só aceita isca natural! Troque na barrinha.');
        return;
      }
      if (!this.isArtificialActive && this.rodId !== 'bambu') {
        this.pushStatus('Molinete só aceita isca artificial! Troque na barrinha.');
        return;
      }
      this.catchResult = null;
      this.phase = 'charging';
      this.castPower = 0.15;
      this.castDir = 1;
      return;
    }

    if (this.phase === 'bite') {
      this.performHookset();
      return;
    }

    if (this.phase === 'waiting' || this.phase === 'nibble') {
      this.cancelCast();
      this.pushStatus('Linha recolhida');
      return;
    }

    if (this.phase === 'retrieving') {
      this.isReeling = true;
      return;
    }

    if (this.phase === 'fighting') {
      const isSpinning = this.rodId ? ROD_BY_ID[this.rodId].isSpinning : false;
      if (isSpinning) {
        this.isReeling = true;
      } else {
        // Authentic bamboo pole: holding the main button lifts the bamboo rod upward!
        this.isPumping = true;
        this.isReeling = false;
      }
    }
  }

  public handleMainActionUp(): void {
    if (this.phase === 'charging') {
      this.launchCast();
      return;
    }
    if (this.phase === 'retrieving') {
      this.isReeling = false;
      return;
    }
    if (this.phase === 'fighting') {
      this.isReeling = false;
      const isSpinning = this.rodId ? ROD_BY_ID[this.rodId].isSpinning : false;
      if (!isSpinning) {
        this.isPumping = false;
      }
    }
  }

  public cancelCast(): void {
    this.phase = 'idle';
    this.isReeling = false;
    this.isPumping = false;
    this.lureAttraction = 0;
    this.bobber.visible = false;
    if (this.lureGroup) this.lureGroup.visible = false;
    this.lineMesh.visible = false;
    this.audio.updateDragSound(0);
    if (this.fight) {
      this.scene.remove(this.fight.rig.root);
      this.fight = null;
    }
  }

  public finishInspect(): void {
    if (this.inspectedRig) {
      this.fpArms.inspectMount.remove(this.inspectedRig.root);
      this.inspectedRig = null;
    }
    this.fpArms.bogaGrip.visible = false;
    this.fpArms.landingNet.visible = false;
    if (this.rodRig) this.rodRig.root.visible = true;
    this.catchResult = null;
    this.phase = 'idle';
    this.bobber.visible = false;
    if (this.lureGroup) this.lureGroup.visible = false;
    this.lineMesh.visible = false;
  }

  public toggleBenchSit(): void {
    this.audio.unlock();
    if (this.inBoat || this.phase === 'fighting' || this.phase === 'inspecting') return;
    if (this.sittingOnBench) {
      this.sittingOnBench = false;
      this.pushStatus('Você levantou do banco', 1.8);
      return;
    }
    if (!this.nearPondBench()) return;
    this.sittingOnBench = true;
    this.camYaw = POND_BENCH_FACING_YAW;
    this.camPitch = -0.16;
    this.pushStatus('Sentado no banco da Lagoa! Arremesse à vontade', 2.4);
  }

  private nearPondDeck(): boolean {
    return this.playerPos.distanceTo(POND_DECK_POS) < 5.0;
  }

  private nearPondBench(): boolean {
    return (
      !this.inBoat &&
      this.playerPos.distanceTo(POND_BENCH_POS) < 2.05
    );
  }

  private canCastHere(): boolean {
    if (this.inBoat || this.sittingOnBench) return true;
    if (this.playerPos.z > -1.0) return true;
    if (this.nearPondDeck() || this.nearPondBench() || isPointInPond(this.playerPos.x, this.playerPos.z, 4.2)) return true;
    return false;
  }

  private getCurrentCastZone(targetX: number, targetZ: number): HabitatZone {
    if (isPointInPond(targetX, targetZ, 2.2)) return 'lagoa';
    if (targetZ < 16) return 'margem';
    if (targetZ < 32) return 'meio';
    return 'fundo';
  }

  private launchCast(): void {
    if (!this.rodId || !this.rodRig) return;
    if (this.isArtificialActive && this.rodId === 'bambu') {
      this.phase = 'idle';
      this.pushStatus('Vara de Bambu só aceita isca natural!');
      return;
    }
    if (!this.isArtificialActive && this.rodId !== 'bambu') {
      this.phase = 'idle';
      this.pushStatus('Molinete só aceita isca artificial! Troque na barrinha.');
      return;
    }
    if (!this.isArtificialActive) {
      const ok = this.callbacks.onConsumeBait(this.baitId);
      if (!ok) {
        this.phase = 'idle';
        this.pushStatus('Sem iscas! Fale com Seu Zé na Lojinha');
        return;
      }
    }

    const rod = getEffectiveRodStats(this.rodId, this.reelId);
    const castIntoPond =
      this.sittingOnBench ||
      this.nearPondDeck() ||
      this.nearPondBench() ||
      isPointInPond(this.playerPos.x, this.playerPos.z, 5.2);
    const maxDist = castIntoPond ? Math.min(24, rod.maxCastDist) : rod.maxCastDist;
    const dist = 5.0 + this.castPower * Math.max(4.0, maxDist - 5.0);

    const lookX = Math.sin(this.camYaw);
    const lookZ = Math.cos(this.camYaw);
    let tx = this.playerPos.x + lookX * dist;
    let tz = this.playerPos.z + lookZ * dist;

    if (castIntoPond) {
      // Clamp cleanly inside the Lagoa Calma oval!
      const dx = (tx - POND_CENTER_X) / (POND_RADIUS_X - 1.8);
      const dz = (tz - POND_CENTER_Z) / (POND_RADIUS_Z - 1.8);
      const mag = Math.hypot(dx, dz);
      if (mag > 0.92) {
        tx = POND_CENTER_X + (dx / mag) * (POND_RADIUS_X - 1.8) * 0.92;
        tz = POND_CENTER_Z + (dz / mag) * (POND_RADIUS_Z - 1.8) * 0.92;
      }
    } else {
      tz = THREE.MathUtils.clamp(tz, 4.4, RIVER_FAR_BANK_Z - 5.5);
      tx = THREE.MathUtils.clamp(tx, -54, 54);
      if (Math.abs(tx) < 4.5 && tz < 14.0) {
        tz = 15.0 + this.castPower * 8;
      }
    }

    this.rodRig.tipMarker.getWorldPosition(_tipPos);
    this.castStart.copy(_tipPos);
    this.castTarget.set(tx, WATER_Y, tz);
    this.castFlightT = 0;
    this.castFlightDur = 0.42 + this.castPower * 0.42;
    this.lureAttraction = 0;

    if (this.isArtificialActive && this.lureGroup) {
      this.lureGroup.visible = true;
      this.bobber.visible = false;
    } else {
      this.bobber.visible = true;
      if (this.lureGroup) this.lureGroup.visible = false;
    }
    this.lineMesh.visible = true;
    this.phase = 'casting';
    this.currentZone = this.getCurrentCastZone(tx, tz);
    this.audio.playCastWhoosh(this.castPower);
  }

  private triggerBite(): void {
    this.phase = 'bite';
    this.biteWindowTimer = 2.8;
    this.bobberDip = 0.48;
    this.isReeling = false;
    this.world.pushRipple(this.bobberPos.x, this.bobberPos.z, this.elapsed, 1.4);
    this.spawnSplash(this.bobberPos.x, this.bobberPos.z, 14, 0.95);
    this.audio.playBiteAlert();
    this.pushStatus('FISGOU! Toque em Fisgar!');
  }

  private getNightFactor(): number {
    const sunAngle = (this.timeOfDay - 0.25) * Math.PI * 2;
    const rawElev = Math.sin(sunAngle);
    const dayFactor = THREE.MathUtils.smoothstep(rawElev, -0.18, 0.32);
    return 1.0 - dayFactor;
  }

  private performHookset(): void {
    const activeRodId = this.rodId ?? 'bambu';
    const rod = getEffectiveRodStats(activeRodId, this.reelId);
    const species = pickFishForCast(this.baitId, this.currentZone, activeRodId, this.getNightFactor());
    const rolled = rollFishMetrics(species);
    let weightKg = rolled.weightKg;
    let lengthCm = rolled.lengthCm;
    let value = rolled.value;
    if (activeRodId === 'bambu' && weightKg > rod.maxCatchWeightKg && Math.random() < 0.82) {
      weightKg = Number(
        THREE.MathUtils.clamp(
          species.minWeightKg + Math.random() * Math.max(0.3, rod.maxCatchWeightKg - species.minWeightKg),
          species.minWeightKg,
          rod.maxCatchWeightKg
        ).toFixed(2)
      );
      const ratio = (weightKg - species.minWeightKg) / Math.max(0.01, species.maxWeightKg - species.minWeightKg);
      lengthCm = Math.max(
        species.minLengthCm,
        Math.round(species.minLengthCm + (species.maxLengthCm - species.minLengthCm) * Math.pow(ratio, 0.72))
      );
      value = Math.max(10, Math.round(weightKg * species.valuePerKg));
    }
    const weightRatio = THREE.MathUtils.clamp(
      (weightKg - species.minWeightKg) / Math.max(0.01, species.maxWeightKg - species.minWeightKg),
      0,
      1
    );
    const fatness = 0.9 + Math.pow(weightRatio, 0.72) * 0.36;
    const scaleByWeight = THREE.MathUtils.clamp(
      0.7 + Math.pow(weightKg / Math.max(1, species.maxWeightKg), 0.48) * 1.4,
      0.7,
      2.35
    );
    const rig = buildFishModel(species, scaleByWeight, this.maxAniso, false, fatness);
    rig.root.position.set(this.bobberPos.x, -0.35, this.bobberPos.z);
    this.scene.add(rig.root);

    const dist = Math.hypot(this.bobberPos.x - this.playerPos.x, this.bobberPos.z - this.playerPos.z);
    this.fight = {
      species,
      weightKg,
      lengthCm,
      value,
      rig,
      pos: new THREE.Vector3(this.bobberPos.x, -0.35, this.bobberPos.z),
      stamina: 1.0,
      tension: 0.38,
      rodLoad: 0.42,
      surgeTimer: 1.3 + Math.random() * 1.3,
      isSurging: true,
      dartDir: Math.random() < 0.5 ? -1 : 1,
      dartTimer: 1.1 + Math.random() * 1.4,
      jumpY: 0,
      jumpVelY: 0,
      isJumping: false,
      jumpCooldown: 1.8 + Math.random() * 2.2,
      headShakeTimer: 2.2 + Math.random() * 2.0,
      isHeadShaking: false,
      overloadTime: 0,
      slackTime: 0,
      lineOut: dist,
      maxLineOut: dist + (rod.isSpinning ? 42 + rod.maxCastDist * 0.4 : 26),
      isLanding: false,
      landingT: 0,
      landingStart: new THREE.Vector3(),
    };

    this.phase = 'fighting';
    this.isReeling = false;
    this.isPumping = false;
    this.bobber.visible = false;
    if (this.lureGroup) this.lureGroup.visible = false;
    this.cameraShake = 0.28;
    this.spawnSplash(this.fight.pos.x, this.fight.pos.z, 22, 1.25);
    this.world.pushRipple(this.fight.pos.x, this.fight.pos.z, this.elapsed, 1.45);
    this.audio.playHookset();
    this.audio.playSplash(0.95);
    this.pushStatus(`${this.fight.species.name} fisgado!`);
  }

  private enterInspectionPhase(f: ActiveFightState): void {
    const usedBogaGrip = f.weightKg >= BOGA_GRIP_WEIGHT_KG;
    const isNight = this.getNightFactor() >= 0.45;
    const xpGained = calcFishXp(f.species, f.weightKg, isNight);
    const result: CatchResult = {
      fish: f.species,
      weightKg: f.weightKg,
      lengthCm: f.lengthCm,
      value: f.value,
      isNewSpecies: false,
      isNewRecord: false,
      usedBogaGrip,
      xpGained,
    };

    this.scene.remove(f.rig.root);
    this.fight = null;
    this.audio.updateDragSound(0);
    this.audio.playCatchSuccess();
    this.isReeling = false;
    this.isPumping = false;
    this.bobber.visible = false;
    if (this.lureGroup) this.lureGroup.visible = false;
    this.lineMesh.visible = false;
    if (this.rodRig) this.rodRig.root.visible = false;

    // Dynamic size & plumpness scaled cleanly across ALL 22 species so hands ALWAYS fit snugly!
    const weightRatio = THREE.MathUtils.clamp(
      (f.weightKg - f.species.minWeightKg) / Math.max(0.01, f.species.maxWeightKg - f.species.minWeightKg),
      0,
      1
    );
    const fatness = 0.9 + Math.pow(weightRatio, 0.68) * 0.36;
    const desiredLen = usedBogaGrip
      ? THREE.MathUtils.clamp(0.76 + Math.pow(f.weightKg, 0.23) * 0.22, 0.78, 1.28)
      : THREE.MathUtils.clamp(0.46 + Math.pow(f.weightKg, 0.28) * 0.19, 0.46, 0.82);
    const normScale = desiredLen / Math.max(0.45, f.species.bodyLength);
    const rig = buildFishModel(f.species, normScale, this.maxAniso, false, fatness);
    rig.root.rotation.set(0, Math.PI * 0.5, 0);
    rig.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rig.root);
    const size = box.getSize(_v1);
    const fishHalfSpanX = THREE.MathUtils.clamp(size.x * 0.32, 0.11, 0.34);
    const fishHalfH = THREE.MathUtils.clamp(size.y * 0.45, 0.08, 0.22);

    this.inspectRotY = Math.PI * 0.5;
    this.inspectRotX = 0;
    this.inspectVelY = 0;
    this.inspectAnimT = 0;
    this.inspectFishBaseY = usedBogaGrip ? -0.05 : -0.14;
    this.inspectFishBaseZ = usedBogaGrip ? -0.08 : 0.12;
    this.inspectGripX = usedBogaGrip ? fishHalfSpanX + 0.04 : Math.max(0.11, fishHalfSpanX * 0.78);
    this.inspectGripY = this.inspectFishBaseY - (usedBogaGrip ? 0.02 : fishHalfH * 0.45);
    this.inspectGripZ = usedBogaGrip ? -0.82 : -0.78;

    rig.root.position.set(0, this.inspectFishBaseY, this.inspectFishBaseZ);
    this.fpArms.inspectMount.add(rig.root);
    this.inspectedRig = rig;

    // Clamp 3D Boga Grip directly onto the FISH'S MOUTH (front snout tip!) + show Passaguá net below!
    if (usedBogaGrip) {
      const snoutZ = f.species.bodyLength * 0.49;
      this.fpArms.bogaGrip.parent?.remove(this.fpArms.bogaGrip);
      rig.root.add(this.fpArms.bogaGrip);
      this.fpArms.bogaGrip.visible = true;
      const invS = 1 / Math.max(0.2, normScale);
      this.fpArms.bogaGrip.scale.setScalar(invS * 0.85);
      this.fpArms.bogaGrip.position.set(0, -0.02, snoutZ + 0.14 * invS);
      this.fpArms.bogaGrip.rotation.set(0, Math.PI, 0);

      this.fpArms.landingNet.visible = true;
      this.fpArms.landingNet.position.set(0.0, -0.44, -1.16);
      this.fpArms.landingNet.rotation.set(0.18, 0.06, 0);
    } else {
      this.fpArms.bogaGrip.parent?.remove(this.fpArms.bogaGrip);
      this.fpArms.root.add(this.fpArms.bogaGrip);
      this.fpArms.bogaGrip.scale.setScalar(1);
      this.fpArms.bogaGrip.visible = false;
      this.fpArms.landingNet.visible = false;
    }

    this.phase = 'inspecting';
    this.catchResult = result;
    this.callbacks.onFishCaught(result);
  }

  private pushStatus(msg: string, duration = 2.6): void {
    this.statusMessage = msg;
    this.statusTimer = duration;
  }

  /** Keeps swimming fish completely outside wooden docks, boat slip, and Lagoa deck planks! */
  private pushFishOutOfDocks(pos: THREE.Vector3): void {
    // 1. Main fishing pier (extends from shore to z = 12.1)
    if (Math.abs(pos.x) < 3.65 && pos.z < 12.85 && pos.z > -4.0) {
      const dFront = Math.abs(12.85 - pos.z);
      const dSide = 3.65 - Math.abs(pos.x);
      if (dFront <= dSide) {
        pos.z = 12.85;
      } else {
        pos.x = pos.x < 0 ? -3.65 : 3.65;
      }
    }
    // 2. Boat slip deck (x: 2.8..8.6, z: 4.0..8.3)
    if (pos.x > 2.25 && pos.x < 9.15 && pos.z > 3.3 && pos.z < 9.0) {
      pos.z = 9.0;
    }
    // 3. Lagoa Calma wooden deck & bench edge
    if (
      Math.abs(pos.x - POND_DECK_POS.x) < 3.3 &&
      pos.z > POND_DECK_POS.z - 2.4 &&
      pos.z < POND_DECK_POS.z + 2.2
    ) {
      pos.z = POND_DECK_POS.z - 2.4;
    }
  }

  private spawnSplash(x: number, z: number, count = 10, power = 0.7): void {
    const isEco = this.settings.performanceMode === 'economico';
    const realCount = isEco ? Math.max(3, Math.round(count * 0.55)) : count;
    let spawned = 0;
    for (let i = 0; i < this.splashes.length && spawned < realCount; i++) {
      const p = this.splashes[i];
      if (p.life > 0) continue;
      p.mesh.visible = true;
      p.mesh.position.set(x + (Math.random() - 0.5) * 0.36, WATER_Y + 0.08, z + (Math.random() - 0.5) * 0.36);
      const a = Math.random() * Math.PI * 2;
      const spd = (1.2 + Math.random() * 2.8) * power;
      p.vel.set(Math.cos(a) * spd, (3.2 + Math.random() * 3.8) * power, Math.sin(a) * spd);
      p.maxLife = 0.45 + Math.random() * 0.38;
      p.life = p.maxLife;
      spawned++;
    }

    // Send droplets to the camera glass in balanced/realistic modes when splash happens close by!
    if (!isEco && this.callbacks.onWaterSplash && power >= 0.65) {
      const dist = Math.hypot(x - this.playerPos.x, z - this.playerPos.z);
      if (dist < 22) {
        const proximity = THREE.MathUtils.clamp(1.15 - dist / 22, 0.25, 1.0);
        this.callbacks.onWaterSplash(proximity * Math.min(1.45, power));
      }
    }
  }

  private updateSplashes(delta: number): void {
    for (let i = 0; i < this.splashes.length; i++) {
      const p = this.splashes[i];
      if (p.life <= 0) continue;
      p.life -= delta;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.vel.y -= 11.5 * delta;
      p.mesh.position.addScaledVector(p.vel, delta);
      p.mesh.scale.setScalar(Math.max(0.1, (p.life / p.maxLife) * 1.15));
    }
  }

  private updateLineGeometry(endPos: THREE.Vector3, sag: number): void {
    if (!this.rodRig) return;
    _tipPos.setFromMatrixPosition(this.rodRig.tipMarker.matrixWorld);
    const pts = this.linePositions;
    const vibe = this.fight && this.fight.tension > 0.7 ? Math.sin(this.elapsed * 80) * 0.022 * this.fight.tension : 0;

    for (let i = 0; i <= this.lineSegs; i++) {
      const t = i / this.lineSegs;
      pts[i * 3] = THREE.MathUtils.lerp(_tipPos.x, endPos.x, t) + Math.sin(t * Math.PI) * vibe;
      pts[i * 3 + 1] = THREE.MathUtils.lerp(_tipPos.y, endPos.y, t) - Math.sin(t * Math.PI) * sag;
      pts[i * 3 + 2] = THREE.MathUtils.lerp(_tipPos.z, endPos.z, t);
    }
    this.lineMesh.geometry.attributes.position.needsUpdate = true;
  }

  /** Runs strictly AFTER updateCamera + updateMatrixWorld so the line is 100.0% locked to the rod tip with ZERO drift! */
  private syncActiveLineAfterCamera(delta: number): void {
    if (!this.rodRig || !this.rodRig.root.visible || !this.started) {
      this.lineMesh.visible = false;
      this.idleBobber.visible = false;
      if (this.idleLureGroup) this.idleLureGroup.visible = false;
      if (this.idleNaturalBaitRig) this.idleNaturalBaitRig.root.visible = false;
      this.hasPendPrev = false;
      return;
    }

    syncRodGuideLine(this.rodRig);

    if (this.lineTargetActive) {
      this.idleBobber.visible = false;
      if (this.idleLureGroup) this.idleLureGroup.visible = false;
      if (this.idleNaturalBaitRig) this.idleNaturalBaitRig.root.visible = false;
      this.hasPendPrev = false;
      this.lineMesh.visible = true;
      this.updateLineGeometry(this.lineTargetPos, this.lineTargetSag);
      return;
    }

    // Idle / lost / charging: realistic dangling pendulum line hanging from the orange rod tip!
    const hangLen = this.isArtificialActive ? 0.54 : 0.62;
    _tipPos.setFromMatrixPosition(this.rodRig.tipMarker.matrixWorld);
    if (!this.hasPendPrev) {
      this.pendTipPrev.copy(_tipPos);
      this.pendOffset.set(0, 0);
      this.pendVel.set(0, 0);
      this.hasPendPrev = true;
    }
    const safeDt = Math.max(0.004, delta);
    const tipVx = THREE.MathUtils.clamp((_tipPos.x - this.pendTipPrev.x) / safeDt, -14, 14);
    const tipVz = THREE.MathUtils.clamp((_tipPos.z - this.pendTipPrev.z) / safeDt, -14, 14);
    this.pendTipPrev.copy(_tipPos);

    // Damped gravity pendulum reacts naturally to walking, turning & subtle breeze!
    const windX = Math.sin(this.elapsed * 1.4) * 0.085;
    const windZ = Math.cos(this.elapsed * 1.1) * 0.065;
    const stiffness = this.isArtificialActive ? 22.0 : 19.5;
    const damping = this.isArtificialActive ? 3.5 : 3.9;
    const accX = -stiffness * this.pendOffset.x - damping * this.pendVel.x - tipVx * 1.85 + windX;
    const accZ = -stiffness * this.pendOffset.y - damping * this.pendVel.y - tipVz * 1.85 + windZ;
    this.pendVel.x += accX * delta;
    this.pendVel.y += accZ * delta;
    this.pendOffset.x += this.pendVel.x * delta;
    this.pendOffset.y += this.pendVel.y * delta;

    const maxSwing = hangLen * 0.78;
    const offLen = this.pendOffset.length();
    if (offLen > maxSwing) {
      this.pendOffset.multiplyScalar(maxSwing / offLen);
    }
    const dropY = Math.sqrt(Math.max(0.04, hangLen * hangLen - this.pendOffset.lengthSq()));

    const pts = this.linePositions;
    for (let i = 0; i <= this.lineSegs; i++) {
      const t = i / this.lineSegs;
      const swayCurve = t * t;
      pts[i * 3] = _tipPos.x + this.pendOffset.x * swayCurve;
      pts[i * 3 + 1] = _tipPos.y - dropY * t;
      pts[i * 3 + 2] = _tipPos.z + this.pendOffset.y * swayCurve;
    }
    this.lineMesh.geometry.attributes.position.needsUpdate = true;
    this.lineMesh.visible = true;

    const endX = _tipPos.x + this.pendOffset.x;
    const endY = _tipPos.y - dropY;
    const endZ = _tipPos.z + this.pendOffset.y;

    if (this.isArtificialActive && this.idleLureGroup) {
      // NO BOBBER on artificial lures! Show the actual swinging 3D lure right at the end of the line!
      if (this.idleNaturalBaitRig) this.idleNaturalBaitRig.root.visible = false;
      this.idleBobber.visible = false;
      this.idleLureGroup.visible = true;
      this.idleLureGroup.position.set(endX, endY, endZ);
      // Hang vertically nose-up from line tie with natural pendulum tilt
      this.idleLureGroup.rotation.set(
        Math.PI * 0.5 + this.pendOffset.y * 1.4,
        this.camYaw + Math.sin(this.elapsed * 1.7) * 0.45,
        -this.pendOffset.x * 1.4
      );
      if (this.idleLureSpin) {
        this.idleLureSpin.rotation.z += delta * (1.8 + Math.abs(this.pendVel.x) * 4.5);
      }
    } else {
      // Natural bait shows miniature bobber halfway down + ANIMATED 3D bait on curved hook!
      if (this.idleLureGroup) this.idleLureGroup.visible = false;
      this.idleBobber.visible = true;
      const bt = 0.5;
      const bSway = bt * bt;
      this.idleBobber.position.set(
        _tipPos.x + this.pendOffset.x * bSway,
        _tipPos.y - dropY * bt,
        _tipPos.z + this.pendOffset.y * bSway
      );
      this.idleBobber.rotation.set(this.pendOffset.y * 0.9, 0, -this.pendOffset.x * 0.9);

      if (this.idleNaturalBaitRig) {
        const nb = this.idleNaturalBaitRig;
        nb.root.visible = true;
        nb.root.position.set(endX, endY, endZ);
        nb.root.rotation.set(
          this.pendOffset.y * 1.35,
          this.camYaw + Math.sin(this.elapsed * 1.25) * 0.35,
          -this.pendOffset.x * 1.35
        );
        animateNaturalBait(nb, this.elapsed, Math.hypot(this.pendVel.x, this.pendVel.y));
      }
    }
  }

  /** Resolves player against cabin, shop, barrels, crate, AND all tree/palm trunks! */
  private resolveCollisions(nx: number, nz: number): { x: number; z: number } {
    let x = nx;
    let z = nz;

    // 1. Box colliders (Cabin, Lojinha counter/walls, barrels, crate)
    for (let i = 0; i < this.world.boxColliders.length; i++) {
      const b = this.world.boxColliders[i];
      const closestX = THREE.MathUtils.clamp(x, b.minX, b.maxX);
      const closestZ = THREE.MathUtils.clamp(z, b.minZ, b.maxZ);
      const dx = x - closestX;
      const dz = z - closestZ;
      const dSq = dx * dx + dz * dz;
      if (dSq < PLAYER_RADIUS * PLAYER_RADIUS) {
        if (dSq > 0.00001) {
          const d = Math.sqrt(dSq);
          const push = PLAYER_RADIUS - d;
          x += (dx / d) * push;
          z += (dz / d) * push;
        } else {
          // Inside box edge fallback: push out toward +Z
          z = b.maxZ + PLAYER_RADIUS;
        }
      }
    }

    // 2. Circle colliders (Every single tree & palm trunk!)
    for (let i = 0; i < this.world.treeColliders.length; i++) {
      const c = this.world.treeColliders[i];
      const dx = x - c.x;
      const dz = z - c.z;
      const minDist = c.r + PLAYER_RADIUS;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDist * minDist && dSq > 0.00001) {
        const d = Math.sqrt(dSq);
        const push = minDist - d;
        x += (dx / d) * push;
        z += (dz / d) * push;
      }
    }

    return { x, z };
  }

  private updateMovement(delta: number): void {
    if (this.pausedForModal || !this.started || this.phase === 'inspecting') return;

    let ix = this.moveX;
    let iy = this.moveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy -= 1;
    const mag = Math.hypot(ix, iy);
    if (mag > 1) {
      ix /= mag;
      iy /= mag;
    }

    if (this.inBoat && this.boatRig && this.equippedBoatId) {
      const boatSpec = BOAT_BY_ID[this.equippedBoatId];
      const canDrive = this.phase === 'idle' || this.phase === 'lost';
      const throttle = canDrive ? iy : 0;
      const steer = canDrive ? ix : 0;

      const targetSpeed = throttle * boatSpec.maxSpeed;
      this.boatSpeed = THREE.MathUtils.damp(this.boatSpeed, targetSpeed, 2.8, delta);
      if (Math.abs(steer) > 0.05) {
        const rev = this.boatSpeed < -0.5 ? -1 : 1;
        this.boatYaw -= steer * boatSpec.turnSpeed * rev * delta * (0.55 + Math.abs(this.boatSpeed) / (boatSpec.maxSpeed + 2));
      }

      const nx = this.boatPos.x + Math.sin(this.boatYaw) * this.boatSpeed * delta;
      const nz = this.boatPos.z + Math.cos(this.boatYaw) * this.boatSpeed * delta;
      const inDockBox = Math.abs(nx) < 5.2 && nz < 16.0;
      if (!inDockBox) {
        this.boatPos.x = THREE.MathUtils.clamp(nx, -72, 72);
        this.boatPos.z = THREE.MathUtils.clamp(nz, 4.4, RIVER_FAR_BANK_Z - 6.5);
      } else {
        this.boatSpeed *= 0.55;
      }

      const wh = getWaterHeightAt(this.boatPos.x, this.boatPos.z, this.elapsed, this.world.waterUniforms.uWaveScale.value);
      const whF = getWaterHeightAt(
        this.boatPos.x + Math.sin(this.boatYaw) * 1.4,
        this.boatPos.z + Math.cos(this.boatYaw) * 1.4,
        this.elapsed,
        this.world.waterUniforms.uWaveScale.value
      );
      const whR = getWaterHeightAt(
        this.boatPos.x + Math.cos(this.boatYaw) * 0.8,
        this.boatPos.z - Math.sin(this.boatYaw) * 0.8,
        this.elapsed,
        this.world.waterUniforms.uWaveScale.value
      );

      this.boatPos.y = wh;
      this.boatRig.root.position.copy(this.boatPos);
      this.boatRig.root.rotation.order = 'YXZ';
      this.boatRig.root.rotation.y = this.boatYaw;
      this.boatRig.root.rotation.x = THREE.MathUtils.damp(
        this.boatRig.root.rotation.x,
        (wh - whF) * 0.25 - Math.abs(this.boatSpeed) * 0.008,
        6,
        delta
      );
      this.boatRig.root.rotation.z = THREE.MathUtils.damp(
        this.boatRig.root.rotation.z,
        (wh - whR) * 0.35 + steer * (this.boatSpeed / boatSpec.maxSpeed) * 0.1,
        6,
        delta
      );

      if (this.boatRig.propeller) {
        this.boatRig.propeller.rotation.z += delta * (4 + Math.abs(this.boatSpeed) * 4.2);
      }
      if (this.boatRig.paddle && Math.abs(this.boatSpeed) > 0.3) {
        this.boatRig.paddle.rotation.x = Math.sin(this.elapsed * 5.2) * 0.32;
      }

      this.audio.updateBoatMotor(this.boatSpeed / boatSpec.maxSpeed, this.equippedBoatId === 'voadeira');

      this.boatWakeTimer -= delta;
      if (Math.abs(this.boatSpeed) > 1.2 && this.boatWakeTimer <= 0) {
        this.boatWakeTimer = 0.26;
        this.world.pushRipple(
          this.boatPos.x - Math.sin(this.boatYaw) * 2.4,
          this.boatPos.z - Math.cos(this.boatYaw) * 2.4,
          this.elapsed,
          0.78
        );
      }

      _v1.copy(this.boatRig.seatPosition).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.boatYaw);
      this.playerPos.copy(this.boatPos).add(_v1);
      this.currentZone = this.getCurrentCastZone(this.playerPos.x, this.playerPos.z + 6);
      this.walkAnim = 0;
      return;
    }

    // If player sits on the Lagoa bench, glide softly onto the front edge of the seat (zero armrest clipping!)
    if (this.sittingOnBench) {
      if ((this.phase === 'idle' || this.phase === 'lost') && Math.hypot(ix, iy) > 0.35) {
        this.sittingOnBench = false;
      } else {
        const seatFwdX = POND_BENCH_POS.x + Math.sin(POND_BENCH_FACING_YAW) * 0.28;
        const seatFwdZ = POND_BENCH_POS.z + Math.cos(POND_BENCH_FACING_YAW) * 0.28;
        this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, seatFwdX, 7.5, delta);
        this.playerPos.z = THREE.MathUtils.damp(this.playerPos.z, seatFwdZ, 7.5, delta);
        this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, POND_BENCH_POS.y, 7.5, delta);
        this.walkAnim = THREE.MathUtils.damp(this.walkAnim, 0, 10, delta);
        this.currentZone = 'lagoa';
        return;
      }
    }

    // Wide open starting island walking! No cramped invisible walls blocking bushes or clearing!
    const allowWalk = this.phase === 'idle' || this.phase === 'lost';
    if (allowWalk && Math.hypot(ix, iy) > 0.08) {
      const speed = 5.6;
      const forwardX = Math.sin(this.camYaw);
      const forwardZ = Math.cos(this.camYaw);
      const rightX = -Math.cos(this.camYaw);
      const rightZ = Math.sin(this.camYaw);

      const nx = this.playerPos.x + (forwardX * iy + rightX * ix) * speed * delta;
      const nz = this.playerPos.z + (forwardZ * iy + rightZ * ix) * speed * delta;

      const onMainDock = Math.abs(nx) <= 3.15 && nz >= -5.5 && nz <= 12.1;
      const onBoatSlip = nx >= 2.8 && nx <= 8.6 && nz >= 4.0 && nz <= 8.3;
      const onPondDeck = Math.abs(nx - POND_DECK_POS.x) <= 2.85 && Math.abs(nz - POND_DECK_POS.z) <= 1.85;
      // Strict curved shoreline invisible wall so player NEVER steps into river or Lagoa water!
      const safeRiverBankZ = getNearRiverEdgeZ(nx) - 1.35;
      const onOpenIsland =
        nx >= -50 &&
        nx <= 50 &&
        nz >= -62 &&
        nz <= safeRiverBankZ &&
        !isPointInPond(nx, nz, 1.35);

      if (onMainDock || onBoatSlip || onPondDeck || onOpenIsland) {
        const resolved = this.resolveCollisions(nx, nz);
        this.playerPos.x = resolved.x;
        this.playerPos.z = resolved.z;
      }
      this.walkAnim += delta * 10.5;
    } else {
      this.walkAnim = THREE.MathUtils.damp(this.walkAnim, 0, 10, delta);
    }

    if (this.boatRig && !this.inBoat) {
      const wh = getWaterHeightAt(this.boatPos.x, this.boatPos.z, this.elapsed, this.world.waterUniforms.uWaveScale.value);
      this.boatRig.root.position.y = wh;
      this.boatRig.root.rotation.z = Math.sin(this.elapsed * 1.6) * 0.04;
      this.boatRig.root.rotation.x = Math.cos(this.elapsed * 1.2) * 0.025;
    }

    const onDockSurface =
      Math.abs(this.playerPos.x) <= 3.5 && this.playerPos.z > -1.8 && this.playerPos.z <= 12.6 ||
      (this.playerPos.x >= 2.6 && this.playerPos.x <= 9.0 && this.playerPos.z >= 3.6 && this.playerPos.z <= 8.8);
    this.playerPos.y = onDockSurface
      ? DOCK_DECK_Y
      : this.nearPondDeck()
      ? POND_DECK_POS.y
      : Math.max(1.0, getTerrainHeightAt(this.playerPos.x, this.playerPos.z));
    this.currentZone = this.getCurrentCastZone(this.playerPos.x, this.playerPos.z + (this.playerPos.z < -18 ? -10 : 8));
  }

  private updateFishingLogic(delta: number): void {
    const rod = this.rodId ? getEffectiveRodStats(this.rodId, this.reelId) : ROD_BY_ID.bambu;
    let bendFwd = 0.05;
    let bendSide = this.rodTurnSwayX * 0.8;
    let rightArmPitch = 0.16 + this.rodTurnSwayY * 0.45;
    let leftArmZ = -0.52;
    this.lineTargetActive = false;

    if (this.phase === 'inspecting' && this.inspectedRig) {
      this.inspectAnimT = Math.min(1, this.inspectAnimT + delta * 2.5);
      if (!this.isDraggingCam) {
        this.inspectRotY += this.inspectVelY * delta;
        this.inspectVelY = THREE.MathUtils.damp(this.inspectVelY, 0, 6.5, delta);
      }
      this.inspectedRig.root.rotation.set(this.inspectRotX, this.inspectRotY, 0);
      const handBob = Math.sin(this.elapsed * 1.9) * 0.014;
      const boga = !!this.catchResult?.usedBogaGrip;
      this.inspectedRig.root.position.set(0, this.inspectFishBaseY + handBob, this.inspectFishBaseZ);
      // Organic, smooth breathing + curved tail-flop struggle (zero brutal rapid shaking!)
      updateFishSwim(this.inspectedRig, this.elapsed, 0.85, boga ? 0.55 : 0.78);

      // Hands dynamically hug the exact measured flanks (or Boga Grip) of every single fish species!
      this.fpArms.rightArm.position.set(
        THREE.MathUtils.damp(this.fpArms.rightArm.position.x, this.inspectGripX, 10, delta),
        THREE.MathUtils.damp(this.fpArms.rightArm.position.y, this.inspectGripY + handBob, 10, delta),
        THREE.MathUtils.damp(this.fpArms.rightArm.position.z, this.inspectGripZ, 10, delta)
      );
      this.fpArms.leftArm.position.set(
        THREE.MathUtils.damp(this.fpArms.leftArm.position.x, -this.inspectGripX * (boga ? 0.88 : 1.0), 10, delta),
        THREE.MathUtils.damp(this.fpArms.leftArm.position.y, this.inspectGripY - (boga ? 0.05 : 0) + handBob, 10, delta),
        THREE.MathUtils.damp(this.fpArms.leftArm.position.z, this.inspectGripZ, 10, delta)
      );
      return;
    }

    // Restore normal FP fishing arms posture with physical turn-sway mass lag!
    const armRestY = this.sittingOnBench ? -0.25 : -0.34;
    this.fpArms.rightArm.position.x = THREE.MathUtils.damp(this.fpArms.rightArm.position.x, 0.34 + this.rodTurnSwayX * 0.075, 9, delta);
    this.fpArms.rightArm.position.y = THREE.MathUtils.damp(this.fpArms.rightArm.position.y, armRestY + this.rodTurnSwayY * 0.05, 9, delta);
    this.fpArms.rightArm.position.z = THREE.MathUtils.damp(this.fpArms.rightArm.position.z, -0.44, 8, delta);
    this.fpArms.rightArm.rotation.y = THREE.MathUtils.damp(this.fpArms.rightArm.rotation.y, 0.1 + this.rodTurnSwayX * 0.34, 9, delta);
    this.fpArms.leftArm.position.x = THREE.MathUtils.damp(this.fpArms.leftArm.position.x, -0.18 + this.rodTurnSwayX * 0.055, 9, delta);
    this.fpArms.leftArm.position.y = THREE.MathUtils.damp(this.fpArms.leftArm.position.y, -0.44 + this.rodTurnSwayY * 0.04, 9, delta);

    if (this.phase === 'charging') {
      this.castPower += this.castDir * delta * 1.15;
      if (this.castPower >= 1) {
        this.castPower = 1;
        this.castDir = -1;
      } else if (this.castPower <= 0.15) {
        this.castPower = 0.15;
        this.castDir = 1;
      }
      // Pull rod smoothly UP/BACK when charging a cast
      rightArmPitch = 0.38 + this.castPower * 0.42;
      bendFwd = -0.45 * this.castPower;
    } else if (this.phase === 'casting') {
      this.castFlightT += delta / this.castFlightDur;
      const t = Math.min(1, this.castFlightT);
      this.bobberPos.lerpVectors(this.castStart, this.castTarget, t);
      this.bobberPos.y += Math.sin(t * Math.PI) * (3.0 + this.castPower * 4.5);

      if (this.isArtificialActive && this.lureGroup) {
        this.lureGroup.position.copy(this.bobberPos);
      } else {
        this.bobber.position.copy(this.bobberPos);
      }
      this.lineTargetPos.copy(this.bobberPos);
      this.lineTargetSag = 0.28 * (1 - t);
      this.lineTargetActive = true;
      rightArmPitch = THREE.MathUtils.lerp(0.85, 0.08, t);
      bendFwd = Math.sin(t * Math.PI) * 0.36;

      if (t >= 1) {
        this.world.pushRipple(this.bobberPos.x, this.bobberPos.z, this.elapsed, 1.0);
        this.spawnSplash(this.bobberPos.x, this.bobberPos.z, 10, 0.72);
        this.audio.playSplash(0.6);

        if (this.isArtificialActive) {
          this.phase = 'retrieving';
          this.lureDistance = Math.hypot(this.bobberPos.x - this.playerPos.x, this.bobberPos.z - this.playerPos.z);
          this.pushStatus('Recolha ou dê toques para atrair predadores');
        } else {
          this.phase = 'waiting';
          this.waitTimer = 2.0 + Math.random() * 3.4;
          this.nibblesLeft = 1 + Math.floor(Math.random() * 3);
          this.pushStatus('Aguardando o peixe beliscar...');
        }
      }
    } else if (this.phase === 'retrieving' && this.isArtificialActive && this.lureGroup) {
      const bait = BAIT_BY_ID[this.baitId];
      const depthY = bait.lureDepth === 'superficie' ? 0.0 : bait.lureDepth === 'meia_agua' ? -0.35 : -0.75;

      // Decay twitch jerk & attraction gradually
      this.lureTwitchAnim = THREE.MathUtils.damp(this.lureTwitchAnim, 0, 7, delta);
      this.lureTwitchOffset = THREE.MathUtils.damp(this.lureTwitchOffset, 0, 8, delta);
      this.lureAttraction = Math.max(0, this.lureAttraction - delta * 0.045);

      if (this.isReeling) {
        this.audio.playReelClick(0.35);
        this.lureAttraction = Math.min(1.0, this.lureAttraction + delta * 0.14);
        _v2.subVectors(this.bobberPos, this.playerPos);
        _v2.y = 0;
        const d = _v2.length();
        this.lureDistance = d;
        if (d < 2.8) {
          this.cancelCast();
          this.pushStatus('Isca recolhida');
        } else {
          _v2.normalize();
          const reelSpd = 3.6 + (bait.lureDepth === 'superficie' ? 0.8 : 0);
          this.bobberPos.x -= _v2.x * reelSpd * delta;
          this.bobberPos.z -= _v2.z * reelSpd * delta;
          if (Math.random() < delta * (bait.lureDepth === 'superficie' ? 5.5 : 1.5)) {
            this.world.pushRipple(this.bobberPos.x, this.bobberPos.z, this.elapsed, 0.55);
          }
          // Random explosive strike chance while retrieving!
          if (this.lureAttraction > 0.35 && Math.random() < delta * this.lureAttraction * 0.38) {
            this.triggerBite();
          }
        }
      }

      const wh = getWaterHeightAt(this.bobberPos.x, this.bobberPos.z, this.elapsed, this.world.waterUniforms.uWaveScale.value);
      const zigZag = Math.sin(this.elapsed * 9) * (this.isReeling ? 0.12 : 0.02);
      this.lureGroup.position.set(this.bobberPos.x + zigZag, wh + depthY + this.lureTwitchOffset * 0.25, this.bobberPos.z);
      this.lureGroup.lookAt(this.playerPos.x, this.lureGroup.position.y, this.playerPos.z);
      if (this.lureSpinPart) {
        this.lureSpinPart.rotation.z += delta * (this.isReeling ? 22 : 3);
      }

      rightArmPitch = 0.12 + this.lureTwitchAnim * 0.38;
      bendFwd = 0.12 + (this.isReeling ? 0.18 : 0) + this.lureTwitchAnim * 0.32;
      leftArmZ = this.isReeling ? -0.49 + Math.sin(this.elapsed * 18) * 0.03 : -0.52;
      this.lineTargetPos.copy(this.lureGroup.position);
      this.lineTargetSag = this.isReeling ? 0.16 : 0.65;
      this.lineTargetActive = true;
    } else if (this.phase === 'waiting' || this.phase === 'nibble') {
      const wh = getWaterHeightAt(this.bobberPos.x, this.bobberPos.z, this.elapsed, this.world.waterUniforms.uWaveScale.value);
      this.bobberDip = THREE.MathUtils.damp(this.bobberDip, 0, 8, delta);
      this.bobber.position.set(this.bobberPos.x, wh - 0.02 - this.bobberDip, this.bobberPos.z);
      this.lineTargetPos.copy(this.bobber.position);
      this.lineTargetSag = 0.85;
      this.lineTargetActive = true;

      if (this.phase === 'waiting') {
        this.waitTimer -= delta;
        if (this.waitTimer <= 0) {
          if (this.nibblesLeft > 0) {
            this.phase = 'nibble';
            this.nibblesLeft--;
            this.bobberDip = 0.22;
            this.nibbleTimer = 0.65 + Math.random() * 0.75;
            this.world.pushRipple(this.bobberPos.x, this.bobberPos.z, this.elapsed, 0.55);
            this.audio.playNibble();
            bendFwd = 0.24;
          } else {
            this.triggerBite();
          }
        }
      } else {
        this.nibbleTimer -= delta;
        if (this.nibbleTimer <= 0) {
          this.phase = 'waiting';
          this.waitTimer = 0.55 + Math.random() * 0.65;
        }
      }
    } else if (this.phase === 'bite') {
      const wh = getWaterHeightAt(this.bobberPos.x, this.bobberPos.z, this.elapsed, this.world.waterUniforms.uWaveScale.value);
      this.bobberDip = 0.44 + Math.sin(this.elapsed * 22) * 0.08;
      _endPos.set(this.bobberPos.x, wh - this.bobberDip, this.bobberPos.z);
      if (this.isArtificialActive && this.lureGroup) this.lureGroup.position.copy(_endPos);
      else this.bobber.position.copy(_endPos);

      this.lineTargetPos.copy(_endPos);
      this.lineTargetSag = 0.08;
      this.lineTargetActive = true;
      bendFwd = 0.62 + Math.sin(this.elapsed * 24) * 0.16;
      rightArmPitch = 0.04;

      this.biteRing.position.set(this.bobberPos.x, WATER_Y + 0.06, this.bobberPos.z);
      const pulse = 1.0 + ((this.elapsed * 3.0) % 1.0) * 2.4;
      this.biteRing.scale.setScalar(pulse);
      (this.biteRing.material as THREE.MeshBasicMaterial).opacity = 1.0 - ((this.elapsed * 3.0) % 1.0);

      this.biteWindowTimer -= delta;
      if (this.biteWindowTimer <= 0) {
        this.cancelCast();
        this.pushStatus('O peixe soltou a isca...');
      }
    } else if (this.phase === 'fighting' && this.fight) {
      const f = this.fight;
      const sp = f.species;
      const sizeFactor = 0.65 + (f.weightKg / Math.max(1, sp.maxWeightKg)) * 1.15;

      // REAL-LIFE HOISTING OUT OF WATER animation (prevents fish ever clipping through dock planks!)
      if (f.isLanding) {
        f.landingT = Math.min(1, f.landingT + delta / 0.78);
        const t = f.landingT;
        const ease = 1 - Math.pow(1 - t, 2.2);
        const handTargetX = this.playerPos.x + Math.sin(this.camYaw) * 1.05;
        const handTargetZ = this.playerPos.z + Math.cos(this.camYaw) * 1.05;
        const handTargetY = this.playerPos.y + 1.1;

        f.pos.x = THREE.MathUtils.lerp(f.landingStart.x, handTargetX, ease);
        f.pos.z = THREE.MathUtils.lerp(f.landingStart.z, handTargetZ, ease);
        f.pos.y = THREE.MathUtils.lerp(f.landingStart.y, handTargetY, ease) + Math.sin(t * Math.PI) * 1.15;
        f.rig.root.position.copy(f.pos);
        f.rig.root.rotation.y = this.camYaw + Math.PI * 0.5;
        f.rig.root.rotation.x = THREE.MathUtils.lerp(-0.85, -0.1, t);
        f.rig.root.rotation.z = Math.sin(this.elapsed * 9) * 0.14 * (1 - t);
        updateFishSwim(f.rig, this.elapsed, 1.4, 0.7);

        rightArmPitch = THREE.MathUtils.lerp(0.24, 0.62, ease);
        bendFwd = THREE.MathUtils.lerp(0.85, 0.42, ease);
        bendSide = 0;
        this.lineTargetPos.copy(f.pos);
        this.lineTargetSag = 0.04;
        this.lineTargetActive = true;
        this.audio.updateDragSound(0);

        if (Math.random() < delta * 14 && t < 0.7) {
          this.spawnSplash(f.pos.x, f.pos.z, 2, 0.45);
        }

        if (t >= 1) {
          this.enterInspectionPhase(f);
        }
      } else {
        f.surgeTimer -= delta;
        if (f.surgeTimer <= 0) {
          f.isSurging = !f.isSurging;
          f.surgeTimer = f.isSurging ? 1.3 + Math.random() * 1.9 : 1.5 + Math.random() * 2.0;
          if (f.isSurging) {
            f.dartDir = Math.random() < 0.5 ? -1 : 1;
            this.world.pushRipple(f.pos.x, f.pos.z, this.elapsed, 1.0);
          }
        }

        f.dartTimer -= delta;
        if (f.dartTimer <= 0) {
          f.dartDir *= -1;
          f.dartTimer = 0.9 + Math.random() * 1.4;
        }

        f.jumpCooldown -= delta;
        if (!f.isJumping && f.isSurging && f.stamina > 0.25 && f.jumpCooldown <= 0 && f.lineOut > 4.2) {
          if (Math.random() < sp.jumpChance * 0.75) {
            f.isJumping = true;
            f.jumpVelY = 4.9 + Math.random() * 2.7;
            f.jumpCooldown = 3.6 + Math.random() * 3.4;
            this.spawnSplash(f.pos.x, f.pos.z, 26, 1.4);
            this.world.pushRipple(f.pos.x, f.pos.z, this.elapsed, 1.6);
            this.audio.playSplash(1.0);
            this.cameraShake = 0.24;
          } else {
            f.jumpCooldown = 1.9;
          }
        }

        f.headShakeTimer -= delta;
        if (f.headShakeTimer <= 0) {
          f.isHeadShaking = !f.isHeadShaking && (f.isSurging || f.isJumping);
          f.headShakeTimer = f.isHeadShaking ? 0.55 + Math.random() * 0.65 : 1.6 + Math.random() * 2.1;
          if (f.isHeadShaking) {
            this.cameraShake = Math.max(this.cameraShake, 0.08 + Math.min(0.14, sp.pullPower * 0.05));
          }
        }

        const isBamboo = !rod.isSpinning;
        const staminaMult = 0.4 + f.stamina * 0.6;
        const surgeMult = f.isSurging ? 1.54 : 0.34;
        const headShakeMult = f.isHeadShaking ? 1.18 + Math.sin(this.elapsed * 26) * 0.14 : 1.0;
        const weightOverload =
          f.weightKg > rod.maxCatchWeightKg
            ? 1 + Math.min(1.15, (f.weightKg - rod.maxCatchWeightKg) / Math.max(4, rod.maxCatchWeightKg))
            : 1;
        const fishPullKg = sp.pullPower * 12.2 * sizeFactor * surgeMult * staminaMult * weightOverload * headShakeMult;
        const dragForceKg = isBamboo ? rod.lineStrengthKg * 0.65 : this.dragSetting * rod.lineStrengthKg;
        const reelPullKg = !isBamboo && this.isReeling ? rod.reelPower * 15.2 * (0.45 + this.dragSetting * 0.78) : 0;
        // Authentic Fishing Planet pump reward: lifting rod during a pause pulls in much more line!
        const pumpPullKg = this.isPumping ? rod.reelPower * (isBamboo ? 23.0 : f.isSurging ? 16.5 : 22.0) : 0;

        const rawTension =
          (fishPullKg * 0.74 + reelPullKg * 0.44 + pumpPullKg * (isBamboo ? 0.33 : 0.34)) /
          Math.max(10, rod.lineStrengthKg * 1.14);
        const jumpSpike = f.isJumping ? 0.16 : 0;
        // Spinning reel drag slip subtly relieves deadly tension spikes while singing out line!
        const dragRelief = !isBamboo && fishPullKg > dragForceKg ? 0.06 * (1 - this.dragSetting) : 0;
        f.tension = THREE.MathUtils.damp(
          f.tension,
          THREE.MathUtils.clamp(rawTension + jumpSpike - dragRelief, 0.04, 1.0),
          f.isHeadShaking ? 10 : 6.5,
          delta
        );
        f.rodLoad = THREE.MathUtils.damp(f.rodLoad, Math.min(1.0, f.tension * rod.flexFactor), 9.0, delta);

        let netSpeed = 0;
        if (this.isReeling || this.isPumping) {
          if (!isBamboo) this.audio.playReelClick(f.tension);
          const adv = reelPullKg + pumpPullKg - fishPullKg * 0.78;
          netSpeed = adv > 0 ? Math.min(isBamboo ? 4.8 : 5.8, adv * 0.24) : Math.max(-3.6, adv * 0.18);
        } else {
          if (fishPullKg > dragForceKg * 0.85) netSpeed = -Math.min(4.8, (fishPullKg - dragForceKg * 0.68) * 0.28);
          else if (f.isSurging) netSpeed = -0.58;
        }

        const staminaDrain = (0.05 + f.tension * 0.13 + (this.isPumping ? 0.08 : 0)) / Math.max(0.5, sp.stamina);
        f.stamina = Math.max(0.05, f.stamina - staminaDrain * delta);

        this.audio.updateDragSound(!isBamboo && netSpeed < -0.5 ? Math.min(1, Math.abs(netSpeed) / 3.5) : 0);

        f.lineOut = Math.max(1.8, f.lineOut - netSpeed * delta);
        _v2.subVectors(f.pos, this.playerPos);
        _v2.y = 0;
        if (_v2.lengthSq() < 0.01) _v2.set(0, 0, 1);
        _v2.normalize();
        _v3.set(-_v2.z, 0, _v2.x);

        const powerTier = THREE.MathUtils.clamp(
          sp.pullPower * 0.68 + (f.weightKg / Math.max(1, sp.maxWeightKg)) * 0.48,
          0.22,
          1.45
        );
        const lateralSpeed =
          sp.agility * (f.isSurging ? 3.8 + powerTier * 2.2 : 1.15) * f.dartDir * staminaMult;
        f.pos.x = this.playerPos.x + _v2.x * f.lineOut + _v3.x * lateralSpeed * delta;
        f.pos.z = this.playerPos.z + _v2.z * f.lineOut + _v3.z * lateralSpeed * delta;

        if (this.currentZone === 'lagoa') {
          const dx = (f.pos.x - POND_CENTER_X) / (POND_RADIUS_X - 1.5);
          const dz = (f.pos.z - POND_CENTER_Z) / (POND_RADIUS_Z - 1.5);
          const m = Math.hypot(dx, dz);
          if (m > 0.96) {
            f.pos.x = POND_CENTER_X + (dx / m) * (POND_RADIUS_X - 1.5) * 0.96;
            f.pos.z = POND_CENTER_Z + (dz / m) * (POND_RADIUS_Z - 1.5) * 0.96;
          }
        } else {
          f.pos.z = THREE.MathUtils.clamp(f.pos.z, 3.2, RIVER_FAR_BANK_Z - 4.5);
          f.pos.x = THREE.MathUtils.clamp(f.pos.x, -56, 56);
        }

        // Strict dock & pond-deck plank collision — fish NEVER clips inside boards!
        this.pushFishOutOfDocks(f.pos);

        const weightImpact = THREE.MathUtils.clamp(0.55 + Math.pow(f.weightKg, 0.35) * 0.45, 0.6, 2.2);
        if (f.isJumping) {
          f.jumpVelY -= 12.2 * delta;
          f.jumpY += f.jumpVelY * delta;
          if (f.jumpY <= 0) {
            f.jumpY = 0;
            f.isJumping = false;
            this.spawnSplash(f.pos.x, f.pos.z, Math.round(18 + weightImpact * 10), 0.92 + weightImpact * 0.38);
            this.world.pushRipple(f.pos.x, f.pos.z, this.elapsed, Math.min(2.1, 0.95 + weightImpact * 0.55));
            this.audio.playSplash(Math.min(1.0, 0.6 + weightImpact * 0.28));
            this.cameraShake = Math.max(this.cameraShake, 0.16 * weightImpact);
          }
        }

        // True deep-water fight: strong/heavy fish plunge ALL THE WAY near the riverbed/pond bed (NEVER clipping terrain!)
        const bedFloorY = Math.min(-0.45, getTerrainHeightAt(f.pos.x, f.pos.z) + 0.38);
        const maxAvailableDepth = Math.max(0.45, WATER_Y - bedFloorY);
        const desiredDive = f.isSurging
          ? Math.min(maxAvailableDepth, (0.35 + powerTier * 2.1) * (0.55 + 0.45 * staminaMult))
          : Math.min(maxAvailableDepth, 0.16 + powerTier * 0.55);
        const targetY = f.isJumping ? WATER_Y + f.jumpY : Math.max(bedFloorY, WATER_Y - desiredDive);
        f.pos.y = THREE.MathUtils.damp(f.pos.y, targetY, f.isSurging ? 6.5 : 4.2, delta);
        f.rig.root.position.copy(f.pos);
        const headingYaw = Math.atan2(_v2.x + _v3.x * f.dartDir * 0.65, _v2.z + _v3.z * f.dartDir * 0.65);
        f.rig.root.rotation.y = THREE.MathUtils.damp(f.rig.root.rotation.y, headingYaw, 8, delta);
        f.rig.root.rotation.x = f.isJumping ? -f.jumpVelY * 0.12 : (f.isSurging ? 0.24 * Math.min(1.4, powerTier) : 0.04);
        f.rig.root.rotation.z = f.isJumping ? Math.sin(this.elapsed * 16) * 0.22 : Math.sin(this.elapsed * 4.5) * 0.07;
        updateFishSwim(f.rig, this.elapsed, f.isSurging ? 2.6 : 1.0);

        if (f.isSurging && Math.random() < delta * 3.8 && WATER_Y - f.pos.y < 1.2) {
          this.spawnSplash(f.pos.x, f.pos.z, 5 + Math.round(weightImpact * 2), 0.52 + weightImpact * 0.2);
          this.world.pushRipple(f.pos.x, f.pos.z, this.elapsed, 0.55 + weightImpact * 0.25);
        }

        // Gently guide player view toward fish during fierce runs (stronger yank from heavier fish, respects bench limit!)
        const toFishYaw = Math.atan2(f.pos.x - this.playerPos.x, f.pos.z - this.playerPos.z);
        let dyaw = toFishYaw - this.camYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        if (!this.isDraggingCam) {
          const pullFollow = 1.6 + powerTier * 2.1;
          this.camYaw += dyaw * Math.min(1, delta * pullFollow);
          if (this.sittingOnBench) {
            let relBench = this.camYaw - POND_BENCH_FACING_YAW;
            while (relBench > Math.PI) relBench -= Math.PI * 2;
            while (relBench < -Math.PI) relBench += Math.PI * 2;
            this.camYaw = POND_BENCH_FACING_YAW + THREE.MathUtils.clamp(relBench, -0.72, 0.72);
          }
        }

        // VECTOR-DRIVEN REAL-LIFE ROD BEND:
        // Weak/far surface fish -> gentle bow. Heavy/deep-diving/sweeping fish -> pulled hard down & sideways toward fish!
        if (this.rodRig) {
          _tipPos.setFromMatrixPosition(this.rodRig.tipMarker.matrixWorld);
        } else {
          _tipPos.set(this.playerPos.x, this.playerPos.y + 1.8, this.playerPos.z);
        }
        const horizDist = Math.hypot(f.pos.x - _tipPos.x, f.pos.z - _tipPos.z);
        const dropBelowTip = Math.max(-0.5, _tipPos.y - f.pos.y);
        const lineAngleDown = Math.atan2(dropBelowTip, Math.max(0.8, horizDist));
        const overloadRatio = THREE.MathUtils.clamp(f.weightKg / Math.max(2, rod.maxCatchWeightKg), 0.3, 1.75);
        const fightQuiver = f.isHeadShaking
          ? Math.sin(this.elapsed * 28) * 0.14 * f.tension
          : f.isSurging
          ? Math.sin(this.elapsed * 16) * 0.065 * f.tension * Math.min(1.4, powerTier)
          : 0;
        const jumpSnapLift = f.isJumping ? -0.35 * Math.min(1, Math.max(0, f.jumpY / 1.4)) : 0;

        rightArmPitch = this.isPumping
          ? isBamboo ? 0.56 : 0.44
          : THREE.MathUtils.clamp(0.14 - f.tension * 0.16 - lineAngleDown * 0.2 + jumpSnapLift * -0.45, -0.24, 0.34);
        bendFwd = THREE.MathUtils.clamp(
          0.14 +
            f.rodLoad * (0.38 + overloadRatio * 0.24) +
            lineAngleDown * (0.62 + f.rodLoad * 1.18) * Math.min(1.35, 0.72 + powerTier * 0.45) +
            fightQuiver +
            jumpSnapLift,
          0.12,
          2.45
        );
        bendSide = THREE.MathUtils.clamp(
          (dyaw * 1.45 + f.dartDir * (f.isSurging ? 0.34 : 0.06) + (f.isHeadShaking ? Math.cos(this.elapsed * 26) * 0.22 : 0)) * (0.55 + powerTier * 0.6) +
            this.rodTurnSwayX * 0.45,
          -1.1,
          1.1
        );
        leftArmZ = !isBamboo && this.isReeling ? -0.49 + Math.sin(this.elapsed * 18) * 0.032 : -0.52;

        this.lineTargetPos.copy(f.pos);
        this.lineTargetSag = (1 - f.tension) * 0.22;
        this.lineTargetActive = true;

        if (f.tension > 0.92) {
          f.overloadTime += delta;
          this.cameraShake = Math.max(this.cameraShake, 0.08);
          if (f.overloadTime > 2.0) {
            this.audio.playLineSnap();
            this.audio.updateDragSound(0);
            this.scene.remove(f.rig.root);
            this.fight = null;
            this.phase = 'lost';
            this.isPumping = false;
            this.isReeling = false;
            this.bobber.visible = false;
            if (this.lureGroup) this.lureGroup.visible = false;
            this.lineMesh.visible = false;
            this.pushStatus(
              isBamboo ? 'A linha arrebentou! Solte para aliviar a vara' : 'A linha arrebentou! Reduza o freio ou alivie',
              3.4
            );
            return;
          }
        } else {
          f.overloadTime = Math.max(0, f.overloadTime - delta * 1.15);
        }

        if (f.lineOut > f.maxLineOut) {
          this.audio.playLineSnap();
          this.audio.updateDragSound(0);
          this.scene.remove(f.rig.root);
          this.fight = null;
          this.phase = 'lost';
          this.isPumping = false;
          this.isReeling = false;
          this.bobber.visible = false;
          if (this.lureGroup) this.lureGroup.visible = false;
          this.lineMesh.visible = false;
          this.pushStatus('O peixe levou toda a linha!', 3.2);
          return;
        }

        if (f.tension < 0.08 && !this.isReeling && !this.isPumping) {
          f.slackTime += delta;
          if (f.slackTime > 3.4) {
            this.audio.updateDragSound(0);
            this.scene.remove(f.rig.root);
            this.fight = null;
            this.phase = 'lost';
            this.bobber.visible = false;
            if (this.lureGroup) this.lureGroup.visible = false;
            this.lineMesh.visible = false;
            this.pushStatus('Linha frouxa! O peixe escapou', 3.0);
            return;
          }
        } else {
          f.slackTime = Math.max(0, f.slackTime - delta * 1.5);
        }

        // Trigger clean hoist-out-of-water landing BEFORE reaching the dock planks!
        const realDist = Math.hypot(f.pos.x - this.playerPos.x, f.pos.z - this.playerPos.z);
        const landDist = isBamboo ? 4.2 : 3.6;
        if (f.lineOut <= landDist || realDist <= landDist) {
          f.isLanding = true;
          f.landingT = 0;
          f.landingStart.copy(f.pos);
          this.isReeling = false;
          this.isPumping = false;
          this.audio.updateDragSound(0);
          this.spawnSplash(f.pos.x, f.pos.z, 24, 1.35);
          this.world.pushRipple(f.pos.x, f.pos.z, this.elapsed, 1.6);
          this.audio.playSplash(0.95);
          this.pushStatus(`Tirando ${f.species.name} da água!`, 1.4);
        }
      }
    }

    if (this.phase !== 'bite') {
      (this.biteRing.material as THREE.MeshBasicMaterial).opacity = 0;
    }

    // Physical ground / dock / water clearance: lift the rod smoothly so it NEVER clips through the floor when looking down!
    let targetGroundLift = 0;
    if (this.rodRig && this.rodRig.root.visible) {
      // Proactive pitch guard: starts lifting before the rod tip even touches the planks or dirt
      const pitchDown = Math.max(0, -this.camPitch - 0.16);
      targetGroundLift = Math.max(targetGroundLift, pitchDown * 1.18);

      // Exact world-space height check against terrain, wooden decks, and water surface beneath the rod tip
      _tipPos.setFromMatrixPosition(this.rodRig.tipMarker.matrixWorld);
      const onMainDockTip =
        Math.abs(_tipPos.x) <= 3.7 && _tipPos.z >= -6.6 && _tipPos.z <= 12.8;
      const onSlipTip =
        _tipPos.x >= 3.2 && _tipPos.x <= 9.6 && _tipPos.z >= 3.4 && _tipPos.z <= 9.4;
      const onPondDeckTip =
        Math.abs(_tipPos.x - POND_DECK_POS.x) <= 3.3 &&
        Math.abs(_tipPos.z - POND_DECK_POS.z) <= 2.3;
      const surfaceBelowTip = onMainDockTip || onSlipTip
        ? DOCK_DECK_Y
        : onPondDeckTip
        ? POND_DECK_POS.y
        : Math.max(WATER_Y, getTerrainHeightAt(_tipPos.x, _tipPos.z));
      const minAllowedTipY = surfaceBelowTip + 0.34;
      const deficit = minAllowedTipY - _tipPos.y;
      if (deficit > 0) {
        targetGroundLift = Math.max(targetGroundLift, this.rodGroundLift + deficit * 0.72 + 0.08);
      }
      targetGroundLift = THREE.MathUtils.clamp(targetGroundLift, 0, 1.18);
    }
    this.rodGroundLift = THREE.MathUtils.damp(this.rodGroundLift, targetGroundLift, 14, delta);

    const liftedArmPitch = THREE.MathUtils.clamp(rightArmPitch + this.rodGroundLift, -0.26, 1.28);
    const clearedBendFwd = this.rodGroundLift > 0.18 && this.phase !== 'fighting'
      ? Math.min(bendFwd, Math.max(-0.22, 0.25 - this.rodGroundLift * 0.35))
      : bendFwd;

    this.fpArms.rightArm.rotation.x = THREE.MathUtils.damp(this.fpArms.rightArm.rotation.x, liftedArmPitch, 13, delta);
    this.fpArms.leftArm.position.z = THREE.MathUtils.damp(this.fpArms.leftArm.position.z, leftArmZ, 12, delta);

    if (this.rodRig) {
      applyRodBend(
        this.rodRig,
        clearedBendFwd,
        bendSide,
        delta,
        (this.phase === 'fighting' || this.phase === 'retrieving') && this.isReeling,
        1.0 + this.dragSetting * 0.5
      );
    }
  }

  private updateCamera(delta: number): void {
    if (!this.started) {
      // Beautiful sweeping cinematic orbit over the pesque-pague river, dock, Lagoa & palms!
      const t = this.elapsed * 0.16;
      const camX = -2.0 + Math.sin(t) * 10.5;
      const camZ = 19.5 + Math.cos(t * 0.7) * 5.0;
      const camY = 4.6 + Math.sin(t * 0.55) * 1.0;
      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(1.5 + Math.sin(t * 0.4) * 3.0, 1.5, 2.0);
      return;
    }

    if (this.inBoat && Math.abs(this.boatSpeed) > 1.2 && !this.isDraggingCam && this.phase === 'idle') {
      let diff = this.boatYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, delta * 1.4);
    }

    // Apply physical inertial turning velocity + smooth rod mass sway + subtle head bank!
    if (!this.isDraggingCam && (Math.abs(this.camYawVel) > 0.005 || Math.abs(this.camPitchVel) > 0.005)) {
      this.camYaw += this.camYawVel * delta;
      this.camPitch += this.camPitchVel * delta;
      this.camYawVel = THREE.MathUtils.damp(this.camYawVel, 0, 10.5, delta);
      this.camPitchVel = THREE.MathUtils.damp(this.camPitchVel, 0, 11.5, delta);
    } else if (this.isDraggingCam) {
      this.camYawVel = THREE.MathUtils.damp(this.camYawVel, 0, 14, delta);
      this.camPitchVel = THREE.MathUtils.damp(this.camPitchVel, 0, 14, delta);
    }

    if (this.sittingOnBench) {
      let rel = this.camYaw - POND_BENCH_FACING_YAW;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.camYaw = POND_BENCH_FACING_YAW + THREE.MathUtils.clamp(rel, -0.72, 0.72);
    }
    this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.68, this.sittingOnBench ? 0.55 : 0.85);

    this.rodTurnSwayX = THREE.MathUtils.damp(this.rodTurnSwayX, THREE.MathUtils.clamp(-this.camYawVel * 0.14, -0.55, 0.55), 8.5, delta);
    this.rodTurnSwayY = THREE.MathUtils.damp(this.rodTurnSwayY, THREE.MathUtils.clamp(-this.camPitchVel * 0.11, -0.35, 0.35), 9.0, delta);
    const targetRoll = THREE.MathUtils.clamp(-this.camYawVel * 0.016, -0.055, 0.055) + (this.inBoat ? this.boatRig?.root.rotation.z ?? 0 : 0) * 0.15;
    this.camRoll = THREE.MathUtils.damp(this.camRoll, targetRoll, 9.5, delta);

    // Smooth sitting-on-bench camera lowering transition + natural breathing head-bob
    this.sitBlend = THREE.MathUtils.damp(this.sitBlend, this.sittingOnBench ? 1 : 0, 7.0, delta);
    const bobY = Math.sin(this.walkAnim * 1.6) * 0.042 + Math.sin(this.elapsed * 1.9) * 0.014;
    const seatDrop = this.sitBlend * 0.56;
    const eyeY = this.playerPos.y + EYE_HEIGHT - seatDrop + (this.inBoat ? -0.18 : 0) + bobY;

    this.camera.position.set(this.playerPos.x, eyeY, this.playerPos.z);

    if (this.cameraShake > 0.002) {
      this.camera.position.x += (Math.random() - 0.5) * this.cameraShake * 0.25;
      this.camera.position.y += (Math.random() - 0.5) * this.cameraShake * 0.25;
      this.cameraShake = THREE.MathUtils.damp(this.cameraShake, 0, 9, delta);
    }

    const cp = Math.cos(this.camPitch);
    _lookDir.set(Math.sin(this.camYaw) * cp, Math.sin(this.camPitch), Math.cos(this.camYaw) * cp);
    _v1.copy(this.camera.position).add(_lookDir);
    this.camera.lookAt(_v1);
    this.camera.rotateZ(this.camRoll);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const rawDt = this.clock.getDelta();
    const delta = Math.min(rawDt, 0.05);
    this.elapsed += delta;

    this.world.waterUniforms.uTime.value = this.elapsed;
    this.world.windUniforms.uTime.value = this.elapsed;
    for (let i = 0; i < this.world.swayObjects.length; i++) {
      const s = this.world.swayObjects[i];
      s.obj.rotation.z = s.baseRotZ + Math.sin(this.elapsed * s.speed + s.phase) * s.amp;
      s.obj.rotation.x = s.baseRotX + Math.cos(this.elapsed * s.speed * 0.78 + s.phase) * s.amp * 0.65;
    }
    for (let i = 0; i < this.world.lilyPads.length; i++) {
      const lp = this.world.lilyPads[i];
      lp.obj.position.y = getWaterHeightAt(lp.x, lp.z, this.elapsed, this.world.waterUniforms.uWaveScale.value) + 0.03;
      lp.obj.rotation.z = Math.sin(this.elapsed * 1.1 + lp.phase) * 0.04;
    }
    if (this.world.fireflies.visible) {
      this.world.fireflies.position.y = Math.sin(this.elapsed * 0.8) * 0.25;
    }

    // Friendly NPC Seu Zé actively turns head & shoulders toward player when nearby!
    this.world.seuZe.rightArm.rotation.x = -0.25 + Math.sin(this.elapsed * 1.6) * 0.08;
    const dShop = this.playerPos.distanceTo(SHOP_POSITION);
    if (dShop < 12.5) {
      const toPlayerYaw = Math.atan2(this.playerPos.x - SHOP_POSITION.x, this.playerPos.z - SHOP_POSITION.z);
      this.world.seuZe.root.rotation.y = THREE.MathUtils.damp(
        this.world.seuZe.root.rotation.y,
        THREE.MathUtils.clamp(toPlayerYaw * 0.45, -0.55, 0.55),
        4.5,
        delta
      );
      this.world.seuZe.head.rotation.y = THREE.MathUtils.damp(
        this.world.seuZe.head.rotation.y,
        THREE.MathUtils.clamp(toPlayerYaw * 0.6, -0.75, 0.75),
        6.0,
        delta
      );
      this.world.seuZe.rightArm.rotation.z = dShop < 5.5 ? Math.sin(this.elapsed * 3.8) * 0.18 : 0;
    } else {
      this.world.seuZe.root.rotation.y = THREE.MathUtils.damp(this.world.seuZe.root.rotation.y, 0, 2.5, delta);
      this.world.seuZe.head.rotation.y = THREE.MathUtils.damp(this.world.seuZe.head.rotation.y, 0, 3, delta);
      this.world.seuZe.rightArm.rotation.z = 0;
    }

    // Friendly quest master NPC Seu Jão on the cabin porch turns smoothly toward player!
    this.world.seuJao.rightArm.rotation.x = -0.2 + Math.sin(this.elapsed * 1.45 + 1.2) * 0.08;
    const jaoX = CABIN_POSITION.x;
    const jaoZ = CABIN_POSITION.z + 2.95;
    const dJao = Math.hypot(this.playerPos.x - jaoX, this.playerPos.z - jaoZ);
    if (dJao < 13.5) {
      const toPlayerYaw = Math.atan2(this.playerPos.x - jaoX, this.playerPos.z - jaoZ);
      this.world.seuJao.root.rotation.y = THREE.MathUtils.damp(
        this.world.seuJao.root.rotation.y,
        THREE.MathUtils.clamp(toPlayerYaw * 0.45, -0.58, 0.58),
        4.5,
        delta
      );
      this.world.seuJao.head.rotation.y = THREE.MathUtils.damp(
        this.world.seuJao.head.rotation.y,
        THREE.MathUtils.clamp(toPlayerYaw * 0.65, -0.82, 0.82),
        6.0,
        delta
      );
      this.world.seuJao.rightArm.rotation.z = dJao < 6.0 ? Math.sin(this.elapsed * 3.4) * 0.2 : 0;
    } else {
      this.world.seuJao.root.rotation.y = THREE.MathUtils.damp(this.world.seuJao.root.rotation.y, 0, 2.5, delta);
      this.world.seuJao.head.rotation.y = THREE.MathUtils.damp(this.world.seuJao.head.rotation.y, 0, 3, delta);
      this.world.seuJao.rightArm.rotation.z = 0;
    }

    // Ambient underwater swimming fish
    for (let i = 0; i < this.ambientFish.length; i++) {
      const af = this.ambientFish[i];
      af.angle += af.speed * delta;
      const fx = af.centerX + Math.cos(af.angle) * af.radius;
      const fz = af.centerZ + Math.sin(af.angle) * af.radius * 0.65;
      af.rig.root.position.set(fx, WATER_Y + af.depth + Math.sin(this.elapsed * 1.4 + i) * 0.07, fz);
      af.rig.root.rotation.y = Math.atan2(-Math.sin(af.angle), Math.cos(af.angle) * 0.65);
      updateFishSwim(af.rig, this.elapsed, 0.6);
    }

    // Long, peaceful real Day -> Sunset -> Starry Night -> Dawn cycle (12 min full loop!)
    this.timeOfDay = (this.timeOfDay + delta / 720) % 1;
    this.world.updateDayNight(this.timeOfDay, this.elapsed, this.settings.performanceMode);
    const isNightNow = this.getNightFactor() >= 0.52;
    if (this.started && isNightNow !== this.wasNightSpawn) {
      this.wasNightSpawn = isNightNow;
      this.pushStatus(
        isNightNow
          ? 'Anoiteceu! Bagres noturnos ativos: Jaú, Pirarara, Pintado e Cachara.'
          : 'Amanheceu! Peixes diurnos ativos: Tucunaré, Dourado e Matrinxã.'
      );
    }

    this.updateMovement(delta);
    this.updateFishingLogic(delta);
    this.updateSplashes(delta);
    this.updateCamera(delta);
    this.updateRemotePlayers(delta);
    // Force exact current-frame matrices BEFORE updating fishing line & pendulum -> ZERO sideways drift!
    this.camera.updateMatrixWorld(true);
    this.syncActiveLineAfterCamera(delta);
    this.audio.tickAmbient(this.elapsed);

    if (this.statusTimer > 0) {
      this.statusTimer -= delta;
      if (this.statusTimer <= 0) this.statusMessage = '';
    }

    if (!this.pausedForModal) {
      this.renderer.render(this.scene, this.camera);
    }

    this.fpsFrames++;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.45) {
      this.currentFps = Math.round(this.fpsFrames / this.fpsAccum);
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.09) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) this.afterDraw(this.tick);
    else this.frameId = requestAnimationFrame(this.tick);
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) this.frameId = window.setTimeout(poll, 5);
      else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private emitHud(): void {
    // Show Lojinha button ONLY when standing practically right at Seu Zé's front counter!
    const distToCounter = Math.hypot(
      this.playerPos.x - SHOP_POSITION.x,
      this.playerPos.z - (SHOP_POSITION.z + 2.55)
    );
    const nearShop = !this.inBoat && distToCounter < 2.85;

    // Show Seu Jão quest button ONLY when standing right in front of his cabin porch!
    const distToJao = Math.hypot(
      this.playerPos.x - CABIN_POSITION.x,
      this.playerPos.z - (CABIN_POSITION.z + 4.4)
    );
    const nearJao = !this.inBoat && distToJao < 3.6;

    const nearBoatDock =
      !this.inBoat &&
      this.equippedBoatId !== null &&
      Math.hypot(this.playerPos.x - 7.6, this.playerPos.z - 6.2) < 4.5 &&
      Math.abs(this.playerPos.y - DOCK_DECK_Y) < 2.2;
    const nearPondBench = this.nearPondBench();

    this.callbacks.onHudUpdate({
      phase: this.phase,
      castPower: this.castPower,
      lineTension: this.fight?.tension ?? 0,
      rodLoad: this.fight?.rodLoad ?? 0,
      fishStamina: this.fight?.stamina ?? 0,
      fishDistance: this.fight ? Math.round(this.fight.lineOut * 10) / 10 : 0,
      lureDistance: Math.round(this.lureDistance * 10) / 10,
      lureAttraction: this.lureAttraction,
      isArtificialActive: this.isArtificialActive,
      dragSetting: this.dragSetting,
      isFishSurging: this.fight?.isSurging ?? false,
      isFishJumping: this.fight?.isJumping ?? false,
      isHeadShaking: this.fight?.isHeadShaking ?? false,
      isLanding: this.fight?.isLanding ?? false,
      isReeling: this.isReeling,
      equippedRodIsSpinning: this.rodId ? ROD_BY_ID[this.rodId].isSpinning : false,
      inBoat: this.inBoat,
      nearShop,
      nearJao,
      nearBoatDock,
      nearPondBench,
      sittingOnBench: this.sittingOnBench,
      currentZone: this.currentZone,
      fps: this.currentFps,
      statusMessage: this.statusMessage,
      boatSpeedKmh: Math.round(Math.abs(this.boatSpeed) * 3.6),
      lineOut: this.fight?.lineOut ?? 0,
      catchResult: this.catchResult,
    });
  }

  private onResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.computePixelRatio(this.settings.performanceMode));
  }

  private onKeyDown(e: KeyboardEvent): void {
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) this.handleMainActionDown();
    } else if (e.code === 'KeyT') {
      this.triggerLureTwitch();
    } else if (e.code === 'KeyE') {
      if (this.sittingOnBench || this.nearPondBench()) {
        this.toggleBenchSit();
      } else if (this.inBoat || (this.equippedBoatId && this.playerPos.distanceTo(new THREE.Vector3(7.6, DOCK_DECK_Y, 6.2)) < 4.5)) {
        this.toggleBoat();
      }
    } else if (e.code === 'KeyF') {
      this.setPumping(true);
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    const tag = (document.activeElement as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') {
      this.keys.delete(e.code);
      return;
    }
    this.keys.delete(e.code);
    if (e.code === 'Space') this.handleMainActionUp();
    else if (e.code === 'KeyF') this.setPumping(false);
  }

  private onPointerDown(e: PointerEvent): void {
    if (!this.started || this.pausedForModal) return;
    this.audio.unlock();
    if (this.activeDragPointerId !== null) return;
    this.isDraggingCam = true;
    this.activeDragPointerId = e.pointerId;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
  }

  private onPointerMove(e: PointerEvent): void {
    if (!this.isDraggingCam || e.pointerId !== this.activeDragPointerId) return;
    const dx = e.clientX - this.lastDragX;
    const dy = e.clientY - this.lastDragY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;

    // During catch inspection, snappy smooth rotation with subtle vertical tilt + inertia!
    if (this.phase === 'inspecting') {
      const spin = dx * 0.026;
      this.inspectRotY += spin;
      this.inspectVelY = spin * 38;
      this.inspectRotX = THREE.MathUtils.clamp(this.inspectRotX + dy * 0.008, -0.45, 0.45);
      return;
    }

    const sens = 0.0064 * this.cameraSensitivity;
    const dYawStep = -dx * sens;
    const dPitchStep = (this.invertY ? dy : -dy) * sens;
    this.camYaw += dYawStep;
    this.camPitch += dPitchStep;
    // Feed real turning velocity into inertial camera glide + rod mass sway!
    this.camYawVel = THREE.MathUtils.clamp(dYawStep * 34, -8.5, 8.5);
    this.camPitchVel = THREE.MathUtils.clamp(dPitchStep * 34, -6.5, 6.5);
    this.rodTurnSwayX = THREE.MathUtils.damp(this.rodTurnSwayX, THREE.MathUtils.clamp(-this.camYawVel * 0.14, -0.55, 0.55), 14, 0.016);
    this.rodTurnSwayY = THREE.MathUtils.damp(this.rodTurnSwayY, THREE.MathUtils.clamp(-this.camPitchVel * 0.11, -0.35, 0.35), 14, 0.016);
    if (this.sittingOnBench) {
      // Physically limit seated head/rod rotation so it NEVER clips through bench backrest or armrests!
      let rel = this.camYaw - POND_BENCH_FACING_YAW;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.camYaw = POND_BENCH_FACING_YAW + THREE.MathUtils.clamp(rel, -0.72, 0.72);
    }
    this.camPitch = THREE.MathUtils.clamp(this.camPitch, -0.68, this.sittingOnBench ? 0.55 : 0.85);
  }

  private onPointerUp(e: PointerEvent): void {
    if (e.pointerId === this.activeDragPointerId) {
      this.isDraggingCam = false;
      this.activeDragPointerId = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownBound);
    window.removeEventListener('pointermove', this.handlePointerMoveBound);
    window.removeEventListener('pointerup', this.handlePointerUpBound);
    window.removeEventListener('pointercancel', this.handlePointerUpBound);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLostBound);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestoredBound);
    this.clearRemotePlayers();
    this.audio.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
