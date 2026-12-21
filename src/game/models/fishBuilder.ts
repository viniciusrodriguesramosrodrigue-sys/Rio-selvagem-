import * as THREE from 'three';
import { getFishSkinTexture } from '../textures';
import { FishSpecies } from '../types';

export interface FishRig {
  root: THREE.Group;
  bodyMesh: THREE.Mesh;
  tailPivot: THREE.Group;
  pectoralLeft: THREE.Mesh;
  pectoralRight: THREE.Mesh;
  dorsalFin: THREE.Mesh;
  phaseOffset: number;
  baseLength: number;
}

function sampleHeightProfile(t: number): number {
  if (t < 0.14) {
    // Sleek caudal peduncle
    return 0.19 + (t / 0.14) * 0.25;
  }
  if (t < 0.62) {
    const m = (t - 0.14) / 0.48;
    return 0.44 + Math.sin(m * Math.PI * 0.78) * 0.56;
  }
  const m = (t - 0.62) / 0.38;
  return Math.max(0.055, Math.cos(m * Math.PI * 0.485) * 0.96);
}

function sampleWidthProfile(species: FishSpecies, t: number): number {
  if (species.flatHead) {
    let w =
      t < 0.2
        ? 0.22 + t * 1.4
        : Math.pow(Math.sin(Math.max(0.02, t) * Math.PI), 0.56) * (0.94 + (t > 0.56 ? 0.24 : 0));
    if (t > 0.9) w *= Math.max(0.18, (1 - t) / 0.1);
    return w;
  }
  let w = Math.pow(Math.sin(Math.max(0.02, t) * Math.PI), 0.62);
  if (t < 0.12) w = Math.max(0.15, w);
  if (t > 0.88) w *= Math.max(0.18, (1 - t) / 0.12);
  return w;
}

/**
 * Sleek, anatomically sculpted 3D fish body aligned along +Z (snout) and -Z (tail).
 * UV.x = 0 at tail tip, UV.x = 1 at snout tip. UV.y = 0 at belly, UV.y = 1 at back.
 */
function createSculptedBodyGeometry(species: FishSpecies, segsZ = 24, segsR = 16): THREE.BufferGeometry {
  const len = species.bodyLength;
  const halfLen = len * 0.5;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= segsZ; i++) {
    const t = i / segsZ;
    const z = -halfLen + t * len;
    const heightProfile = sampleHeightProfile(t);
    const widthProfile = sampleWidthProfile(species, t);

    let archY = Math.sin(t * Math.PI) * species.bodyHeight * 0.04;
    if (species.upturnedJaw && t > 0.72) {
      archY += ((t - 0.72) / 0.28) * species.bodyHeight * 0.08;
    }

    const ry = species.bodyHeight * 0.5 * heightProfile;
    const rx = species.bodyWidth * 0.5 * widthProfile;

    for (let j = 0; j <= segsR; j++) {
      const a = (j / segsR) * Math.PI * 2;
      let x = Math.sin(a) * rx;
      let y = Math.cos(a) * ry + archY;

      if (species.flatHead && y < 0) y *= 0.68;
      if (species.flatHead && t > 0.65 && y > 0) {
        y *= 0.72;
        x *= 1.08;
      }

      // Natural gill operculum flare around t = 0.72
      if (t > 0.66 && t < 0.78 && Math.abs(Math.sin(a)) > 0.45) {
        const gillBump = Math.sin(((t - 0.66) / 0.12) * Math.PI) * 0.065;
        x *= 1 + gillBump;
      }

      // Subtle lateral tapering near dorsal ridge and keel
      if (Math.abs(Math.cos(a)) > 0.72) {
        x *= 0.86;
      }

      positions.push(x, y, z);
      const v = (Math.cos(a) + 1) * 0.5;
      uvs.push(t, v);
    }
  }

  const ring = segsR + 1;
  for (let i = 0; i < segsZ; i++) {
    for (let j = 0; j < segsR; j++) {
      const a = i * ring + j;
      const b = (i + 1) * ring + j;
      const c = (i + 1) * ring + (j + 1);
      const d = i * ring + (j + 1);
      indices.push(a, c, b);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Smooth curved organic fin shape using quadratic Bezier splines (zero boxy polygons!) */
function createCurvedFinGeometry(
  buildPath: (shape: THREE.Shape) => void,
  depth = 0.008
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  buildPath(shape);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    curveSegments: 8,
    bevelEnabled: false,
  });
  geo.translate(0, 0, -depth * 0.5);
  return geo;
}

