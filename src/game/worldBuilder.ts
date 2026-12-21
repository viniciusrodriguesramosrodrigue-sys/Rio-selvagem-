import * as THREE from 'three';
import { buildSeuJaoNpc, buildSeuZeNpc, SeuZeRig } from './models/gearAndBoats';
import { getBarkTexture, getGroundTexture, getThatchRoofTexture, getWoodPlankTexture } from './textures';
import { BoxCollider, CircleCollider } from './types';

export const WATER_Y = 0;
export const DOCK_DECK_Y = 1.15;
// Compact cozy pesque-pague river width (~52m across!)
export const RIVER_FAR_BANK_Z = 52;
export const MAX_RIPPLES = 8;

// Large calm Lagoa far behind the cabin clearing (zero crowding!)
export const POND_CENTER_X = -15.5;
export const POND_CENTER_Z = -39.5;
export const POND_RADIUS_X = 18.0;
export const POND_RADIUS_Z = 13.5;

// Bench & deck right on the south shore of the Lagoa facing the calm water (-Z)
export const POND_DECK_POS = new THREE.Vector3(-12.5, 1.08, -25.4);
export const POND_BENCH_POS = new THREE.Vector3(-10.1, 1.08, -25.0);
export const POND_BENCH_FACING_YAW = Math.atan2(
  POND_CENTER_X - POND_BENCH_POS.x,
  POND_CENTER_Z - POND_BENCH_POS.z
);

// Lojinha do Seu Zé set nicely inland away from the river edge with room all around
export const SHOP_POSITION = new THREE.Vector3(13.2, 1.0, -14.8);
export const CABIN_POSITION = new THREE.Vector3(-8.5, 1.0, -9.8);
export const BOAT_SPAWN_POSITION = new THREE.Vector3(10.6, WATER_Y, 6.2);

export function isPointInPond(x: number, z: number, margin = 0): boolean {
  const dx = (x - POND_CENTER_X) / (POND_RADIUS_X + margin);
  const dz = (z - POND_CENTER_Z) / (POND_RADIUS_Z + margin);
  return dx * dx + dz * dz < 1.0;
}

export function getPondFactor(x: number, z: number): number {
  const dx = (x - POND_CENTER_X) / POND_RADIUS_X;
  const dz = (z - POND_CENTER_Z) / POND_RADIUS_Z;
  return Math.sqrt(dx * dx + dz * dz);
}

export function getNearRiverEdgeZ(x: number): number {
  return -1.6 + Math.sin(x * 0.06) * 1.4 + Math.cos(x * 0.11) * 0.7;
}

export function getFarRiverEdgeZ(x: number): number {
  return RIVER_FAR_BANK_Z + Math.sin(x * 0.055 + 1.2) * 3.2 + Math.cos(x * 0.11) * 1.4;
}

export function getWaterHeightAt(x: number, z: number, timeSec: number, waveScale = 1): number {
  if (isPointInPond(x, z, 2.0)) {
    const p1 = Math.sin(x * 0.28 + z * 0.14 + timeSec * 1.15) * 0.022;
    const p2 = Math.cos(z * 0.34 - x * 0.18 - timeSec * 0.92) * 0.017;
    const p3 = Math.sin((x + z) * 0.52 + timeSec * 1.6) * 0.008;
    return WATER_Y + (p1 + p2 + p3) * waveScale;
  }
  const w1 = Math.sin(x * 0.16 + z * 0.1 - timeSec * 1.25) * 0.068;
  const w2 = Math.cos(z * 0.24 - x * 0.13 + timeSec * 1.05) * 0.048;
  const w3 = Math.sin(x * 0.38 - z * 0.22 - timeSec * 1.75) * 0.022;
  return WATER_Y + (w1 + w2 + w3) * waveScale;
}

export function getTerrainHeightAt(x: number, z: number): number {
  const nearEdge = getNearRiverEdgeZ(x);
  const farEdge = getFarRiverEdgeZ(x);

  // Smooth gentle bowl for the large Lagoa Calma
  const pondDist = getPondFactor(x, z);
  if (pondDist < 1.38) {
    const flatLand = 1.02;
    if (pondDist < 0.86) {
      return -2.7 + pondDist * 2.1;
    }
    const t = THREE.MathUtils.smoothstep(pondDist, 0.86, 1.38);
    return THREE.MathUtils.lerp(-0.82, flatLand, t);
  }

  if (z < nearEdge) {
    const d = nearEdge - z;
    // Wide open flat Amazonian clearing covering dock shore, cabin, inland shop, and Lagoa trail!
    const clearingFlat =
      Math.exp(-((x - 1.5) * (x - 1.5)) / 1350) * Math.exp(-((z + 18.0) * (z + 18.0)) / 920);
    const farRise = Math.max(0, -z - 52) * 0.24;
    const gentleRoll =
      Math.min(2.6, d * 0.045) +
      farRise +
      Math.sin(x * 0.065) * 0.38 +
      Math.cos(z * 0.075) * 0.28;
    const baseLand = Math.max(0.85, gentleRoll + 0.55);
    return THREE.MathUtils.lerp(baseLand, 1.02, clearingFlat * 0.94);
  }

  if (z > farEdge) {
    const d = z - farEdge;
    return Math.min(14, d * 0.26 + Math.sin(x * 0.06 + z * 0.05) * 1.8 + Math.cos(x * 0.12) * 0.8);
  }

  const norm = (z - nearEdge) / (farEdge - nearEdge);
  const channel = Math.sin(norm * Math.PI);
  return -0.35 - channel * 4.9;
}

export interface SwayObject {
  obj: THREE.Object3D;
  baseRotX: number;
  baseRotZ: number;
  speed: number;
  amp: number;
  phase: number;
}

export interface LilyPadBob {
  obj: THREE.Object3D;
  x: number;
  z: number;
  phase: number;
}

export interface WorldHandles {
  waterUniforms: {
    uTime: { value: number };
    uWaveScale: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
    uRipples: { value: THREE.Vector4[] };
    uDayFactor: { value: number };
    uQuality: { value: number };
  };
  windUniforms: { uTime: { value: number } };
  swayObjects: SwayObject[];
  lilyPads: LilyPadBob[];
  grassMesh: THREE.InstancedMesh;
  grassBaseCount: number;
  bushMesh: THREE.InstancedMesh;
  fireflies: THREE.Points;
  lanternLights: THREE.PointLight[];
  sunLight: THREE.DirectionalLight;
  seuZe: SeuZeRig;
  seuJao: SeuZeRig;
  boxColliders: BoxCollider[];
  treeColliders: CircleCollider[];
  pushRipple: (x: number, z: number, timeSec: number, strength?: number) => void;
  updateDayNight: (timeOfDay: number, elapsed: number, mode: 'economico' | 'equilibrado' | 'alto') => void;
  setQuality: (mode: 'economico' | 'equilibrado' | 'alto') => void;
}

function makePaintedSignTexture(title: string, subtitle: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4a301b';
  ctx.fillRect(0, 0, 768, 224);

  ctx.fillStyle = 'rgba(28, 17, 9, 0.25)';
  ctx.fillRect(0, 74, 768, 3);
  ctx.fillRect(0, 148, 768, 3);

  ctx.strokeStyle = '#24150a';
  ctx.lineWidth = 14;
  ctx.strokeRect(7, 7, 754, 210);
  ctx.strokeStyle = '#d4a656';
  ctx.lineWidth = 4;
  ctx.strokeRect(20, 20, 728, 184);

  ctx.fillStyle = '#faf0dc';
  ctx.font = 'bold 58px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(title, 384, 106);

  ctx.fillStyle = '#e5be6d';
  ctx.font = '600 28px sans-serif';
  ctx.fillText(subtitle, 384, 162);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

let _cachedLanternHaloTex: THREE.CanvasTexture | null = null;
function getLanternHaloTexture(): THREE.CanvasTexture {
  if (_cachedLanternHaloTex) return _cachedLanternHaloTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 245, 200, 1.0)');
  grad.addColorStop(0.22, 'rgba(255, 198, 92, 0.78)');
  grad.addColorStop(0.55, 'rgba(255, 145, 42, 0.28)');
  grad.addColorStop(1, 'rgba(255, 120, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _cachedLanternHaloTex = tex;
  return tex;
}

function buildLanternPost(
  pos: THREE.Vector3,
  armDirX: number,
  addLight: boolean,
  lightArr: THREE.PointLight[],
  glassMats: THREE.MeshStandardMaterial[],
  haloArr: THREE.Sprite[]
): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(pos);
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x4b321d, roughness: 0.86 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222325, roughness: 0.4, metalness: 0.78 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xff9b28,
    emissiveIntensity: 0.8,
    roughness: 0.22,
  });
  glassMats.push(glowMat);

  const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.5, 0.18), woodMat);
  post.position.y = 1.75;
  post.castShadow = true;
  g.add(post);

  const postCap = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.24), darkCapMatShared);
  postCap.position.y = 3.54;
  g.add(postCap);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.12, 0.12), woodMat);
  arm.position.set(armDirX * 0.44, 3.35, 0);
  g.add(arm);

  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.08), woodMat);
  brace.position.set(armDirX * 0.24, 3.08, 0);
  brace.rotation.z = armDirX > 0 ? 0.78 : -0.78;
  g.add(brace);

  const lx = armDirX * 0.84;
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.32, 5), ironMat);
  chain.position.set(lx, 3.16, 0);
  g.add(chain);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.14, 6), ironMat);
  cap.position.set(lx, 2.96, 0);
  g.add(cap);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.24, 6), glowMat);
  glass.position.set(lx, 2.78, 0);
  g.add(glass);

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.1, 0.06, 6), ironMat);
  base.position.set(lx, 2.64, 0);
  g.add(base);

  const haloMat = new THREE.SpriteMaterial({
    map: getLanternHaloTexture(),
    color: 0xffd584,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(lx, 2.78, 0);
  halo.scale.set(2.8, 2.8, 1);
  g.add(halo);
  haloArr.push(halo);

  if (addLight) {
    const pt = new THREE.PointLight(0xffb858, 1.5, 22, 1.45);
    pt.position.set(lx, 2.7, 0);
    g.add(pt);
    lightArr.push(pt);
  }
  return g;
}

const darkCapMatShared = new THREE.MeshStandardMaterial({ color: 0x332114, roughness: 0.88 });

function buildPalmTree(
  x: number,
  z: number,
  leanX: number,
  leanZ: number,
  height: number,
  barkMat: THREE.Material,
  frondMat: THREE.Material,
  swayList: SwayObject[],
  colliders: CircleCollider[]
): THREE.Group {
  const groundY = getTerrainHeightAt(x, z);
  const group = new THREE.Group();
  // Sink trunk deeply into terrain so it NEVER floats even on gentle slopes!
  group.position.set(x, groundY - 0.85, z);
  colliders.push({ x, z, r: 0.55 });

  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    pts.push(new THREE.Vector3(leanX * t * t * 1.9, t * (height + 0.55), leanZ * t * t * 1.9));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const trunk = new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.21, 7, false), barkMat);
  trunk.castShadow = true;
  group.add(trunk);

  const crown = new THREE.Group();
  crown.position.copy(pts[pts.length - 1]);
  group.add(crown);

  const nutMat = new THREE.MeshStandardMaterial({ color: 0x5c4223, roughness: 0.78 });
  for (let c = 0; c < 4; c++) {
    const ca = (c / 4) * Math.PI * 2;
    const nut = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), nutMat);
    nut.position.set(Math.cos(ca) * 0.22, -0.14, Math.sin(ca) * 0.22);
    crown.add(nut);
  }

  const frondCount = 8;
  for (let i = 0; i < frondCount; i++) {
    const ang = (i / frondCount) * Math.PI * 2 + ((x * 0.37) % 1);
    const frondPivot = new THREE.Group();
    frondPivot.rotation.y = ang;
    frondPivot.rotation.x = 0.26 + (i % 2) * 0.22;

    const bladeGeo = new THREE.PlaneGeometry(0.88, 3.25, 1, 5);
    const pos = bladeGeo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const ly = pos.getY(k) + 1.625;
      const t = ly / 3.25;
      const lx = pos.getX(k);
      pos.setX(k, lx * Math.sin(Math.max(0.08, t) * Math.PI));
      pos.setY(k, ly * 0.85);
      pos.setZ(k, t * t * 1.15);
    }
    bladeGeo.computeVertexNormals();
    const blade = new THREE.Mesh(bladeGeo, frondMat);
    blade.rotation.x = Math.PI * 0.36;
    blade.castShadow = false;
    frondPivot.add(blade);
    crown.add(frondPivot);
  }

  swayList.push({
    obj: crown,
    baseRotX: 0,
    baseRotZ: 0,
    speed: 1.0 + Math.random() * 0.4,
    amp: 0.05,
    phase: Math.random() * Math.PI * 2,
  });

  return group;
}

function createGrassTuftGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const bladeCount = 3;
  const segs = 2;
  let vOffset = 0;

  for (let b = 0; b < bladeCount; b++) {
    const yaw = (b / bladeCount) * Math.PI * 2 + 0.3;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const lean = 0.2 + (b % 2) * 0.1;
    const h = 0.68 + (b % 3) * 0.12;
    const baseW = 0.13;

    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const w = baseW * (1 - t * 0.92);
      const y = t * h - 0.1; // sunk deeply into ground so zero floating blades!
      const bend = t * t * lean;

      const x0 = -w * cosY - bend * sinY;
      const z0 = -w * sinY + bend * cosY;
      const x1 = w * cosY - bend * sinY;
      const z1 = w * sinY + bend * cosY;

      positions.push(x0, y, z0, x1, y, z1);
      uvs.push(0, t, 1, t);
    }

    for (let s = 0; s < segs; s++) {
      const a = vOffset + s * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    vOffset += (segs + 1) * 2;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createOrganicCanopyGeometry(): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(3.2, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n = Math.sin(x * 1.15) * Math.cos(z * 1.2) * 0.2 + Math.sin(y * 1.4) * 0.12;
    const scale = 1.0 + n;
    pos.setXYZ(i, x * scale * 1.2, y * scale * 0.72, z * scale * 1.2);
  }
  geo.computeVertexNormals();
  return geo;
}