export function buildFishModel(
  species: FishSpecies,
  scale = 1,
  maxAniso = 4,
  lowDetail = false,
  fatness = 1.0
): FishRig {
  const root = new THREE.Group();
  const len = species.bodyLength;
  const h = species.bodyHeight;
  const w = species.bodyWidth;

  const skinTex = getFishSkinTexture(species.id, maxAniso);
  const shiny =
    species.id === 'dourado' ||
    species.id === 'matrinxa' ||
    species.id === 'aruana' ||
    species.id === 'cachorra' ||
    species.id === 'pescada' ||
    species.id === 'piranha';

  // Use crisp solid materials so fish look vibrant, weighty, and never translucent against water!
  const bodyMat = lowDetail
    ? new THREE.MeshStandardMaterial({
        map: skinTex,
        roughness: 0.32,
        metalness: shiny ? 0.28 : 0.08,
        envMapIntensity: 0.75,
      })
    : new THREE.MeshPhysicalMaterial({
        map: skinTex,
        roughness: species.hasBarbels ? 0.32 : 0.28,
        metalness: shiny ? 0.34 : 0.08,
        clearcoat: 0.48,
        clearcoatRoughness: 0.22,
        envMapIntensity: 0.72,
      });

  const finColor = new THREE.Color(species.accentColor);
  const finMat = new THREE.MeshStandardMaterial({
    color: finColor,
    roughness: 0.34,
    metalness: 0.08,
    transparent: false,
    opacity: 1.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.7,
  });

  const bodyGeo = createSculptedBodyGeometry(species, lowDetail ? 14 : 24, lowDetail ? 10 : 16);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  // Subtle girth/plumpness scaling so heavier catches visibly look chunkier ("bem gordinho")!
  const girth = THREE.MathUtils.clamp(fatness, 0.88, 1.38);
  bodyMesh.scale.set(girth, 1 + (girth - 1) * 0.55, 1);
  bodyMesh.castShadow = !lowDetail;
  bodyMesh.receiveShadow = false;
  root.add(bodyMesh);

  // Subtle sculpted dark mouth seam at exact snout tip
  const mouthMat = new THREE.MeshStandardMaterial({ color: 0x1b1410, roughness: 0.65 });
  const mouthT = 0.94;
  const mouthW = w * 0.5 * sampleWidthProfile(species, mouthT) * 0.85;
  const mouth = new THREE.Mesh(
    new THREE.TorusGeometry(Math.max(0.012, mouthW), Math.max(0.005, mouthW * 0.18), 5, 10, Math.PI),
    mouthMat
  );
  mouth.position.set(0, species.upturnedJaw ? h * 0.02 : -h * 0.04, len * 0.465);
  mouth.rotation.set(Math.PI * 0.48, 0, Math.PI);
  root.add(mouth);

  // Tail pivot mounted cleanly inside caudal peduncle
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 0, -len * 0.45);
  root.add(tailPivot);

  const tailH = h * (species.tailType === 'forked' || species.tailType === 'crescent' ? 0.68 : 0.54);
  const tailL = len * (species.tailType === 'forked' || species.tailType === 'crescent' ? 0.34 : 0.27);
  const tailGeo = createCurvedFinGeometry((s) => {
    if (species.tailType === 'forked' || species.tailType === 'crescent') {
      const notch = species.tailType === 'crescent' ? 0.36 : 0.44;
      s.moveTo(0.01, tailH * 0.16);
      s.quadraticCurveTo(-tailL * 0.45, tailH * 0.42, -tailL, tailH * 0.72);
      s.quadraticCurveTo(-tailL * notch, 0.02, -tailL * notch, 0);
      s.quadraticCurveTo(-tailL * notch, -0.02, -tailL, -tailH * 0.72);
      s.quadraticCurveTo(-tailL * 0.45, -tailH * 0.42, 0.01, -tailH * 0.16);
    } else if (species.tailType === 'paddle') {
      s.moveTo(0.01, tailH * 0.2);
      s.quadraticCurveTo(-tailL * 0.75, tailH * 0.5, -tailL, tailH * 0.18);
      s.quadraticCurveTo(-tailL * 1.08, 0, -tailL, -tailH * 0.18);
      s.quadraticCurveTo(-tailL * 0.75, -tailH * 0.5, 0.01, -tailH * 0.2);
    } else {
      s.moveTo(0.01, tailH * 0.2);
      s.quadraticCurveTo(-tailL * 0.68, tailH * 0.52, -tailL * 0.98, 0.08);
      s.quadraticCurveTo(-tailL * 1.04, 0, -tailL * 0.98, -0.08);
      s.quadraticCurveTo(-tailL * 0.68, -tailH * 0.52, 0.01, -tailH * 0.2);
    }
  }, 0.008);
  tailGeo.rotateY(-Math.PI / 2);
  tailPivot.add(new THREE.Mesh(tailGeo, finMat));

  // Swept curved dorsal fin
  const dorsalLen = species.longDorsal ? len * 0.5 : len * 0.27;
  const dorsalH = h * (species.longDorsal ? 0.36 : 0.38);
  const dorsalGeo = createCurvedFinGeometry((s) => {
    s.moveTo(dorsalLen * 0.46, -0.02);
    s.quadraticCurveTo(dorsalLen * 0.18, dorsalH * 0.95, -dorsalLen * 0.38, dorsalH * 0.82);
    s.quadraticCurveTo(-dorsalLen * 0.56, dorsalH * 0.42, -dorsalLen * 0.48, -0.02);
  }, 0.007);
  dorsalGeo.rotateY(-Math.PI / 2);
  const dorsalFin = new THREE.Mesh(dorsalGeo, finMat);
  dorsalFin.position.set(
    0,
    h * 0.41 * (1 + (girth - 1) * 0.48),
    species.id === 'pirarucu' || species.id === 'aruana' ? -len * 0.24 : -len * 0.02
  );
  root.add(dorsalFin);

  // Small fleshy adipose fin (for catfish & characins)
  if (species.hasAdiposeFin) {
    const adGeo = createCurvedFinGeometry((s) => {
      s.moveTo(0.04, -0.01);
      s.quadraticCurveTo(0.01, 0.055, -0.05, 0.06);
      s.quadraticCurveTo(-0.065, 0.02, -0.045, -0.01);
    }, 0.006);
    adGeo.rotateY(-Math.PI / 2);
    const adFin = new THREE.Mesh(adGeo, finMat);
    adFin.position.set(0, h * 0.32 * (1 + (girth - 1) * 0.42), -len * 0.3);
    root.add(adFin);
  }

  // Swept curved anal fin
  const analGeo = createCurvedFinGeometry((s) => {
    s.moveTo(len * 0.08, 0.02);
    s.quadraticCurveTo(-len * 0.06, -h * 0.28, -len * 0.2, -h * 0.22);
    s.quadraticCurveTo(-len * 0.15, -h * 0.05, -len * 0.1, 0.02);
  }, 0.006);
  analGeo.rotateY(-Math.PI / 2);
  const analFin = new THREE.Mesh(analGeo, finMat);
  analFin.position.set(0, -h * 0.32 * (1 + (girth - 1) * 0.42), -len * 0.21);
  root.add(analFin);

  // Delicate curved pelvic fins
  const pelvGeo = createCurvedFinGeometry((s) => {
    s.moveTo(0.02, 0.01);
    s.quadraticCurveTo(-len * 0.04, -h * 0.18, -len * 0.12, -h * 0.14);
    s.quadraticCurveTo(-len * 0.06, -h * 0.03, -len * 0.02, 0.01);
  }, 0.005);
  pelvGeo.rotateY(-Math.PI / 2);
  [-1, 1].forEach((side) => {
    const pf = new THREE.Mesh(pelvGeo, finMat);
    pf.position.set(side * w * 0.18 * girth, -h * 0.34 * (1 + (girth - 1) * 0.42), len * 0.02);
    pf.rotation.z = side * 0.38;
    root.add(pf);
  });

  // Tapered curved pectoral fins
  const pecGeo = createCurvedFinGeometry((s) => {
    s.moveTo(0.01, 0.01);
    s.quadraticCurveTo(-len * 0.08, -h * 0.06, -len * 0.19, -h * 0.24);
    s.quadraticCurveTo(-len * 0.08, -h * 0.3, -len * 0.01, -h * 0.06);
  }, 0.006);
  pecGeo.rotateY(-Math.PI / 2);

  const pecAttachT = 0.66;
  const pecX = w * 0.5 * sampleWidthProfile(species, pecAttachT) * 0.88 * girth;
  const pectoralLeft = new THREE.Mesh(pecGeo, finMat);
  pectoralLeft.position.set(-pecX, -h * 0.12, len * (pecAttachT - 0.5));
  pectoralLeft.rotation.set(0.2, -0.52, -0.22);
  root.add(pectoralLeft);

  const pectoralRight = new THREE.Mesh(pecGeo, finMat);
  pectoralRight.position.set(pecX, -h * 0.12, len * (pecAttachT - 0.5));
  pectoralRight.rotation.set(0.2, 0.52, 0.22);
  root.add(pectoralRight);

  // --- ANATOMICALLY RECESSED REALISTIC EYES (ZERO bug-eyes!) ---
  const eyeT = species.flatHead ? 0.82 : 0.8;
  const eyeZ = len * (eyeT - 0.5);
  const eyeY = species.flatHead ? h * 0.1 : h * 0.11;
  const localBodyHalfW = w * 0.5 * sampleWidthProfile(species, eyeT) * girth;
  const localBodyHalfH = h * 0.5 * sampleHeightProfile(eyeT) * (1 + (girth - 1) * 0.55);
  const surfaceRatio = Math.sqrt(Math.max(0.15, 1 - Math.pow(eyeY / Math.max(0.05, localBodyHalfH), 2)));
  const surfaceX = localBodyHalfW * surfaceRatio;
  const eyeRadius = Math.max(0.012, Math.min(h * 0.058, w * 0.13));

  const socketMat = new THREE.MeshStandardMaterial({ color: 0x1c1a17, roughness: 0.75 });
  const irisMat = new THREE.MeshStandardMaterial({
    color: species.eyeColor,
    roughness: 0.14,
    metalness: 0.25,
  });
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x09090b,
    roughness: 0.06,
  });

  // Slightly flattened embedded disc-spheres so they sit snugly inside the head contour
  const socketGeo = new THREE.SphereGeometry(eyeRadius * 1.12, 10, 8);
  const eyeGeo = new THREE.SphereGeometry(eyeRadius, 12, 10);
  const pupilGeo = new THREE.SphereGeometry(eyeRadius * 0.58, 10, 8);

  [-1, 1].forEach((side) => {
    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.scale.set(0.55, 1.0, 1.0);
    socket.position.set(side * (surfaceX * 0.9), eyeY, eyeZ);
    root.add(socket);

    const eye = new THREE.Mesh(eyeGeo, irisMat);
    eye.scale.set(0.62, 1.0, 1.0);
    eye.position.set(side * (surfaceX * 0.94), eyeY, eyeZ);
    root.add(eye);

    const pupil = new THREE.Mesh(pupilGeo, pupilMat);
    pupil.scale.set(0.55, 1.0, 1.0);
    pupil.position.set(side * (surfaceX * 0.94 + eyeRadius * 0.36), eyeY, eyeZ + eyeRadius * 0.18);
    root.add(pupil);
  });

  // Curved catfish / arowana barbels
  if (species.hasBarbels && !lowDetail) {
    const bLen = species.barbelLength ?? 0.45;
    const barbelMat = new THREE.MeshStandardMaterial({ color: 0x26201b, roughness: 0.45 });
    [-1, 1].forEach((side) => {
      const c1 = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * w * 0.24, -h * 0.04, len * 0.44),
        new THREE.Vector3(side * (w * 0.46 + bLen * 0.36), -h * 0.08, len * 0.39),
        new THREE.Vector3(side * (w * 0.5 + bLen * 0.5), -h * 0.18, len * 0.18 - bLen * 0.22),
      ]);
      root.add(new THREE.Mesh(new THREE.TubeGeometry(c1, 10, 0.0075, 5, false), barbelMat));
      if (bLen > 0.2) {
        const c2 = new THREE.CatmullRomCurve3([
          new THREE.Vector3(side * w * 0.14, -h * 0.16, len * 0.43),
          new THREE.Vector3(side * (w * 0.26 + bLen * 0.14), -h * 0.25, len * 0.35),
        ]);
        root.add(new THREE.Mesh(new THREE.TubeGeometry(c2, 6, 0.005, 5, false), barbelMat));
      }
    });
  }

  root.scale.setScalar(scale);

  return {
    root,
    bodyMesh,
    tailPivot,
    pectoralLeft,
    pectoralRight,
    dorsalFin,
    phaseOffset: Math.random() * Math.PI * 2,
    baseLength: len,
  };
}

export function updateFishSwim(
  rig: FishRig,
  timeSec: number,
  swimSpeed = 1.0,
  thrashIntensity = 0
): void {
  const f = timeSec * (3.6 + swimSpeed * 4.4) + rig.phaseOffset;
  if (thrashIntensity > 0.01) {
    // Organic out-of-water fish struggle: calm breathing pause + smooth curved body-arc tail flop!
    const wave = Math.sin(timeSec * 1.15 + rig.phaseOffset);
    const pulse = Math.pow(Math.max(0, wave - 0.12) / 0.88, 2.2);
    const breathe = Math.sin(timeSec * 1.9 + rig.phaseOffset) * 0.035;
    const k = thrashIntensity * pulse;
    const tf = timeSec * (3.8 + k * 2.1) + rig.phaseOffset;
    rig.tailPivot.rotation.y = Math.sin(tf) * (0.12 + 0.42 * k) + breathe;
    rig.bodyMesh.rotation.y = Math.sin(tf - 0.9) * (0.018 + 0.085 * k);
    rig.bodyMesh.rotation.z = Math.sin(tf * 0.5) * (0.015 + 0.065 * k);
    rig.pectoralLeft.rotation.y = -0.52 + Math.sin(tf * 0.65) * (0.06 + 0.24 * k) + breathe * 0.8;
    rig.pectoralRight.rotation.y = 0.52 - Math.sin(tf * 0.65) * (0.06 + 0.24 * k) - breathe * 0.8;
    rig.dorsalFin.rotation.z = Math.sin(tf - 0.45) * (0.02 + 0.065 * k);
    return;
  }
  rig.tailPivot.rotation.y = Math.sin(f) * (0.24 + Math.min(0.32, swimSpeed * 0.14));
  rig.bodyMesh.rotation.y = Math.sin(f - 0.85) * (0.045 + swimSpeed * 0.028);
  rig.bodyMesh.rotation.z = Math.sin(f * 0.5) * 0.022;
  rig.pectoralLeft.rotation.y = -0.52 + Math.sin(f * 0.72) * 0.18;
  rig.pectoralRight.rotation.y = 0.52 - Math.sin(f * 0.72) * 0.18;
  rig.dorsalFin.rotation.z = Math.sin(f - 0.4) * 0.05;
}