export function buildAmazonWorld(
  scene: THREE.Scene,
  maxAniso: number,
  isSoftwareGl: boolean
): WorldHandles {
  const boxColliders: BoxCollider[] = [];
  const treeColliders: CircleCollider[] = [];

  const fogColor = new THREE.Color(0xc5d8cc);
  const fogDensity = 0.0085;
  scene.background = fogColor;
  scene.fog = new THREE.FogExp2(fogColor.getHex(), fogDensity);

  // Dynamic Amazonian Day & Night Sky Dome with sun, moon, and twinkling stars!
  const sunDir = new THREE.Vector3(0.45, 0.34, 0.83).normalize();
  const skyGeo = new THREE.SphereGeometry(210, 20, 14);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color(0x3a7aa8) },
      uMidColor: { value: new THREE.Color(0x9dc6c2) },
      uHorizonColor: { value: new THREE.Color(0xe6d3a8) },
      uSunDir: { value: sunDir },
      uNightFactor: { value: 0.0 },
      uTime: { value: 0.0 },
    },
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform float uNightFactor;
      uniform float uTime;
      varying vec3 vWorldPos;

      float hashStar(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.24, 0.84, h));

        vec3 sDir = normalize(uSunDir);
        float sunDot = max(dot(dir, sDir), 0.0);
        float dayVis = 1.0 - smoothstep(0.25, 0.85, uNightFactor);
        col += vec3(1.0, 0.82, 0.5) * pow(sunDot, 12.0) * 0.36 * dayVis;
        col += vec3(1.0, 0.96, 0.86) * smoothstep(0.995, 0.999, sunDot) * 1.25 * dayVis;

        // Soft moon disc opposite sun during night
        vec3 moonDir = -sDir;
        float moonDot = max(dot(dir, moonDir), 0.0);
        col += vec3(0.68, 0.78, 0.96) * pow(moonDot, 18.0) * 0.22 * uNightFactor;
        col += vec3(0.88, 0.93, 1.0) * smoothstep(0.997, 0.9992, moonDot) * 0.95 * uNightFactor;

        // Crisp twinkling stars above horizon at night
        if (uNightFactor > 0.08 && h > 0.08) {
          vec2 cell = floor(vec2(atan(dir.x, dir.z), dir.y) * 95.0);
          float rnd = hashStar(cell);
          if (rnd > 0.986) {
            float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + rnd * 90.0);
            col += vec3(0.9, 0.94, 1.0) * smoothstep(0.08, 0.35, h) * uNightFactor * twinkle * 0.92;
          }
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Crisp balanced lighting — fast 1024 shadow map with high normalBias = ZERO shadow acne!
  const hemi = new THREE.HemisphereLight(0xb2dfe8, 0x3b4d2a, 1.05);
  hemi.position.set(0, 50, 0);
  scene.add(hemi);

  const sunLight = new THREE.DirectionalLight(0xffe9bf, 2.0);
  sunLight.position.set(32, 38, 44);
  sunLight.castShadow = !isSoftwareGl;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 12;
  sunLight.shadow.camera.far = 115;
  sunLight.shadow.camera.left = -38;
  sunLight.shadow.camera.right = 38;
  sunLight.shadow.camera.top = 38;
  sunLight.shadow.camera.bottom = -38;
  sunLight.shadow.bias = -0.0028;
  sunLight.shadow.normalBias = 0.24;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight(0x88c4ce, 0.5);
  rimLight.position.set(-34, 20, -28);
  scene.add(rimLight);

  // Terrain mesh (covers full spacious starting island + Lagoa + compact river!)
  const terrainGeo = new THREE.PlaneGeometry(195, 195, 72, 68);
  terrainGeo.rotateX(-Math.PI / 2);
  terrainGeo.translate(-4, 0, -4);
  const tPos = terrainGeo.attributes.position;
  const tColors = new Float32Array(tPos.count * 3);
  const cBank = new THREE.Color(0x6e593b);
  const cGrass = new THREE.Color(0x3f5e2a);
  const cLush = new THREE.Color(0x2d4a22);
  const cBed = new THREE.Color(0x212c1b);
  const cTrail = new THREE.Color(0x816846);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const vx = tPos.getX(i);
    const vz = tPos.getZ(i);
    const vy = getTerrainHeightAt(vx, vz);
    tPos.setY(i, vy);

    if (vy < -0.1) {
      tmpCol.copy(cBed);
    } else if (vy < 0.65) {
      tmpCol.lerpColors(cBank, cGrass, Math.max(0, (vy + 0.1) / 0.75));
    } else if (vy < 3.6) {
      tmpCol.lerpColors(cGrass, cLush, (vy - 0.65) / 2.95);
    } else {
      tmpCol.copy(cLush);
    }

    // Warm dirt footpaths connecting dock -> Seu Zé's Lojinha & dock -> Lagoa Calma!
    const distToShopPath =
      Math.abs((vz + 5.5) + (vx - 0.5) * 0.55) < 2.2 && vx > -1.0 && vx < 14.5 && vz > -14.5 && vz < -3.0;
    const distToLagoaPath =
      Math.abs((vx + 0.5) - (vz + 4.0) * 0.52) < 2.2 && vz < -3.0 && vz > -27.0 && vx < 3.0 && vx > -16.0;
    if ((distToShopPath || distToLagoaPath) && vy > 0.45) {
      tmpCol.lerp(cTrail, 0.58);
    }

    tColors[i * 3] = tmpCol.r;
    tColors[i * 3 + 1] = tmpCol.g;
    tColors[i * 3 + 2] = tmpCol.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tColors, 3));
  terrainGeo.computeVertexNormals();
  const terrainMat = new THREE.MeshStandardMaterial({
    map: getGroundTexture(maxAniso),
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = false; // Zero shadow acne triangles on Android GPUs!
  terrainMesh.castShadow = false;
  scene.add(terrainMesh);

  // --- SILKY FISHING PLANET-STYLE WATER SHADER (3× faster on mobile!) ---
  const rippleUniformArray: THREE.Vector4[] = [];
  for (let i = 0; i < MAX_RIPPLES; i++) {
    rippleUniformArray.push(new THREE.Vector4(0, 0, -99, 0));
  }
  const waterUniforms = {
    uTime: { value: 0 },
    uWaveScale: { value: 1.0 },
    uSunDir: { value: sunDir },
    uFogColor: { value: fogColor },
    uFogDensity: { value: fogDensity },
    uRipples: { value: rippleUniformArray },
    uDayFactor: { value: 0.78 },
    uQuality: { value: 1.0 },
  };

  const makeWaterMat = (isPond: boolean) =>
    new THREE.ShaderMaterial({
      transparent: true,
      uniforms: {
        ...waterUniforms,
        uIsPond: { value: isPond ? 1.0 : 0.0 },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uWaveScale;
        uniform float uIsPond;
        uniform float uDayFactor;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        varying vec3 vWorldPos;
        varying float vRipple;
        varying float vWaveHeight;
        varying float vFogDepth;

        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          float h = 0.0;
          if (uIsPond > 0.5) {
            float p1 = sin(wp.x * 0.28 + wp.z * 0.14 + uTime * 1.15) * 0.022;
            float p2 = cos(wp.z * 0.34 - wp.x * 0.18 - uTime * 0.92) * 0.017;
            float p3 = sin((wp.x + wp.z) * 0.52 + uTime * 1.6) * 0.008;
            h = (p1 + p2 + p3) * uWaveScale;
          } else {
            float w1 = sin(wp.x * 0.16 + wp.z * 0.1 - uTime * 1.25) * 0.068;
            float w2 = cos(wp.z * 0.24 - wp.x * 0.13 + uTime * 1.05) * 0.048;
            float w3 = sin(wp.x * 0.38 - wp.z * 0.22 - uTime * 1.75) * 0.022;
            h = (w1 + w2 + w3) * uWaveScale;
          }

          float ripFoam = 0.0;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            vec4 r = uRipples[i];
            float age = uTime - r.z;
            if (age > 0.0 && age < 3.2 && r.w > 0.01) {
              float d = length(wp.xz - r.xy);
              float front = age * 4.4;
              float ring = exp(-pow(d - front, 2.0) * 3.1) * (1.0 - age / 3.2) * r.w;
              float crest = sin((d - front) * 9.5) * ring;
              h += crest * 0.095;
              ripFoam += ring * (0.65 + 0.35 * max(0.0, sin((d - front) * 9.5)));
            }
          }

          wp.y += h;
          vWorldPos = wp.xyz;
          vRipple = clamp(ripFoam, 0.0, 1.0);
          vWaveHeight = h;
          vec4 mvPos = viewMatrix * wp;
          vFogDepth = -mvPos.z;
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uWaveScale;
        uniform vec3 uSunDir;
        uniform vec3 uFogColor;
        uniform float uFogDensity;
        uniform float uIsPond;
        uniform float uDayFactor;
        uniform float uQuality;
        uniform vec4 uRipples[${MAX_RIPPLES}];
        varying vec3 vWorldPos;
        varying float vRipple;
        varying float vWaveHeight;
        varying float vFogDepth;

        // Flowing analytical wave normal (skips highest octaves in Economico mode for fast mobile FPS!)
        vec3 waterNormal(vec2 p, float t, float calm) {
          float dx = 0.0;
          float dz = 0.0;
          // Gentle downstream river current drift along +X
          vec2 flow = mix(vec2(-t * 0.62, 0.0), vec2(-t * 0.14, t * 0.06), calm);
          vec2 pf = p + flow;

          vec2 d1 = vec2(0.84, 0.54);
          vec2 d2 = vec2(-0.48, 0.88);
          vec2 d3 = vec2(0.95, -0.31);
          vec2 d4 = vec2(0.24, -0.97);

          float p1 = dot(pf, d1) * 0.58 - t * 1.1;
          float p2 = dot(pf, d2) * 0.96 + t * 1.25;
          float p3 = dot(pf, d3) * 1.65 - t * 1.65;
          float p4 = dot(pf, d4) * 2.75 + t * 2.05;

          float s = mix(0.082, 0.042, calm) * (0.65 + 0.35 * uWaveScale);
          dx += cos(p1) * d1.x * s
              + cos(p2) * d2.x * s * 0.78
              + cos(p3) * d3.x * s * 0.55
              + cos(p4) * d4.x * s * 0.36;
          dz += cos(p1) * d1.y * s
              + cos(p2) * d2.y * s * 0.78
              + cos(p3) * d3.y * s * 0.55
              + cos(p4) * d4.y * s * 0.36;

          if (uQuality > 0.5) {
            vec2 d5 = vec2(-0.78, -0.62);
            vec2 d6 = vec2(0.58, 0.81);
            float p5 = dot(pf, d5) * 4.2 - t * 2.45;
            float p6 = dot(pf, d6) * 6.4 + t * 3.1;
            dx += cos(p5) * d5.x * s * 0.24 + cos(p6) * d6.x * s * 0.14;
            dz += cos(p5) * d5.y * s * 0.24 + cos(p6) * d6.y * s * 0.14;
          }

          // Add crisp normal rings from expanding splashes & boat wakes!
          int maxRip = uQuality > 0.5 ? ${MAX_RIPPLES} : 4;
          for (int i = 0; i < ${MAX_RIPPLES}; i++) {
            if (i >= maxRip) break;
            vec4 r = uRipples[i];
            float age = t - r.z;
            if (age > 0.0 && age < 3.2 && r.w > 0.01) {
              vec2 diff = p - r.xy;
              float d = length(diff);
              if (d > 0.05 && d < 18.0) {
                float front = age * 4.4;
                float env = exp(-pow(d - front, 2.0) * 2.8) * (1.0 - age / 3.2) * r.w;
                float slope = cos((d - front) * 9.5) * env * 0.24;
                vec2 dir = diff / d;
                dx -= dir.x * slope;
                dz -= dir.y * slope;
              }
            }
          }

          return normalize(vec3(-dx, 1.0, -dz));
        }

        void main() {
          vec3 n = waterNormal(vWorldPos.xz, uTime, uIsPond);
          vec3 viewDir = normalize(cameraPosition - vWorldPos);
          float ndv = max(dot(viewDir, n), 0.0);
          float fresnel = pow(1.0 - ndv, 3.0);

          // Rich Amazonian emerald/teal river & jade Lagoa water palette
          vec3 deepCol = uIsPond > 0.5 ? vec3(0.05, 0.23, 0.2) : vec3(0.04, 0.18, 0.17);
          vec3 shallowCol = uIsPond > 0.5 ? vec3(0.16, 0.36, 0.26) : vec3(0.18, 0.33, 0.24);
          vec3 crestTint = vec3(0.24, 0.48, 0.41);

          float edgeDist;
          if (uIsPond > 0.5) {
            float rx = (vWorldPos.x - (${POND_CENTER_X.toFixed(1)})) / ${POND_RADIUS_X.toFixed(1)};
            float rz = (vWorldPos.z - (${POND_CENTER_Z.toFixed(1)})) / ${POND_RADIUS_Z.toFixed(1)};
            edgeDist = clamp(1.0 - sqrt(rx * rx + rz * rz), 0.0, 1.0);
          } else {
            float dNear = max(0.0, vWorldPos.z + 1.6);
            float dFar = max(0.0, ${RIVER_FAR_BANK_Z.toFixed(1)} - vWorldPos.z);
            edgeDist = clamp(min(dNear, dFar) / 9.5, 0.0, 1.0);
          }

          // Subtle dancing underwater caustic shimmer in shallow water near shore/dock!
          float caustic = 0.0;
          if (uQuality > 0.5) {
            vec2 cp = vWorldPos.xz * 0.95 + vec2(-uTime * 0.35, uTime * 0.18);
            float c1 = sin(cp.x * 2.1 + sin(cp.y * 1.9 + uTime * 1.2));
            float c2 = cos(cp.y * 2.4 - cos(cp.x * 1.7 - uTime * 1.0));
            caustic = pow(max(0.0, c1 * c2), 2.5) * (1.0 - smoothstep(0.0, 0.72, edgeDist)) * uDayFactor;
          }

          vec3 baseCol = mix(shallowCol, deepCol, smoothstep(0.0, 1.0, edgeDist));
          baseCol += crestTint * smoothstep(0.01, 0.095, vWaveHeight) * 0.32 * uDayFactor;
          baseCol += vec3(0.22, 0.42, 0.34) * caustic * 0.55;

          // Subtle flowing downstream surface current streaks
          float streak = sin(vWorldPos.z * 1.6 + sin(vWorldPos.x * 0.25 - uTime * 1.4)) * 0.5 + 0.5;
          float flowLine = smoothstep(0.84, 1.0, streak) * (1.0 - uIsPond) * 0.06 * edgeDist;
          baseCol += vec3(0.26, 0.42, 0.38) * flowLine * uDayFactor;

          // Crisp sky/sunlight/moonlight Fresnel mirror reflection adapted to Day/Night!
          vec3 reflDir = reflect(-viewDir, n);
          float skyH = clamp(reflDir.y, 0.0, 1.0);
          vec3 daySkyRefl = mix(vec3(0.78, 0.81, 0.68), vec3(0.3, 0.58, 0.72), smoothstep(0.0, 0.68, skyH));
          vec3 nightSkyRefl = mix(vec3(0.06, 0.1, 0.18), vec3(0.09, 0.16, 0.28), smoothstep(0.0, 0.68, skyH));
          vec3 skyRefl = mix(nightSkyRefl, daySkyRefl, uDayFactor);
          vec3 col = mix(baseCol * mix(0.28, 1.0, uDayFactor), skyRefl, clamp(fresnel * 0.84 + 0.07, 0.0, 0.88));

          // Dancing sunlight/moonlight sparkles across moving wave facets
          vec3 lightVec = uDayFactor > 0.25 ? normalize(uSunDir) : normalize(-uSunDir);
          vec3 halfVec = normalize(lightVec + viewDir);
          float specBroad = pow(max(dot(n, halfVec), 0.0), 36.0) * 0.36;
          float specCrisp = pow(max(dot(n, halfVec), 0.0), 210.0) * 1.75;
          vec3 glintCol = mix(vec3(0.62, 0.78, 1.0), vec3(1.0, 0.93, 0.72), uDayFactor);
          col += glintCol * (specBroad + specCrisp) * mix(0.5, 1.0, uDayFactor);

          // Gently lapping animated shoreline foam + bright cast/fish/boat ripple crests
          float shoreWave = sin(vWorldPos.x * 0.75 + vWorldPos.z * 0.5 - uTime * 2.1) * 0.032;
          float shoreLine = smoothstep(0.18 + shoreWave, 0.0, edgeDist) * 0.42;
          float crestFoam = smoothstep(0.055, 0.11, vWaveHeight) * (1.0 - uIsPond) * 0.16;
          float foam = shoreLine + crestFoam + vRipple * 0.78;
          col = mix(col, mix(vec3(0.28, 0.38, 0.46), vec3(0.94, 0.96, 0.93), uDayFactor), clamp(foam, 0.0, 0.86));

          float fogFactor = 1.0 - exp(-pow(uFogDensity * vFogDepth, 2.0));
          col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

          float alpha = mix(0.7, 0.96, clamp(fresnel + 0.2, 0.0, 1.0));
          gl_FragColor = vec4(col, alpha);
        }
      `,
    });

  // Smoother river plane for fluid multi-directional wave physics
  const riverGeo = new THREE.PlaneGeometry(190, 62, 72, 44);
  riverGeo.rotateX(-Math.PI / 2);
  riverGeo.translate(0, WATER_Y, 26);
  const riverMesh = new THREE.Mesh(riverGeo, makeWaterMat(false));
  scene.add(riverMesh);

  // Cozy nearby Lagoa water plane
  const pondGeo = new THREE.PlaneGeometry(POND_RADIUS_X * 2.3, POND_RADIUS_Z * 2.3, 32, 24);
  pondGeo.rotateX(-Math.PI / 2);
  pondGeo.translate(POND_CENTER_X, WATER_Y, POND_CENTER_Z);
  const pondMesh = new THREE.Mesh(pondGeo, makeWaterMat(true));
  scene.add(pondMesh);

  // Materials
  const dockPlankMat = new THREE.MeshStandardMaterial({
    map: getWoodPlankTexture('dock', maxAniso),
    roughness: 0.84,
    metalness: 0.02,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: getWoodPlankTexture('dark', maxAniso),
    roughness: 0.88,
    metalness: 0.02,
  });
  const cabinWallMat = new THREE.MeshStandardMaterial({
    map: getWoodPlankTexture('cabin', maxAniso),
    roughness: 0.84,
    metalness: 0.02,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: getThatchRoofTexture(maxAniso),
    roughness: 0.95,
  });
  const barkMat = new THREE.MeshStandardMaterial({
    map: getBarkTexture(maxAniso),
    roughness: 0.92,
  });

  // --- MAIN WOODEN DOCK (zero shadow triangles, zero piling poke-through!) ---
  const dockGroup = new THREE.Group();
  scene.add(dockGroup);

  const mainDeck = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.3, 19.6), dockPlankMat);
  mainDeck.position.set(0, DOCK_DECK_Y - 0.15, 2.8);
  mainDeck.receiveShadow = false;
  mainDeck.castShadow = false;
  dockGroup.add(mainDeck);

  // Pilings sit strictly BELOW deck bottom (top = DOCK_DECK_Y - 0.30)
  const pilingGeo = new THREE.BoxGeometry(0.46, 4.4, 0.46);
  for (let pz = -4.5; pz <= 11.5; pz += 3.2) {
    [-3.32, 3.32].forEach((px) => {
      const piling = new THREE.Mesh(pilingGeo, darkWoodMat);
      piling.position.set(px, DOCK_DECK_Y - 2.51, pz);
      piling.castShadow = true;
      dockGroup.add(piling);
    });
  }

  // Boat slip extension cleanly flush on the right edge (x = 3.6 .. 9.2)
  const slipDeck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.28, 5.2), dockPlankMat);
  slipDeck.position.set(6.4, DOCK_DECK_Y - 0.14, 6.2);
  slipDeck.receiveShadow = false;
  slipDeck.castShadow = false;
  dockGroup.add(slipDeck);

  [4.0, 8.4].forEach((pz) => {
    [5.8, 8.7].forEach((px) => {
      const piling = new THREE.Mesh(pilingGeo, darkWoodMat);
      piling.position.set(px, DOCK_DECK_Y - 2.51, pz);
      dockGroup.add(piling);
    });
  });

  // Symmetric mooring bollards cleanly aligned on outer edges — NEVER blocking the boat slip entrance or overlapping lantern posts!
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0xb89c6a, roughness: 0.92 });
  const bollardSpots: Array<[number, number]> = [
    [-3.26, 0.2],
    [-3.26, 4.0],
    [-3.26, 7.8],
    [-3.26, 10.55],
    [3.26, 0.2],
    [3.26, 10.55],
    // Boat slip outer mooring bollards (symmetric pair!)
    [8.84, 5.05],
    [8.84, 7.65],
  ];
  bollardSpots.forEach(([px, pz]) => {
    const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.72, 8), darkWoodMat);
    bollard.position.set(px, DOCK_DECK_Y + 0.36, pz);
    bollard.castShadow = true;
    dockGroup.add(bollard);
    const ropeWrap = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 5, 10), ropeMat);
    ropeWrap.rotation.x = Math.PI / 2;
    ropeWrap.position.set(px, DOCK_DECK_Y + 0.56, pz);
    dockGroup.add(ropeWrap);
  });

  // Cleanly aligned corner lantern posts framing the pier, boat slip & Lagoa deck!
  const lanternLights: THREE.PointLight[] = [];
  const lanternMaxIntensities: number[] = [];
  const lanternGlassMats: THREE.MeshStandardMaterial[] = [];
  const lanternHalos: THREE.Sprite[] = [];
  const pushLanternLight = (pt: THREE.PointLight, maxIntensity: number) => {
    lanternLights.push(pt);
    lanternMaxIntensities.push(maxIntensity);
  };
  const addPostWithMax = (pos: THREE.Vector3, dir: number, hasPt: boolean, maxI = 8.6) => {
    const startLen = lanternLights.length;
    const post = buildLanternPost(pos, dir, hasPt, lanternLights, lanternGlassMats, lanternHalos);
    if (lanternLights.length > startLen) lanternMaxIntensities.push(maxI);
    return post;
  };
  dockGroup.add(addPostWithMax(new THREE.Vector3(-3.26, DOCK_DECK_Y, 12.18), 1, true, 8.8));
  dockGroup.add(addPostWithMax(new THREE.Vector3(3.26, DOCK_DECK_Y, 12.18), -1, true, 8.8));
  dockGroup.add(addPostWithMax(new THREE.Vector3(8.84, DOCK_DECK_Y, 3.92), -1, true, 8.2));
  dockGroup.add(addPostWithMax(new THREE.Vector3(-3.26, DOCK_DECK_Y, -1.8), 1, false));

  // Wooden fishing deck right on the south shore of the large Lagoa Calma!
  const pondDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, 4.4), dockPlankMat);
  pondDeck.position.set(POND_DECK_POS.x, POND_DECK_POS.y - 0.14, POND_DECK_POS.z);
  pondDeck.receiveShadow = false;
  pondDeck.castShadow = false;
  scene.add(pondDeck);
  [
    [-2.8, -1.8],
    [2.8, -1.8],
    [-2.8, 1.8],
    [2.8, 1.8],
  ].forEach(([dx, dz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 1.5, 0.24), darkWoodMat);
    leg.position.set(POND_DECK_POS.x + dx, POND_DECK_POS.y - 0.88, POND_DECK_POS.z + dz);
    scene.add(leg);
  });

  // Cozy wooden fishing bench ("Banco") right beside the Lagoa facing the water!
  const benchGroup = new THREE.Group();
  benchGroup.position.set(POND_BENCH_POS.x, POND_BENCH_POS.y, POND_BENCH_POS.z);
  benchGroup.rotation.y = POND_BENCH_FACING_YAW;
  scene.add(benchGroup);

  const seatPlank = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.1, 0.56), dockPlankMat);
  seatPlank.position.y = 0.48;
  seatPlank.castShadow = true;
  benchGroup.add(seatPlank);

  const backRest = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.42, 0.08), dockPlankMat);
  backRest.position.set(0, 0.88, -0.24);
  backRest.rotation.x = -0.14;
  backRest.castShadow = true;
  benchGroup.add(backRest);

  [-0.72, 0.72].forEach((bx) => {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.52, 0.1), darkWoodMat);
    legF.position.set(bx, 0.24, 0.2);
    benchGroup.add(legF);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.96, 0.1), darkWoodMat);
    legB.position.set(bx, 0.46, -0.2);
    benchGroup.add(legB);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.46), darkWoodMat);
    arm.position.set(bx, 0.72, 0.0);
    benchGroup.add(arm);
  });

  // Gentle lantern by the Lagoa deck corner (lights up warmly at night!) & sign pointing clearly from clearing
  scene.add(
    addPostWithMax(
      new THREE.Vector3(POND_DECK_POS.x - 2.95, POND_DECK_POS.y, POND_DECK_POS.z - 1.85),
      1,
      true,
      8.0
    )
  );

  const pondSignTex = makePaintedSignTexture('LAGOA CALMA', 'Águas mansas · Banco de pesca');
  const pondSign = new THREE.Mesh(
    new THREE.BoxGeometry(2.85, 0.86, 0.12),
    [darkWoodMat, darkWoodMat, darkWoodMat, darkWoodMat, new THREE.MeshStandardMaterial({ map: pondSignTex }), darkWoodMat]
  );
  pondSign.position.set(-7.6, 2.74, -22.95);
  pondSign.rotation.y = 0.25;
  scene.add(pondSign);
  // Post placed strictly behind & ending cleanly beneath the bottom edge of the board (ZERO overlap with text!)
  const pondPost = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.48, 0.16), darkWoodMat);
  pondPost.position.set(-7.62, 1.62, -23.14);
  pondPost.rotation.y = 0.25;
  scene.add(pondPost);

  // Barrels & Crate with real collision boxes!
  const barrelMat = new THREE.MeshStandardMaterial({ color: 0x6b472a, roughness: 0.85 });
  const hoopMat = new THREE.MeshStandardMaterial({ color: 0x2d2e30, roughness: 0.45, metalness: 0.7 });
  [
    [-2.5, 2.2],
    [-2.4, 3.1],
    [2.55, -1.5],
  ].forEach(([bx, bz]) => {
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, DOCK_DECK_Y, bz);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.88, 10), barrelMat);
    barrel.position.y = 0.44;
    barrel.castShadow = true;
    bGroup.add(barrel);
    [0.2, 0.68].forEach((hy) => {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.335, 0.018, 5, 12), hoopMat);
      hoop.rotation.x = Math.PI / 2;
      hoop.position.y = hy;
      bGroup.add(hoop);
    });
    dockGroup.add(bGroup);
    boxColliders.push({ minX: bx - 0.55, maxX: bx + 0.55, minZ: bz - 0.55, maxZ: bz + 0.55 });
  });

  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.72, 0.75), cabinWallMat);
  crate.position.set(-2.45, DOCK_DECK_Y + 0.36, 4.1);
  crate.rotation.y = 0.22;
  crate.castShadow = true;
  dockGroup.add(crate);
  boxColliders.push({ minX: -3.1, maxX: -1.8, minZ: 3.5, maxZ: 4.7 });

  // --- CABANA DO RIBEIRINHO ---
  const cabin = new THREE.Group();
  cabin.position.copy(CABIN_POSITION);
  scene.add(cabin);

  [
    [-3.4, -2.8],
    [3.4, -2.8],
    [-3.4, 2.8],
    [3.4, 2.8],
    [0, 2.8],
  ].forEach(([sx, sz]) => {
    const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.8, 0.34), darkWoodMat);
    stilt.position.set(sx, 0.25, sz);
    cabin.add(stilt);
  });

  const porch = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.28, 7.2), dockPlankMat);
  porch.position.set(0, 1.15, 0.6);
  porch.receiveShadow = false;
  porch.castShadow = false;
  cabin.add(porch);

  const walls = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.3, 5.2), cabinWallMat);
  walls.position.set(0, 2.9, -0.3);
  walls.castShadow = true;
  walls.receiveShadow = false;
  cabin.add(walls);

  const warmGlass = new THREE.MeshStandardMaterial({
    color: 0xe6ad58,
    emissive: 0xc46b1a,
    emissiveIntensity: 0.35,
    roughness: 0.42,
  });
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.3, 0.16), darkWoodMat);
  door.position.set(0, 2.4, 2.32);
  cabin.add(door);
  [-2.0, 2.0].forEach((wx) => {
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.92, 0.1), warmGlass);
    win.position.set(wx, 2.95, 2.32);
    cabin.add(win);
    // Rustic wooden window frame & cross-mullions so windows look warm & handcrafted (not bright flat squares!)
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.18), darkWoodMat);
    frameTop.position.set(wx, 3.43, 2.34);
    cabin.add(frameTop);
    const frameBot = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.11, 0.22), darkWoodMat);
    frameBot.position.set(wx, 2.47, 2.35);
    cabin.add(frameBot);
    [-0.56, 0.56].forEach((fx) => {
      const sideF = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 0.18), darkWoodMat);
      sideF.position.set(wx + fx, 2.95, 2.34);
      cabin.add(sideF);
    });
    const mullionV = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.92, 0.16), darkWoodMat);
    mullionV.position.set(wx, 2.95, 2.34);
    cabin.add(mullionV);
    const mullionH = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.06, 0.16), darkWoodMat);
    mullionH.position.set(wx, 2.95, 2.34);
    cabin.add(mullionH);
  });

  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 2.9, 4), thatchMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.22, 1, 0.98);
  roof.position.set(0, 5.8, -0.1);
  roof.castShadow = true;
  cabin.add(roof);

  [-3.8, -1.5, 1.5, 3.8].forEach((px) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.0, 0.2), darkWoodMat);
    col.position.set(px, 2.75, 3.9);
    cabin.add(col);
  });

  // --- SEU JÃO (Quest Master NPC) on Cabin Porch ---
  const seuJao = buildSeuJaoNpc();
  seuJao.root.position.set(0.0, 1.29, 2.95);
  cabin.add(seuJao.root);

  // Small quest table beside Seu Jão
  const questTable = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.78, 0.65), cabinWallMat);
  questTable.position.set(-1.35, 1.68, 3.1);
  cabin.add(questTable);
  const questPaper = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.04, 0.38),
    new THREE.MeshStandardMaterial({ color: 0xf2e4c2, roughness: 0.9 })
  );
  questPaper.position.set(-1.35, 2.09, 3.1);
  questPaper.rotation.y = 0.18;
  cabin.add(questPaper);

  // Cabin Sign: "CABANA DO SEU JÃO" — placed cleanly BELOW roof eave & IN FRONT of porch columns!
  const jaoSignTex = makePaintedSignTexture('CABANA DO SEU JÃO', '50 Missões · Varas e Iscas Exclusivas');
  const jaoSignFace = new THREE.MeshStandardMaterial({ map: jaoSignTex, roughness: 0.72 });
  const jaoSignSide = new THREE.MeshStandardMaterial({ color: 0x3b2514, roughness: 0.88 });
  const jaoSign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.96, 0.14), [
    jaoSignSide,
    jaoSignSide,
    jaoSignSide,
    jaoSignSide,
    jaoSignFace,
    jaoSignFace,
  ]);
  jaoSign.position.set(0, 3.68, 4.22);
  cabin.add(jaoSign);

  // Physical hanging iron lantern suspended from far-right porch beam (gentle glow — zero wall blowout!)
  const cIronMat = new THREE.MeshStandardMaterial({ color: 0x222325, roughness: 0.42, metalness: 0.78 });
  const cLanternGlassMat = new THREE.MeshStandardMaterial({
    color: 0xffd584,
    emissive: 0xff9b28,
    emissiveIntensity: 0.6,
    roughness: 0.25,
  });
  lanternGlassMats.push(cLanternGlassMat);
  const cLanternX = 3.22;
  const cLanternY = 2.86;
  const cLanternZ = 3.62;
  const cChain = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.3, 5), cIronMat);
  cChain.position.set(cLanternX, cLanternY + 0.74, cLanternZ);
  cabin.add(cChain);
  const cCap = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.12, 6), cIronMat);
  cCap.position.set(cLanternX, cLanternY + 0.12, cLanternZ);
  cabin.add(cCap);
  const cGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.082, 0.22, 6), cLanternGlassMat);
  cGlass.position.set(cLanternX, cLanternY - 0.04, cLanternZ);
  cabin.add(cGlass);
  const cBase = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 0.05, 6), cIronMat);
  cBase.position.set(cLanternX, cLanternY - 0.17, cLanternZ);
  cabin.add(cBase);

  const cabinLight = new THREE.PointLight(0xffb454, 0, 14, 1.75);
  cabinLight.position.set(cLanternX, cLanternY - 0.12, cLanternZ + 0.22);
  cabin.add(cabinLight);
  pushLanternLight(cabinLight, 3.8);
  const cabinHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getLanternHaloTexture(),
      color: 0xffc970,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  cabinHalo.position.set(cLanternX, cLanternY - 0.04, cLanternZ);
  cabinHalo.scale.set(1.45, 1.45, 1);
  cabin.add(cabinHalo);
  lanternHalos.push(cabinHalo);

  boxColliders.push({
    minX: CABIN_POSITION.x - 4.5,
    maxX: CABIN_POSITION.x + 4.5,
    minZ: CABIN_POSITION.z - 3.6,
    maxZ: CABIN_POSITION.z + 4.4,
  });

  // --- LOJINHA DO SEU ZÉ (aligned cleanly with zero walkway z-fighting!) ---
  const shop = new THREE.Group();
  shop.position.set(SHOP_POSITION.x, 1.0, SHOP_POSITION.z);
  scene.add(shop);

  // Raised floor sits cleanly ABOVE terrain (top = 1.24, zero dirt poke-through!)
  const shopFloor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.3, 4.8), dockPlankMat);
  shopFloor.position.y = 0.09;
  shopFloor.receiveShadow = false;
  shopFloor.castShadow = false;
  shop.add(shopFloor);

  // Short sturdy stilts under shop floor
  [
    [-2.7, -2.0],
    [2.7, -2.0],
    [-2.7, 2.0],
    [2.7, 2.0],
  ].forEach(([px, pz]) => {
    const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.0, 0.28), darkWoodMat);
    stilt.position.set(px, -0.35, pz);
    shop.add(stilt);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.15, 0.22), darkWoodMat);
    post.position.set(px, 1.72, pz);
    post.castShadow = true;
    shop.add(post);
  });

  const counter = new THREE.Mesh(new THREE.BoxGeometry(5.1, 1.08, 0.85), cabinWallMat);
  counter.position.set(0, 0.78, 1.35);
  counter.castShadow = true;
  shop.add(counter);

  const counterTop = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.14, 1.1), dockPlankMat);
  counterTop.position.set(0, 1.37, 1.35);
  shop.add(counterTop);

  const backWall = new THREE.Mesh(new THREE.BoxGeometry(5.3, 2.9, 0.24), cabinWallMat);
  backWall.position.set(0, 1.66, -1.9);
  backWall.castShadow = true;
  shop.add(backWall);

  const signTex = makePaintedSignTexture('LOJINHA DO SEU ZÉ', 'Varas · Iscas · Barcos · Venda');
  const signFaceMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.7 });
  const signSideMat = new THREE.MeshStandardMaterial({ color: 0x3b2514, roughness: 0.88 });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.12, 0.14), [
    signSideMat,
    signSideMat,
    signSideMat,
    signSideMat,
    signFaceMat,
    signFaceMat,
  ]);
  signBoard.position.set(0, 3.0, 2.5);
  shop.add(signBoard);

  const awning = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.28, 5.2), thatchMat);
  awning.position.set(0, 3.9, 0.1);
  awning.rotation.x = 0.2;
  awning.castShadow = true;
  shop.add(awning);

  // Display jars on counter
  const jarColors = [0xd64732, 0xd99e32, 0x59a690, 0xe3bf4d, 0x4bb3b8];
  jarColors.forEach((col, i) => {
    const jar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.1, 0.1, 0.26, 10),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.28 })
    );
    jar.position.set(-1.5 + i * 0.4, 1.57, 1.38);
    shop.add(jar);
  });

  // Organized wooden crates & fishing rod racks behind Seu Zé ("caixas de varas à venda")
  const corkMat = new THREE.MeshStandardMaterial({ color: 0xb88b58, roughness: 0.9 });
  const rackRail = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.14, 0.24), darkWoodMat);
  rackRail.position.set(-0.55, 1.95, -1.68);
  shop.add(rackRail);

  const rodBoxPalette = [0xc9b07a, 0x3b6073, 0x2e6850, 0x8d4a2f, 0x3c434d, 0x996d2c];
  [-1.95, -0.75, 0.45].forEach((bx, bi) => {
    const rodCrate = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.48), cabinWallMat);
    rodCrate.position.set(bx, 0.56, -1.45);
    rodCrate.castShadow = true;
    shop.add(rodCrate);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.08, 0.54), darkWoodMat);
    rim.position.set(bx, 0.89, -1.45);
    shop.add(rim);

    // Three upright display rods inside each wooden box
    for (let r = 0; r < 3; r++) {
      const rx = bx - 0.24 + r * 0.24;
      const blankColor = rodBoxPalette[(bi * 3 + r) % rodBoxPalette.length];
      const rodMat = new THREE.MeshStandardMaterial({ color: blankColor, roughness: 0.35, metalness: 0.3 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 2.25, 6), rodMat);
      shaft.position.set(rx, 1.72, -1.52);
      shaft.rotation.z = (r - 1) * 0.05;
      shaft.rotation.x = -0.14;
      shop.add(shaft);

      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.34, 6), corkMat);
      grip.position.set(rx, 0.96, -1.42);
      grip.rotation.z = (r - 1) * 0.05;
      grip.rotation.x = -0.14;
      shop.add(grip);
    }
  });

  // Friendly NPC "Seu Zé"
  const seuZe = buildSeuZeNpc();
  seuZe.root.position.set(0.95, 0.24, 0.42);
  shop.add(seuZe.root);

  const shopLight = new THREE.PointLight(0xffbe64, 0, 18, 1.55);
  shopLight.position.set(0, 2.45, 1.95);
  shop.add(shopLight);
  pushLanternLight(shopLight, 7.2);
  const shopHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getLanternHaloTexture(),
      color: 0xffd584,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  shopHalo.position.set(0, 2.45, 1.85);
  shopHalo.scale.set(3.2, 3.2, 1);
  shop.add(shopHalo);
  lanternHalos.push(shopHalo);

  // Cozy front timber porch step cleanly anchored in the ground (shop is inland, NOT near the river!)
  const shopStep = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.2, 1.8), dockPlankMat);
  shopStep.position.set(0, -0.02, 2.9);
  shopStep.receiveShadow = false;
  shopStep.castShadow = false;
  shop.add(shopStep);

  boxColliders.push({
    minX: SHOP_POSITION.x - 3.25,
    maxX: SHOP_POSITION.x + 3.25,
    minZ: SHOP_POSITION.z - 2.55,
    maxZ: SHOP_POSITION.z + 1.9,
  });

  // --- GROUNDED PALM TREES (ALWAYS anchored into solid land, never in water!) ---
  const windUniforms = { uTime: { value: 0 } };
  const swayObjects: SwayObject[] = [];
  const frondMat = new THREE.MeshStandardMaterial({
    color: 0x3b702e,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const palmSpots: Array<[number, number, number, number, number]> = [
    [18.8, -8.5, -0.7, 0.9, 8.0],
    [22.5, -14.5, -0.8, 0.85, 8.5],
    [25.5, -5.2, -0.6, 0.7, 7.8],
    [-21.2, -5.8, 0.65, 0.7, 8.2],
    [-26.5, -13.8, 0.55, 0.6, 8.6],
    [-31.2, -22.5, 0.7, 0.5, 8.1],
    [-33.5, -34.0, 0.65, 0.5, 8.4],
    [1.8, -42.0, -0.5, 0.6, 8.2],
    [-21.0, -54.5, 0.4, 0.75, 8.8],
  ];
  palmSpots.forEach(([px, pz, lx, lz, h]) => {
    if (getTerrainHeightAt(px, pz) > 0.4 && !isPointInPond(px, pz, 2.2)) {
      scene.add(buildPalmTree(px, pz, lx, lz, h, barkMat, frondMat, swayObjects, treeColliders));
    }
  });

  // --- DENSE ORGANIC RAINFOREST TREES (strict trunk colliders only — player walks freely between them!) ---
  const treePositions: Array<{ x: number; y: number; z: number; s: number; rot: number }> = [];
  const rand = (seed: number) => {
    const v = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  let sIdx = 1;
  const isNearWalkingTrail = (x: number, z: number) => {
    const shopPath =
      Math.abs((z + 5.5) + (x - 0.5) * 0.55) < 3.0 && x > -2.5 && x < 14.5 && z > -15.5 && z < -2.0;
    const lagoaPath =
      Math.abs((x + 0.5) - (z + 4.0) * 0.52) < 3.0 && z < -2.5 && z > -26.5 && x < 3.5 && x > -16.5;
    const cabinFront = x > -13.8 && x < -2.5 && z > -7.2 && z < 0.2;
    return shopPath || lagoaPath || cabinFront;
  };
  const isInsideBuildingFootprint = (x: number, z: number, pad = 0) => {
    const inCabin =
      x > CABIN_POSITION.x - (5.2 + pad) &&
      x < CABIN_POSITION.x + (5.2 + pad) &&
      z > CABIN_POSITION.z - (4.4 + pad) &&
      z < CABIN_POSITION.z + (5.2 + pad);
    const inShop =
      x > SHOP_POSITION.x - (4.4 + pad) &&
      x < SHOP_POSITION.x + (4.4 + pad) &&
      z > SHOP_POSITION.z - (3.6 + pad) &&
      z < SHOP_POSITION.z + (4.6 + pad);
    const inDock = x > -4.6 - pad && x < 4.6 + pad && z > -7.5 && z < 13.0;
    const inPondDeck =
      x > POND_DECK_POS.x - (4.4 + pad) &&
      x < POND_DECK_POS.x + (4.4 + pad) &&
      z > POND_DECK_POS.z - (3.4 + pad) &&
      z < POND_DECK_POS.z + (3.6 + pad);
    return inCabin || inShop || inDock || inPondDeck;
  };

  // Curated dense trees right inside the previously empty west/cabin-side clearing (from screenshot!)
  const curatedTrees: Array<[number, number, number]> = [
    [-19.5, -6.2, 0.96],
    [-24.2, -9.8, 1.12],
    [-17.8, -14.2, 0.94],
    [-22.6, -18.5, 1.18],
    [-29.0, -14.5, 1.24],
    [-34.5, -18.0, 1.15],
    [-36.5, -9.2, 1.05],
    [-28.5, -5.8, 0.98],
    [-4.5, -19.2, 0.92],
    [-1.2, -26.8, 1.08],
    [4.6, -24.5, 1.02],
    [7.5, -19.5, 0.94],
    [19.2, -18.5, 1.16],
    [22.8, -9.5, 1.05],
    [25.5, -16.8, 1.2],
  ];
  curatedTrees.forEach(([x, z, s], idx) => {
    const y = getTerrainHeightAt(x, z);
    if (y > 0.45 && !isPointInPond(x, z, 3.4) && !isInsideBuildingFootprint(x, z, 1.1)) {
      treePositions.push({ x, y, z, s, rot: idx * 1.17 });
      treeColliders.push({ x, z, r: 0.62 * s });
    }
  });

  // Procedural lush forest across near bank, west flank, east flank & behind the Lagoa Calma
  for (let i = 0; i < 165; i++) {
    const x = (rand(sIdx++) - 0.5) * 148;
    const z = -5.0 - rand(sIdx++) * 68;
    if (isInsideBuildingFootprint(x, z, 1.8) || isNearWalkingTrail(x, z)) continue;
    if (isPointInPond(x, z, 3.5)) continue;
    // Keep wide scenic sightline open directly behind dock center down to water
    if (x > -4.8 && x < 5.5 && z > -11.5 && z < 2.0) continue;
    const y = getTerrainHeightAt(x, z);
    if (y < 0.45) continue;
    let tooClose = false;
    for (let j = 0; j < treePositions.length; j++) {
      const dx = treePositions[j].x - x;
      const dz = treePositions[j].z - z;
      if (dx * dx + dz * dz < 14.5) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;
    const s = 0.8 + rand(sIdx++) * 0.82;
    treePositions.push({ x, y, z, s, rot: rand(sIdx++) * Math.PI * 2 });
    treeColliders.push({ x, z, r: 0.62 * s });
  }
  // Far bank framing the compact pesque-pague river
  for (let i = 0; i < 88; i++) {
    const x = (rand(sIdx++) - 0.5) * 165;
    const z = RIVER_FAR_BANK_Z + 5.5 + rand(sIdx++) * 36;
    const y = getTerrainHeightAt(x, z);
    if (y < 0.35) continue;
    treePositions.push({ x, y, z, s: 0.9 + rand(sIdx++) * 0.95, rot: rand(sIdx++) * Math.PI * 2 });
  }

  const trunkGeo = new THREE.CylinderGeometry(0.32, 0.76, 8.6, 7);
  trunkGeo.translate(0, 4.3, 0);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, barkMat, treePositions.length);
  trunkInst.castShadow = !isSoftwareGl;
  trunkInst.receiveShadow = false;

  const canopyGeo = createOrganicCanopyGeometry();
  const canopyMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.9,
  });
  const canopyInst = new THREE.InstancedMesh(canopyGeo, canopyMat, treePositions.length * 2);
  canopyInst.castShadow = false;
  canopyInst.receiveShadow = false;

  const dummy = new THREE.Object3D();
  const canopyPalette = [
    new THREE.Color(0x285626),
    new THREE.Color(0x34692b),
    new THREE.Color(0x417531),
    new THREE.Color(0x214a21),
    new THREE.Color(0x4f7d36),
  ];

  treePositions.forEach((tp, idx) => {
    // Sink every trunk -1.05m into soil so ZERO floating trees even on slopes!
    dummy.position.set(tp.x, tp.y - 1.05, tp.z);
    dummy.rotation.set(0, tp.rot, 0);
    dummy.scale.set(tp.s, tp.s, tp.s);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);

    dummy.position.set(tp.x, tp.y + 6.9 * tp.s, tp.z);
    dummy.rotation.set(0.06, tp.rot, 0.04);
    dummy.scale.set(tp.s * 1.12, tp.s * 0.92, tp.s * 1.08);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(idx * 2, dummy.matrix);
    canopyInst.setColorAt(idx * 2, canopyPalette[idx % canopyPalette.length]);

    dummy.position.set(tp.x + Math.sin(tp.rot) * 1.7 * tp.s, tp.y + 8.3 * tp.s, tp.z + Math.cos(tp.rot) * 1.5 * tp.s);
    dummy.rotation.set(-0.08, tp.rot + 1.2, 0.05);
    dummy.scale.setScalar(tp.s * 0.82);
    dummy.updateMatrix();
    canopyInst.setMatrixAt(idx * 2 + 1, dummy.matrix);
    canopyInst.setColorAt(idx * 2 + 1, canopyPalette[(idx + 2) % canopyPalette.length]);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  canopyInst.instanceMatrix.needsUpdate = true;
  if (canopyInst.instanceColor) canopyInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  canopyInst.computeBoundingSphere();
  scene.add(trunkInst);
  scene.add(canopyInst);

  // --- LUSH TROPICAL BUSHES & FERNS ("Matos" — 1 InstancedMesh draw call, zero player collision!) ---
  const bushMaxCount = 240;
  const bushGeo = new THREE.DodecahedronGeometry(0.95, 0);
  bushGeo.scale(1.18, 0.72, 1.12);
  const bushMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.92,
  });
  const bushMesh = new THREE.InstancedMesh(bushGeo, bushMat, bushMaxCount);
  const bushPalette = [
    new THREE.Color(0x2a5c24),
    new THREE.Color(0x3a6e2a),
    new THREE.Color(0x1f4a1d),
    new THREE.Color(0x4c7c2f),
  ];
  let placedBushes = 0;
  // First cluster bushes organically around tree trunks & west clearing
  for (let i = 0; i < treePositions.length && placedBushes < bushMaxCount; i++) {
    const tp = treePositions[i];
    if (tp.z > RIVER_FAR_BANK_Z - 4) continue;
    for (let k = 0; k < 2 && placedBushes < bushMaxCount; k++) {
      const ang = rand(sIdx++) * Math.PI * 2;
      const dist = 1.4 + rand(sIdx++) * 2.2;
      const bx = tp.x + Math.cos(ang) * dist;
      const bz = tp.z + Math.sin(ang) * dist;
      if (isInsideBuildingFootprint(bx, bz, 0.6) || isPointInPond(bx, bz, 1.1)) continue;
      const by = getTerrainHeightAt(bx, bz);
      if (by < 0.35) continue;
      const sc = 0.55 + rand(sIdx++) * 0.72;
      dummy.position.set(bx, by + 0.16 * sc, bz);
      dummy.rotation.set((rand(sIdx++) - 0.5) * 0.25, rand(sIdx++) * Math.PI * 2, (rand(sIdx++) - 0.5) * 0.25);
      dummy.scale.set(sc * 1.15, sc * (0.72 + rand(sIdx++) * 0.48), sc * 1.1);
      dummy.updateMatrix();
      bushMesh.setMatrixAt(placedBushes, dummy.matrix);
      bushMesh.setColorAt(placedBushes, bushPalette[placedBushes % bushPalette.length]);
      placedBushes++;
    }
  }
  // Fill remaining undergrowth across the riverbanks, pond rim & forest floor
  for (let i = 0; i < 400 && placedBushes < bushMaxCount; i++) {
    const bx = (rand(sIdx++) - 0.5) * 110;
    const bz = -3.2 - rand(sIdx++) * 58;
    if (isInsideBuildingFootprint(bx, bz, 0.8) || isNearWalkingTrail(bx, bz) || isPointInPond(bx, bz, 1.2)) continue;
    const by = getTerrainHeightAt(bx, bz);
    if (by < 0.32 || by > 5.8) continue;
    const sc = 0.52 + rand(sIdx++) * 0.82;
    dummy.position.set(bx, by + 0.14 * sc, bz);
    dummy.rotation.set(0, rand(sIdx++) * Math.PI * 2, 0);
    dummy.scale.set(sc * 1.2, sc * (0.68 + rand(sIdx++) * 0.5), sc * 1.12);
    dummy.updateMatrix();
    bushMesh.setMatrixAt(placedBushes, dummy.matrix);
    bushMesh.setColorAt(placedBushes, bushPalette[placedBushes % bushPalette.length]);
    placedBushes++;
  }
  bushMesh.count = placedBushes;
  bushMesh.instanceMatrix.needsUpdate = true;
  if (bushMesh.instanceColor) bushMesh.instanceColor.needsUpdate = true;
  bushMesh.computeBoundingSphere();
  scene.add(bushMesh);

  // --- GROUNDED CURVED GRASS TUFTS (dense forest floor, still 1 draw call!) ---
  const grassMaxCount = 960;
  const tuftGeo = createGrassTuftGeometry();
  const grassMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    side: THREE.DoubleSide,
  });
  const grassMesh = new THREE.InstancedMesh(tuftGeo, grassMat, grassMaxCount);
  const grassColors = [
    new THREE.Color(0x416e2b),
    new THREE.Color(0x365c23),
    new THREE.Color(0x5b8233),
    new THREE.Color(0x4b772e),
  ];
  let placedGrass = 0;
  for (let i = 0; i < grassMaxCount * 5 && placedGrass < grassMaxCount; i++) {
    const gx = (rand(sIdx++) - 0.5) * 116;
    const isFar = i % 8 === 0;
    const gz = isFar ? RIVER_FAR_BANK_Z - 1.5 + rand(sIdx++) * 12 : -2.2 - rand(sIdx++) * 58;
    if (isInsideBuildingFootprint(gx, gz, 0.15)) continue;
    if (isPointInPond(gx, gz, 1.0)) continue;
    const gy = getTerrainHeightAt(gx, gz);
    if (gy < 0.25 || gy > 6.2) continue;
    dummy.position.set(gx, gy - 0.05, gz);
    dummy.rotation.set(0, rand(sIdx++) * Math.PI * 2, 0);
    const sc = 0.82 + rand(sIdx++) * 0.92;
    dummy.scale.set(sc, sc * (0.85 + rand(sIdx++) * 0.52), sc);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placedGrass, dummy.matrix);
    grassMesh.setColorAt(placedGrass, grassColors[placedGrass % grassColors.length]);
    placedGrass++;
  }
  grassMesh.count = placedGrass;
  grassMesh.instanceMatrix.needsUpdate = true;
  if (grassMesh.instanceColor) grassMesh.instanceColor.needsUpdate = true;
  grassMesh.computeBoundingSphere();
  scene.add(grassMesh);

  // --- VITÓRIA-RÉGIA GIANT LILY PADS (river + Lagoa!) ---
  const lilyPads: LilyPadBob[] = [];
  const padMat = new THREE.MeshStandardMaterial({ color: 0x38692c, roughness: 0.65 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x52803e, roughness: 0.72 });
  const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf4c4d0, roughness: 0.45 });
  const padCoords: Array<[number, number, number, boolean]> = [
    [-7.5, 4.5, 1.0, true],
    [-10.2, 6.4, 0.85, false],
    [-13.0, 3.8, 1.1, true],
    [13.8, 2.8, 0.96, true],
    [16.2, 4.8, 0.9, false],
    [19.2, 3.6, 1.1, false],
    // Inside the larger Lagoa Calma!
    [POND_CENTER_X - 7.4, POND_CENTER_Z - 3.6, 1.05, true],
    [POND_CENTER_X - 4.2, POND_CENTER_Z + 5.2, 0.9, false],
    [POND_CENTER_X + 6.5, POND_CENTER_Z - 4.8, 1.1, true],
    [POND_CENTER_X + 8.6, POND_CENTER_Z + 3.8, 0.92, false],
    [POND_CENTER_X - 1.2, POND_CENTER_Z - 6.8, 0.88, true],
  ];
  padCoords.forEach(([px, pz, ps, hasFlower], idx) => {
    const pad = new THREE.Group();
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.92 * ps, 0.92 * ps, 0.06, 14), padMat);
    pad.add(disc);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.92 * ps, 0.06 * ps, 5, 14), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    pad.add(rim);
    if (hasFlower) {
      const petal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2 * ps, 0), flowerMat);
      petal.scale.set(1.1, 0.7, 1.1);
      petal.position.set(0.2 * ps, 0.16, 0.1 * ps);
      pad.add(petal);
    }
    pad.position.set(px, WATER_Y + 0.03, pz);
    scene.add(pad);
    lilyPads.push({ obj: pad, x: px, z: pz, phase: idx * 1.1 });
  });

  // Boulders & submerged log
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c5b53, roughness: 0.92 });
  [
    [-13.5, 0.15, 11.2, 1.6],
    [17.5, 0.2, 13.8, 2.0],
    [-25.0, 0.2, 22.0, 2.2],
    [24.5, 0.15, 24.0, 1.9],
    [-7.5, -0.05, 31.0, 1.5],
  ].forEach(([rx, ry, rz, rs]) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(rs, 1), rockMat);
    rock.scale.set(1.3, 0.65, 1.0);
    rock.position.set(rx, ry, rz);
    rock.rotation.set(0.2, rx, 0.1);
    scene.add(rock);
  });

  const log = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.42, 6.8, 7), barkMat);
  log.rotation.set(0.08, 0.55, Math.PI / 2 - 0.12);
  log.position.set(-15.5, 0.15, 9.8);
  scene.add(log);

  // Forest fireflies ("vagalumes voando na floresta") with subtle twinkling glow at night!
  const fCount = 72;
  const fPos = new Float32Array(fCount * 3);
  const fBaseX = new Float32Array(fCount);
  const fBaseY = new Float32Array(fCount);
  const fBaseZ = new Float32Array(fCount);
  const fPhase = new Float32Array(fCount);
  for (let i = 0; i < fCount; i++) {
    // Spread fireflies naturally across the Amazon forest & around the Lagoa!
    const angle = Math.random() * Math.PI * 2;
    const dist = 10 + Math.random() * 34;
    const fx = Math.cos(angle) * dist;
    const fz = -24 + Math.sin(angle) * dist * 0.85;
    const fy = Math.max(1.2, getTerrainHeightAt(fx, fz)) + 0.8 + Math.random() * 4.0;
    fBaseX[i] = fx;
    fBaseY[i] = fy;
    fBaseZ[i] = fz;
    fPhase[i] = Math.random() * Math.PI * 2;
    fPos[i * 3] = fx;
    fPos[i * 3 + 1] = fy;
    fPos[i * 3 + 2] = fz;
  }
  const fGeo = new THREE.BufferGeometry();
  fGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
  const fMat = new THREE.PointsMaterial({
    color: 0xe6ff7a,
    size: 0.22,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflies = new THREE.Points(fGeo, fMat);
  scene.add(fireflies);

  // 3 tiny drifting warm-lime insect lights near the forest edge so fireflies genuinely cast a subtle glow at night!
  const fireflyLights: Array<{ light: THREE.PointLight; bx: number; by: number; bz: number; phase: number }> = [
    { light: new THREE.PointLight(0xd9ff73, 0, 6.2, 2.0), bx: -14.5, by: 2.3, bz: -4.0, phase: 0.0 },
    { light: new THREE.PointLight(0xe4ff80, 0, 6.2, 2.0), bx: 18.0, by: 2.4, bz: -10.5, phase: 2.1 },
    { light: new THREE.PointLight(0xd9ff73, 0, 6.2, 2.0), bx: -6.5, by: 2.2, bz: -28.0, phase: 4.2 },
  ];
  fireflyLights.forEach((fl) => {
    fl.light.position.set(fl.bx, fl.by, fl.bz);
    scene.add(fl.light);
  });

  // Reusable color palette for zero-allocation smooth day/night transitions
  const cTopDay = new THREE.Color(0x3a7aa8);
  const cTopSunset = new THREE.Color(0x3b3d68);
  const cTopNight = new THREE.Color(0x060b16);
  const cMidDay = new THREE.Color(0x9dc6c2);
  const cMidSunset = new THREE.Color(0xc46b4c);
  const cMidNight = new THREE.Color(0x0e1a2c);
  const cHorDay = new THREE.Color(0xe6d3a8);
  const cHorSunset = new THREE.Color(0xeb904b);
  const cHorNight = new THREE.Color(0x162436);
  const cFogDay = new THREE.Color(0xc5d8cc);
  const cFogSunset = new THREE.Color(0xb8866b);
  const cFogNight = new THREE.Color(0x0f1926);
  const cSunDay = new THREE.Color(0xfff1d4);
  const cSunSunset = new THREE.Color(0xff9c55);
  const cMoon = new THREE.Color(0x7ca2d6);
  const cHemiSkyDay = new THREE.Color(0xb2dfe8);
  const cHemiSkyNight = new THREE.Color(0x233857);
  const cHemiGroundDay = new THREE.Color(0x3b4d2a);
  const cHemiGroundNight = new THREE.Color(0x101812);

  const updateDayNight = (timeOfDay: number, elapsed: number, mode: 'economico' | 'equilibrado' | 'alto') => {
    // 0.00 = midnight, 0.25 = dawn, 0.50 = bright noon, 0.75 = sunset
    const sunAngle = (timeOfDay - 0.25) * Math.PI * 2;
    const rawElev = Math.sin(sunAngle); // -1 midnight .. +1 noon
    const dayFactor = THREE.MathUtils.smoothstep(rawElev, -0.18, 0.32);
    const nightFactor = 1.0 - dayFactor;
    const sunsetFactor = Math.exp(-Math.pow(rawElev - 0.05, 2) / 0.045);

    sunDir.set(Math.cos(sunAngle) * 0.72, Math.max(-0.55, rawElev) * 0.92 + 0.08, 0.62).normalize();
    skyMat.uniforms.uSunDir.value.copy(sunDir);
    skyMat.uniforms.uNightFactor.value = nightFactor;
    skyMat.uniforms.uTime.value = elapsed;

    // Sky colors: smooth blend Night -> Sunset -> Day
    skyMat.uniforms.uTopColor.value.copy(cTopNight).lerp(cTopDay, dayFactor).lerp(cTopSunset, sunsetFactor * 0.72);
    skyMat.uniforms.uMidColor.value.copy(cMidNight).lerp(cMidDay, dayFactor).lerp(cMidSunset, sunsetFactor * 0.85);
    skyMat.uniforms.uHorizonColor.value.copy(cHorNight).lerp(cHorDay, dayFactor).lerp(cHorSunset, sunsetFactor * 0.9);

    fogColor.copy(cFogNight).lerp(cFogDay, dayFactor).lerp(cFogSunset, sunsetFactor * 0.65);
    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(fogColor);
      scene.fog.density = THREE.MathUtils.lerp(0.0115, 0.008, dayFactor);
    }

    // Main directional light switches cleanly between bright sunlight & gentle silver moonlight
    sunLight.position.set(
      (dayFactor > 0.2 ? sunDir.x : -sunDir.x) * 58,
      Math.max(18, Math.abs(rawElev) * 50),
      44
    );
    sunLight.color.copy(cMoon).lerp(cSunDay, dayFactor).lerp(cSunSunset, sunsetFactor * 0.82);
    sunLight.intensity = THREE.MathUtils.lerp(0.62, 2.05, dayFactor);

    hemi.color.copy(cHemiSkyNight).lerp(cHemiSkyDay, dayFactor);
    hemi.groundColor.copy(cHemiGroundNight).lerp(cHemiGroundDay, dayFactor);
    hemi.intensity = THREE.MathUtils.lerp(0.42, 1.08, dayFactor);
    rimLight.intensity = THREE.MathUtils.lerp(0.2, 0.52, dayFactor);

    waterUniforms.uDayFactor.value = dayFactor;

    // Lantern posts & cabin windows shine warmly without wall blowout!
    const lampGlow = THREE.MathUtils.smoothstep(nightFactor, 0.1, 0.68);
    for (let i = 0; i < lanternLights.length; i++) {
      const flicker = Math.sin(elapsed * 6.8 + i * 2.1) * 0.06 + Math.cos(elapsed * 10.6 + i) * 0.03;
      const baseMax = lanternMaxIntensities[i] ?? 8.0;
      lanternLights[i].intensity = lampGlow * baseMax * (1 + flicker);
    }
    for (let i = 0; i < lanternGlassMats.length; i++) {
      lanternGlassMats[i].emissiveIntensity = 0.25 + lampGlow * 3.1;
    }
    for (let i = 0; i < lanternHalos.length; i++) {
      const pulse = 1 + Math.sin(elapsed * 4.4 + i * 1.9) * 0.05;
      const halo = lanternHalos[i];
      halo.visible = lampGlow > 0.02;
      const isCabinHalo = halo === cabinHalo;
      (halo.material as THREE.SpriteMaterial).opacity = lampGlow * (isCabinHalo ? 0.36 : 0.72);
      const baseSz = isCabinHalo ? 1.45 : i === lanternHalos.length - 1 ? 2.8 : 2.55;
      halo.scale.set(baseSz * pulse, baseSz * pulse, 1);
    }
    warmGlass.emissiveIntensity = 0.18 + lampGlow * 0.78;

    // Fireflies fly softly through the forest and emit a delicate twinkling glow at night!
    const flyAlpha = THREE.MathUtils.smoothstep(nightFactor, 0.18, 0.78);
    fireflies.visible = flyAlpha > 0.02;
    if (fireflies.visible) {
      fMat.opacity = flyAlpha * (0.68 + Math.sin(elapsed * 2.6) * 0.22);
      const posAttr = fGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < fCount; i++) {
        const ph = fPhase[i];
        posAttr.setXYZ(
          i,
          fBaseX[i] + Math.sin(elapsed * 0.55 + ph) * 1.35,
          fBaseY[i] + Math.sin(elapsed * 1.05 + ph * 1.4) * 0.48,
          fBaseZ[i] + Math.cos(elapsed * 0.48 + ph) * 1.25
        );
      }
      posAttr.needsUpdate = true;
    }

    const useFlyLights = mode !== 'economico' && flyAlpha > 0.05;
    for (let i = 0; i < fireflyLights.length; i++) {
      const fl = fireflyLights[i];
      if (useFlyLights) {
        const pulse = 0.65 + 0.35 * Math.sin(elapsed * 3.1 + fl.phase);
        fl.light.intensity = flyAlpha * pulse * 1.45;
        fl.light.position.set(
          fl.bx + Math.sin(elapsed * 0.42 + fl.phase) * 2.0,
          fl.by + Math.sin(elapsed * 0.9 + fl.phase) * 0.55,
          fl.bz + Math.cos(elapsed * 0.36 + fl.phase) * 1.8
        );
      } else {
        fl.light.intensity = 0;
      }
    }
  };

  let rippleCursor = 0;
  const pushRipple = (x: number, z: number, timeSec: number, strength = 1.0) => {
    rippleUniformArray[rippleCursor].set(x, z, timeSec, strength);
    rippleCursor = (rippleCursor + 1) % MAX_RIPPLES;
  };

  const setQuality = (mode: 'economico' | 'equilibrado' | 'alto') => {
    if (mode === 'economico') {
      waterUniforms.uWaveScale.value = 0.52;
      waterUniforms.uQuality.value = 0.0;
      grassMesh.count = Math.min(placedGrass, 210);
      bushMesh.count = Math.min(placedBushes, 70);
      sunLight.castShadow = false;
    } else if (mode === 'equilibrado') {
      waterUniforms.uWaveScale.value = 0.88;
      waterUniforms.uQuality.value = 1.0;
      grassMesh.count = Math.min(placedGrass, 520);
      bushMesh.count = Math.min(placedBushes, 150);
      sunLight.castShadow = !isSoftwareGl;
    } else {
      waterUniforms.uWaveScale.value = 1.18;
      waterUniforms.uQuality.value = 2.0;
      grassMesh.count = placedGrass;
      bushMesh.count = placedBushes;
      sunLight.castShadow = !isSoftwareGl;
    }
  };

  return {
    waterUniforms,
    windUniforms,
    swayObjects,
    lilyPads,
    grassMesh,
    grassBaseCount: placedGrass,
    bushMesh,
    fireflies,
    lanternLights,
    sunLight,
    seuZe,
    seuJao,
    boxColliders,
    treeColliders,
    pushRipple,
    updateDayNight,
    setQuality,
  };
}
