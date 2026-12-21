import * as THREE from 'three';
import { REEL_BY_ID, ROD_BY_ID } from '../catalog';
import { getBambooTexture, getWoodPlankTexture } from '../textures';
import { ArtificialLureId, BoatId, NaturalBaitId, ReelId, RodId } from '../types';

export interface RodRig {
  root: THREE.Group;
  segments: THREE.Group[];
  guideMarkers: THREE.Object3D[];
  guideLine: THREE.Line;
  guidePositions: Float32Array;
  tipMarker: THREE.Object3D;
  reelGroup: THREE.Group | null;
  crankPivot: THREE.Object3D | null;
  bailPivot: THREE.Object3D | null;
  rodId: RodId;
  reelId: ReelId | null;
}

export function buildRodModel(rodId: RodId, maxAniso = 4, reelId: ReelId | null = null): RodRig {
  const root = new THREE.Group();
  const spec = ROD_BY_ID[rodId] ?? ROD_BY_ID.bambu;
  const isBamboo = !spec.isSpinning;

  const gripMat = new THREE.MeshStandardMaterial({
    color: isBamboo ? 0x9b764d : 0x1e2022,
    roughness: isBamboo ? 0.84 : 0.92,
    metalness: 0.04,
  });
  const corkMat = new THREE.MeshStandardMaterial({
    color: 0xb89062,
    roughness: 0.9,
  });

  const shaftMat = isBamboo
    ? new THREE.MeshStandardMaterial({
        map: getBambooTexture(maxAniso),
        roughness: 0.5,
        metalness: 0.05,
      })
    : new THREE.MeshStandardMaterial({
        color: spec.blankColor,
        roughness: 0.24,
        metalness: 0.52,
      });

  const wrapMat = new THREE.MeshStandardMaterial({
    color: spec.trimColor,
    roughness: 0.45,
    metalness: isBamboo ? 0.14 : 0.48,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: isBamboo ? 0xc29c52 : 0xd8dee4,
    roughness: 0.22,
    metalness: 0.88,
  });

  if (isBamboo) {
    const handle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.027, 0.031, 0.54, 12),
      gripMat
    );
    handle.position.y = 0.27;
    root.add(handle);
  } else {
    // Modern split-grip handle (rear cork/EVA + exposed carbon shaft + foregrip)
    const rearGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.027, 0.2, 12), gripMat);
    rearGrip.position.y = 0.11;
    root.add(rearGrip);

    const midCarbon = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.016, 0.16, 10), shaftMat);
    midCarbon.position.y = 0.28;
    root.add(midCarbon);

    const foreGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 0.18, 12), corkMat);
    foreGrip.position.y = 0.43;
    root.add(foreGrip);
  }

  const buttCap = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.025, 0.055, 12), wrapMat);
  buttCap.position.y = 0.02;
  root.add(buttCap);

  let crankPivot: THREE.Object3D | null = null;
  let bailPivot: THREE.Object3D | null = null;
  let reelGroup: THREE.Group | null = null;

  if (!isBamboo) {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.14, 12), metalMat);
    seat.position.y = 0.52;
    root.add(seat);

    const customReel = reelId ? REEL_BY_ID[reelId] : null;
    const reelBodyMat = new THREE.MeshStandardMaterial({
      color: customReel ? customReel.bodyColor : spec.reelColor,
      roughness: 0.22,
      metalness: 0.82,
    });
    const spoolAccent = new THREE.MeshStandardMaterial({
      color: customReel ? customReel.accentColor : spec.trimColor,
      roughness: 0.18,
      metalness: 0.9,
    });

    const tierScale = customReel
      ? customReel.scale
      : rodId === 'exclusiva_lenda'
      ? 1.24
      : rodId === 'exclusiva_explosiva'
      ? 1.18
      : rodId === 'exclusiva_caboclo'
      ? 1.06
      : 0.94 + Math.max(0, ['molinete_1', 'molinete_2', 'molinete_3', 'molinete_4', 'molinete_5'].indexOf(rodId)) * 0.06;
    reelGroup = new THREE.Group();
    reelGroup.position.set(0, 0.5, 0.065);
    reelGroup.scale.setScalar(Math.max(0.92, tierScale));
    reelGroup.name = 'rod_reel_group';
    root.add(reelGroup);

    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.095), reelBodyMat);
    stem.position.set(0, 0, -0.02);
    reelGroup.add(stem);

    const body = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), reelBodyMat);
    body.scale.set(0.75, 1.0, 1.12);
    body.position.set(0, -0.01, 0.035);
    reelGroup.add(body);

    bailPivot = new THREE.Group();
    bailPivot.position.set(0, 0.045, 0.055);
    const bail = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.0045, 6, 16, Math.PI * 1.18), metalMat);
    bail.rotation.x = Math.PI / 2;
    bailPivot.add(bail);
    reelGroup.add(bailPivot);

    const spool = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.064, 14), spoolAccent);
    spool.position.set(0, 0.055, 0.055);
    reelGroup.add(spool);

    const lineCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.033, 0.033, 0.046, 14),
      new THREE.MeshStandardMaterial({ color: 0xdfe8df, roughness: 0.45 })
    );
    lineCore.position.set(0, 0.055, 0.055);
    reelGroup.add(lineCore);

    crankPivot = new THREE.Group();
    crankPivot.position.set(-0.05, -0.01, 0.025);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.084, 0.015), metalMat);
    arm.position.set(-0.01, 0.036, 0);
    crankPivot.add(arm);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.038, 8), gripMat);
    knob.rotation.z = Math.PI / 2;
    knob.position.set(-0.03, 0.072, 0);
    crankPivot.add(knob);
    reelGroup.add(crankPivot);
  } else {
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.03, 0.095, 12), wrapMat);
    wrap.position.y = 0.56;
    root.add(wrap);
  }

  const segCount = 6;
  const segLen = isBamboo ? 0.34 : 0.36;
  const segments: THREE.Group[] = [];
  const guideMarkers: THREE.Object3D[] = [];

  // Line origin: spinning reel spool OR bamboo handle top wrap
  const lineOrigin = new THREE.Object3D();
  if (!isBamboo) {
    lineOrigin.position.set(0, 0.56, 0.11);
  } else {
    lineOrigin.position.set(0, 0.56, 0.032);
  }
  root.add(lineOrigin);
  guideMarkers.push(lineOrigin);

  let parent: THREE.Object3D = root;
  let attachY = 0.54;

  for (let i = 0; i < segCount; i++) {
    const t0 = i / segCount;
    const t1 = (i + 1) / segCount;
    const rBottom = THREE.MathUtils.lerp(isBamboo ? 0.024 : 0.017, 0.0045, t0);
    const rTop = THREE.MathUtils.lerp(isBamboo ? 0.024 : 0.017, 0.0038, t1);

    const segGroup = new THREE.Group();
    segGroup.position.set(0, attachY, 0);
    parent.add(segGroup);

    const segMesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, segLen + 0.014, 10), shaftMat);
    segMesh.position.y = segLen * 0.5;
    segGroup.add(segMesh);

    const ring = new THREE.Mesh(new THREE.CylinderGeometry(rTop * 1.18, rTop * 1.18, 0.022, 10), wrapMat);
    ring.position.y = segLen - 0.01;
    segGroup.add(ring);

    const guide = new THREE.Mesh(
      new THREE.TorusGeometry(Math.max(0.009, 0.025 - t0 * 0.016), 0.0025, 5, 12),
      metalMat
    );
    guide.position.set(0, segLen - 0.01, rTop + 0.018);
    guide.rotation.x = Math.PI / 2;
    segGroup.add(guide);

    // Exact center of the ring hole where the line threads through!
    const eye = new THREE.Object3D();
    eye.position.set(0, segLen - 0.01, rTop + 0.018);
    segGroup.add(eye);
    guideMarkers.push(eye);

    segments.push(segGroup);
    parent = segGroup;
    attachY = segLen;
  }

  const tipPaint = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0055, 0.006, 0.08, 8),
    new THREE.MeshStandardMaterial({ color: 0xf0642d, emissive: 0x5c1d07, roughness: 0.3 })
  );
  tipPaint.position.y = segLen - 0.032;
  parent.add(tipPaint);

  const tipMarker = new THREE.Object3D();
  tipMarker.position.set(0, segLen + 0.01, 0.018);
  parent.add(tipMarker);
  guideMarkers.push(tipMarker);

  // Taut fishing line threaded straight through EVERY brass/metal guide ring!
  const guidePositions = new Float32Array(guideMarkers.length * 3);
  const guideGeo = new THREE.BufferGeometry();
  guideGeo.setAttribute('position', new THREE.BufferAttribute(guidePositions, 3));
  const guideMat = new THREE.LineBasicMaterial({
    color: 0xf4f8f0,
    transparent: true,
    opacity: 0.9,
  });
  const guideLine = new THREE.Line(guideGeo, guideMat);
  guideLine.frustumCulled = false;
  root.add(guideLine);

  const rig: RodRig = {
    root,
    segments,
    guideMarkers,
    guideLine,
    guidePositions,
    tipMarker,
    reelGroup,
    crankPivot,
    bailPivot,
    rodId,
    reelId,
  };
  syncRodGuideLine(rig);
  return rig;
}

const _guideTmp = new THREE.Vector3();
const _rootInv = new THREE.Matrix4();

export function syncRodGuideLine(rig: RodRig): void {
  rig.root.updateMatrixWorld(true);
  _rootInv.copy(rig.root.matrixWorld).invert();
  const pts = rig.guidePositions;
  for (let i = 0; i < rig.guideMarkers.length; i++) {
    _guideTmp.setFromMatrixPosition(rig.guideMarkers[i].matrixWorld).applyMatrix4(_rootInv);
    pts[i * 3] = _guideTmp.x;
    pts[i * 3 + 1] = _guideTmp.y;
    pts[i * 3 + 2] = _guideTmp.z;
  }
  rig.guideLine.geometry.attributes.position.needsUpdate = true;
}

export function applyRodBend(
  rig: RodRig,
  bendForward: number,
  bendSide: number,
  delta: number,
  isReeling: boolean,
  reelSpeed = 1
): void {
  const n = rig.segments.length;
  for (let i = 0; i < n; i++) {
    // Progressive parabolic tip-to-butt flex just like a real bamboo/graphite rod!
    const flexWeight = Math.pow((i + 1) / n, 1.38) * 0.24;
    // NEGATIVE rotation.x bends the rod FORWARD & DOWN toward the water (matches real fishing physics!)
    const targetX = -bendForward * flexWeight;
    const targetZ = bendSide * flexWeight * 0.72;
    rig.segments[i].rotation.x = THREE.MathUtils.damp(rig.segments[i].rotation.x, targetX, 12, delta);
    rig.segments[i].rotation.z = THREE.MathUtils.damp(rig.segments[i].rotation.z, targetZ, 12, delta);
  }
  syncRodGuideLine(rig);
  if (isReeling && rig.crankPivot && rig.bailPivot) {
    rig.crankPivot.rotation.x += delta * 12.5 * reelSpeed;
    rig.bailPivot.rotation.y += delta * 15 * reelSpeed;
  }
}

export function buildBobber(tint = '#d64732'): THREE.Group {
  const g = new THREE.Group();
  const top = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55),
    new THREE.MeshPhysicalMaterial({ color: tint, roughness: 0.2, clearcoat: 0.8 })
  );
  g.add(top);

  const bottom = new THREE.Mesh(
    new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.5),
    new THREE.MeshPhysicalMaterial({ color: 0xf4f0e4, roughness: 0.28, clearcoat: 0.6 })
  );
  g.add(bottom);

  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.016, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: 0xe8b93a, roughness: 0.35 })
  );
  stem.position.y = 0.16;
  g.add(stem);

  const cap = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xff622e, emissive: 0x6b2006, roughness: 0.25 })
  );
  cap.position.y = 0.28;
  g.add(cap);

  return g;
}

const _lureTexCache = new Map<string, THREE.CanvasTexture>();

function getLurePaintTexture(kind: ArtificialLureId): THREE.CanvasTexture {
  const cached = _lureTexCache.get(kind);
  if (cached) return cached;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 64;
  const ctx = c.getContext('2d')!;

  if (kind === 'helice') {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#2a4b23');
    g.addColorStop(0.45, '#e8bc32');
    g.addColorStop(0.85, '#f8e68f');
    g.addColorStop(1, '#e86820');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = 'rgba(20, 36, 16, 0.72)';
    for (let x = 18; x < 118; x += 22) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 12, 0);
      ctx.lineTo(x + 6, 36);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'popper') {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#9e1c14');
    g.addColorStop(0.4, '#ec5428');
    g.addColorStop(0.75, '#f7c85c');
    g.addColorStop(1, '#fff2d0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    ctx.strokeStyle = 'rgba(130,22,12,0.45)';
    ctx.lineWidth = 3;
    for (let x = 10; x < 126; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x - 6, 38);
      ctx.stroke();
    }
  } else if (kind === 'meia_agua') {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#164c5e');
    g.addColorStop(0.38, '#46b8c4');
    g.addColorStop(0.75, '#e8f5f6');
    g.addColorStop(1, '#f4a836');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    // Subtle iridescent scale crosshatch
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 1.5;
    for (let x = -64; x < 192; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 64, 64);
      ctx.moveTo(x + 64, 0);
      ctx.lineTo(x, 64);
      ctx.stroke();
    }
  } else if (kind === 'helice_furia') {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#5e0b08');
    g.addColorStop(0.42, '#d9281a');
    g.addColorStop(0.75, '#f7b92c');
    g.addColorStop(1, '#fff0a8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = 'rgba(30, 8, 8, 0.65)';
    for (let x = 14; x < 120; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 10, 0);
      ctx.lineTo(x + 4, 34);
      ctx.closePath();
      ctx.fill();
    }
  } else if (kind === 'sapo_selvagem') {
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, '#1f4f1c');
    g.addColorStop(0.5, '#52b832');
    g.addColorStop(0.85, '#c6e66c');
    g.addColorStop(1, '#f2ec9e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
    ctx.fillStyle = 'rgba(22, 54, 18, 0.58)';
    for (let x = 18; x < 118; x += 26) {
      ctx.beginPath();
      ctx.ellipse(x, 18, 7, 5, 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    const g = ctx.createLinearGradient(0, 0, 128, 64);
    g.addColorStop(0, '#dce6ec');
    g.addColorStop(0.5, '#f7fbff');
    g.addColorStop(1, '#9fb0bd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 64);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  _lureTexCache.set(kind, tex);
  return tex;
}

function addLureEyes(root: THREE.Group, x: number, y: number, z: number, r = 0.017): void {
  const irisMat = new THREE.MeshStandardMaterial({ color: 0xffd044, roughness: 0.14, metalness: 0.35 });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0b0b0c });
  const eyeGeo = new THREE.SphereGeometry(r, 8, 8);
  const pupGeo = new THREE.SphereGeometry(r * 0.55, 8, 6);
  [-1, 1].forEach((s) => {
    const eye = new THREE.Mesh(eyeGeo, irisMat);
    eye.position.set(s * x, y, z);
    root.add(eye);
    const pup = new THREE.Mesh(pupGeo, pupilMat);
    pup.position.set(s * (x + r * 0.52), y, z + r * 0.25);
    root.add(pup);
  });
}

function buildTrebleHook(mat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.048, 6), mat);
  shank.position.y = -0.02;
  g.add(shank);
  const bendGeo = new THREE.TorusGeometry(0.02, 0.0038, 5, 10, Math.PI * 1.25);
  for (let i = 0; i < 3; i++) {
    const h = new THREE.Mesh(bendGeo, mat);
    h.position.set(0, -0.045, 0);
    h.rotation.y = (i / 3) * Math.PI * 2;
    h.rotation.z = Math.PI * 0.85;
    g.add(h);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Builds richly painted, clearcoated 3D models for all 5 artificial lures! */
export function buildLureModel(lureId: ArtificialLureId): { root: THREE.Group; spinPart: THREE.Object3D | null } {
  const root = new THREE.Group();
  let spinPart: THREE.Object3D | null = null;
  const hookMat = new THREE.MeshStandardMaterial({ color: 0xd9e0e5, roughness: 0.2, metalness: 0.94 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xe3b856, roughness: 0.24, metalness: 0.9 });

  // Front line-tie split ring
  const splitRing = new THREE.Mesh(new THREE.TorusGeometry(0.015, 0.003, 5, 10), brassMat);
  splitRing.position.set(0, 0, 0.19);
  splitRing.rotation.y = Math.PI / 2;
  root.add(splitRing);

  if (lureId === 'helice') {
    // Classic Amazonian Amazon-Woodchopper / Tucunaré prop bait!
    const bodyGeo = new THREE.CapsuleGeometry(0.056, 0.24, 8, 14);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(
      bodyGeo,
      new THREE.MeshPhysicalMaterial({
        map: getLurePaintTexture('helice'),
        roughness: 0.14,
        metalness: 0.28,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        envMapIntensity: 0.9,
      })
    );
    root.add(body);
    addLureEyes(root, 0.043, 0.012, 0.115, 0.018);

    // Double cupped metallic spinning tail propeller
    const tailProp = new THREE.Group();
    tailProp.position.set(0, 0, -0.2);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.075, 6), brassMat);
    shaft.rotation.x = Math.PI / 2;
    tailProp.add(shaft);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.01, 0.046), hookMat);
    blade1.rotation.z = 0.28;
    tailProp.add(blade1);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.01, 0.24), hookMat);
    blade2.rotation.x = 0.28;
    tailProp.add(blade2);
    root.add(tailProp);
    spinPart = tailProp;

    const bellyHook = buildTrebleHook(hookMat, 0.92);
    bellyHook.position.set(0, -0.055, 0.02);
    root.add(bellyHook);

    const tailFeather = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, 0.09, 6),
      new THREE.MeshStandardMaterial({ color: 0xe64528, roughness: 0.85 })
    );
    tailFeather.rotation.x = -Math.PI / 2;
    tailFeather.position.set(0, 0, -0.26);
    root.add(tailFeather);
  } else if (lureId === 'helice_furia') {
    const bodyGeo = new THREE.CapsuleGeometry(0.06, 0.28, 8, 12);
    bodyGeo.rotateX(Math.PI / 2);
    const body = new THREE.Mesh(
      bodyGeo,
      new THREE.MeshPhysicalMaterial({
        map: getLurePaintTexture('helice_furia'),
        roughness: 0.14,
        metalness: 0.36,
        clearcoat: 1.0,
        clearcoatRoughness: 0.07,
      })
    );
    root.add(body);
    addLureEyes(root, 0.046, 0.014, 0.13, 0.02);

    const dualProp = new THREE.Group();
    dualProp.position.set(0, 0, -0.22);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.09, 6), brassMat);
    shaft.rotation.x = Math.PI / 2;
    dualProp.add(shaft);
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.012, 0.052), brassMat);
    b1.rotation.z = 0.32;
    dualProp.add(b1);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.012, 0.28), hookMat);
    b2.rotation.x = 0.32;
    dualProp.add(b2);
    root.add(dualProp);
    spinPart = dualProp;

    const bellyHook = buildTrebleHook(hookMat, 0.96);
    bellyHook.position.set(0, -0.058, 0.02);
    root.add(bellyHook);

    const tailFeather = new THREE.Mesh(
      new THREE.ConeGeometry(0.032, 0.11, 6),
      new THREE.MeshStandardMaterial({ color: 0xffc83b, roughness: 0.78 })
    );
    tailFeather.rotation.x = -Math.PI / 2;
    tailFeather.position.set(0, 0, -0.29);
    root.add(tailFeather);
  } else if (lureId === 'sapo_selvagem') {
    const frogMat = new THREE.MeshPhysicalMaterial({
      map: getLurePaintTexture('sapo_selvagem'),
      roughness: 0.32,
      clearcoat: 0.75,
    });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 10), frogMat);
    body.scale.set(1.06, 0.68, 1.38);
    root.add(body);
    addLureEyes(root, 0.044, 0.038, 0.064, 0.019);

    // Classic skirted rubber frog legs trailing behind
    const legMat = new THREE.MeshStandardMaterial({ color: 0x3b8a26, roughness: 0.78 });
    [-1, 1].forEach((side) => {
      for (let k = 0; k < 2; k++) {
        const strand = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.014, 0.22), legMat);
        strand.position.set(side * (0.044 + k * 0.018), -0.01, -0.17);
        strand.rotation.y = side * (0.14 + k * 0.16);
        root.add(strand);
      }
    });
    const weedHook = buildTrebleHook(hookMat, 0.85);
    weedHook.position.set(0, -0.04, -0.04);
    root.add(weedHook);
  } else if (lureId === 'popper') {
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.036, 0.26, 14),
      new THREE.MeshPhysicalMaterial({
        map: getLurePaintTexture('popper'),
        roughness: 0.15,
        metalness: 0.18,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        envMapIntensity: 0.85,
      })
    );
    body.rotation.x = Math.PI / 2;
    root.add(body);

    // Bright red cupped concave splash mouth!
    const mouthCup = new THREE.Mesh(
      new THREE.TorusGeometry(0.06, 0.015, 7, 14),
      new THREE.MeshStandardMaterial({ color: 0xffe6b0, roughness: 0.35 })
    );
    mouthCup.position.set(0, 0, 0.13);
    root.add(mouthCup);
    const mouthInside = new THREE.Mesh(
      new THREE.CircleGeometry(0.056, 12),
      new THREE.MeshStandardMaterial({ color: 0xb81a14, roughness: 0.3, side: THREE.DoubleSide })
    );
    mouthInside.position.set(0, 0, 0.122);
    root.add(mouthInside);

    addLureEyes(root, 0.052, 0.015, 0.07, 0.018);

    // Flashy dressed tail feather + rear treble hook
    const plume = new THREE.Mesh(
      new THREE.ConeGeometry(0.034, 0.13, 7),
      new THREE.MeshStandardMaterial({ color: 0xf7eee0, roughness: 0.88 })
    );
    plume.rotation.x = -Math.PI / 2;
    plume.position.set(0, 0, -0.19);
    root.add(plume);
    const plumeTip = new THREE.Mesh(
      new THREE.ConeGeometry(0.025, 0.08, 6),
      new THREE.MeshStandardMaterial({ color: 0xe64528, roughness: 0.86 })
    );
    plumeTip.rotation.x = -Math.PI / 2;
    plumeTip.position.set(0, 0, -0.22);
    root.add(plumeTip);

    const bellyHook = buildTrebleHook(hookMat, 0.9);
    bellyHook.position.set(0, -0.055, 0.01);
    root.add(bellyHook);
  } else if (lureId === 'meia_agua') {
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.062, 14, 12),
      new THREE.MeshPhysicalMaterial({
        map: getLurePaintTexture('meia_agua'),
        roughness: 0.12,
        metalness: 0.44,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 0.95,
      })
    );
    body.scale.set(0.72, 0.88, 2.8);
    root.add(body);
    addLureEyes(root, 0.036, 0.015, 0.115, 0.017);

    // Translucent polycarbonate diving lip
    const lip = new THREE.Mesh(
      new THREE.BoxGeometry(0.078, 0.012, 0.11),
      new THREE.MeshPhysicalMaterial({
        color: 0xe2f5f7,
        roughness: 0.1,
        transparent: true,
        opacity: 0.62,
        clearcoat: 1.0,
      })
    );
    lip.position.set(0, -0.042, 0.19);
    lip.rotation.x = 0.56;
    root.add(lip);

    // Tiny metallic gill line + double treble hooks
    const bellyHook = buildTrebleHook(hookMat, 0.85);
    bellyHook.position.set(0, -0.052, 0.02);
    root.add(bellyHook);
    const tailHook = buildTrebleHook(hookMat, 0.82);
    tailHook.position.set(0, -0.015, -0.185);
    root.add(tailHook);
  } else if (lureId === 'jig') {
    const head = new THREE.Mesh(
      new THREE.SphereGeometry(0.074, 14, 12),
      new THREE.MeshPhysicalMaterial({
        color: 0x3b2a1e,
        roughness: 0.24,
        metalness: 0.55,
        clearcoat: 0.85,
      })
    );
    head.scale.set(0.92, 1.0, 1.18);
    head.position.z = 0.07;
    root.add(head);
    addLureEyes(root, 0.056, 0.016, 0.105, 0.018);

    // Brass collar band tying a lush layered silicone skirt
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.028, 10), brassMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.z = 0.005;
    root.add(collar);

    const skirtRed = new THREE.MeshStandardMaterial({ color: 0xb82e24, roughness: 0.72 });
    const skirtGold = new THREE.MeshStandardMaterial({ color: 0xe6b436, roughness: 0.55 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const mat = i % 3 === 0 ? skirtGold : skirtRed;
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.013, 0.24 + (i % 2) * 0.04), mat);
      strand.position.set(Math.cos(a) * 0.048, Math.sin(a) * 0.048, -0.1);
      strand.rotation.set(Math.sin(a) * 0.26, Math.cos(a) * 0.26, 0);
      root.add(strand);
    }

    const jigHook = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 6, 12, Math.PI * 1.15), hookMat);
    jigHook.position.set(0, -0.02, -0.06);
    jigHook.rotation.set(0, Math.PI / 2, Math.PI * 0.9);
    root.add(jigHook);
  } else {
    // Colher Metálica — gleaming curved fluted silver spoon with painted red stripe & feather treble!
    const spoonGroup = new THREE.Group();
    const spoon = new THREE.Mesh(
      new THREE.SphereGeometry(0.075, 14, 12),
      new THREE.MeshPhysicalMaterial({
        map: getLurePaintTexture('colher'),
        color: 0xeef5fa,
        roughness: 0.08,
        metalness: 0.96,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        envMapIntensity: 1.2,
      })
    );
    spoon.scale.set(0.76, 0.16, 2.15);
    spoonGroup.add(spoon);

    const flashStripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.026, 0.22),
      new THREE.MeshStandardMaterial({ color: 0xd93026, roughness: 0.22, metalness: 0.25 })
    );
    flashStripe.position.set(0, 0.008, -0.01);
    spoonGroup.add(flashStripe);

    const tailFeather = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, 0.11, 6),
      new THREE.MeshStandardMaterial({ color: 0xe03a26, roughness: 0.85 })
    );
    tailFeather.rotation.x = -Math.PI / 2;
    tailFeather.position.set(0, 0, -0.21);
    spoonGroup.add(tailFeather);

    const rearHook = buildTrebleHook(hookMat, 0.88);
    rearHook.position.set(0, -0.012, -0.17);
    spoonGroup.add(rearHook);

    root.add(spoonGroup);
    spinPart = spoonGroup;
  }

  return { root, spinPart };
}

export interface NaturalBaitRig {
  root: THREE.Group;
  baitId: NaturalBaitId;
  wormSegments?: THREE.Group[];
  fishTail?: THREE.Object3D;
}

/** Builds detailed 3D natural bait hanging directly on a curved silver fishhook! */
export function buildNaturalBaitModel(baitId: NaturalBaitId): NaturalBaitRig {
  const root = new THREE.Group();
  const hookMat = new THREE.MeshStandardMaterial({ color: 0xd9e0e5, roughness: 0.18, metalness: 0.94 });

  // Classic curved silver J-hook hanging right from line knot at (0, 0, 0)
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.0038, 0.0038, 0.078, 6), hookMat);
  shank.position.set(0, -0.039, 0);
  root.add(shank);
  const eye = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0025, 5, 8), hookMat);
  eye.position.set(0, 0, 0);
  root.add(eye);
  const bend = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0036, 5, 10, Math.PI * 1.15), hookMat);
  bend.position.set(0.024, -0.078, 0);
  bend.rotation.z = Math.PI * 0.92;
  root.add(bend);

  const rig: NaturalBaitRig = { root, baitId };

  if (baitId === 'minhoca') {
    // Segmented glistening pink-brown earthworm that actively wriggles & curls on the hook!
    const wormMat = new THREE.MeshPhysicalMaterial({
      color: 0xc96b62,
      roughness: 0.22,
      clearcoat: 0.85,
      clearcoatRoughness: 0.18,
    });
    const bandMat = new THREE.MeshPhysicalMaterial({
      color: 0xdf9884,
      roughness: 0.24,
      clearcoat: 0.8,
    });
    const segments: THREE.Group[] = [];
    let parent: THREE.Object3D = root;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      if (i === 0) {
        seg.position.set(0.008, -0.088, 0);
      } else {
        seg.position.set(0, -0.034, 0);
      }
      const r = i === 0 ? 0.015 : i === 5 ? 0.009 : 0.0135 + (i === 2 ? 0.003 : 0);
      const mesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(r, 0.024, 5, 8),
        i === 2 ? bandMat : wormMat
      );
      mesh.position.y = -0.016;
      seg.add(mesh);
      parent.add(seg);
      segments.push(seg);
      parent = seg;
    }
    rig.wormSegments = segments;
  } else if (baitId === 'fruta') {
    // Golden-amber Amazonian fruit dough ball with tiny dark seeds
    const dough = new THREE.Mesh(
      new THREE.SphereGeometry(0.044, 12, 10),
      new THREE.MeshStandardMaterial({ color: 0xe3a83c, roughness: 0.72 })
    );
    dough.position.set(0.014, -0.095, 0);
    dough.scale.set(1.06, 0.94, 1.0);
    root.add(dough);
    const seedMat = new THREE.MeshStandardMaterial({ color: 0x5c361a, roughness: 0.8 });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const seed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 5, 5), seedMat);
      seed.position.set(
        0.014 + Math.cos(a) * 0.04,
        -0.095 + Math.sin(a * 2) * 0.022,
        Math.sin(a) * 0.04
      );
      root.add(seed);
    }
  } else if (baitId === 'carne') {
    // Glistening marbled raw red meat chunk
    const meat = new THREE.Mesh(
      new THREE.BoxGeometry(0.068, 0.058, 0.052),
      new THREE.MeshPhysicalMaterial({
        color: 0xa62626,
        roughness: 0.25,
        clearcoat: 0.75,
        clearcoatRoughness: 0.16,
      })
    );
    meat.position.set(0.015, -0.098, 0);
    meat.rotation.set(0.25, 0.4, 0.18);
    root.add(meat);
    const fat = new THREE.Mesh(
      new THREE.BoxGeometry(0.056, 0.016, 0.056),
      new THREE.MeshStandardMaterial({ color: 0xf2dfd6, roughness: 0.42 })
    );
    fat.position.set(0.015, -0.082, 0);
    fat.rotation.set(0.25, 0.4, 0.18);
    root.add(fat);
  } else if (baitId === 'figado') {
    // Glossy dark burgundy chicken liver lobes
    const livMat = new THREE.MeshPhysicalMaterial({
      color: 0x5c1a1e,
      roughness: 0.18,
      clearcoat: 0.92,
      clearcoatRoughness: 0.12,
    });
    const lobe1 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), livMat);
    lobe1.scale.set(1.25, 0.82, 0.9);
    lobe1.position.set(0.012, -0.092, 0);
    root.add(lobe1);
    const lobe2 = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), livMat);
    lobe2.scale.set(0.95, 1.15, 0.85);
    lobe2.position.set(0.032, -0.118, 0.014);
    root.add(lobe2);
  } else {
    // Live silver baitfish (Peixe-Vivo / Lambari) actively flickering its tail!
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 12, 10),
      new THREE.MeshPhysicalMaterial({
        color: 0xdce6e8,
        roughness: 0.16,
        metalness: 0.48,
        clearcoat: 0.8,
      })
    );
    body.scale.set(0.62, 0.85, 2.55);
    body.position.set(0.015, -0.098, 0);
    root.add(body);

    const back = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b5954, roughness: 0.35 })
    );
    back.scale.set(0.55, 0.52, 2.2);
    back.position.set(0.015, -0.084, 0);
    root.add(back);

    const eyeGeo = new THREE.SphereGeometry(0.008, 6, 6);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111214 });
    [-1, 1].forEach((s) => {
      const e = new THREE.Mesh(eyeGeo, eyeMat);
      e.position.set(0.015 + s * 0.017, -0.093, 0.052);
      root.add(e);
    });

    const tailPivot = new THREE.Group();
    tailPivot.position.set(0.015, -0.098, -0.075);
    const tail = new THREE.Mesh(
      new THREE.ConeGeometry(0.024, 0.048, 4),
      new THREE.MeshStandardMaterial({ color: 0xbac7cc, roughness: 0.35 })
    );
    tail.rotation.x = Math.PI / 2;
    tail.scale.set(0.32, 1.0, 1.25);
    tail.position.z = -0.022;
    tailPivot.add(tail);
    root.add(tailPivot);
    rig.fishTail = tailPivot;
  }

  return rig;
}

export function animateNaturalBait(rig: NaturalBaitRig, elapsed: number, motionBoost = 0): void {
  if (rig.wormSegments) {
    // Organic squirming earthworm wave cascading down all 6 segments!
    const speed = 5.4 + motionBoost * 3.8;
    const amp = 0.28 + Math.min(0.28, motionBoost * 0.22);
    for (let i = 0; i < rig.wormSegments.length; i++) {
      const seg = rig.wormSegments[i];
      const phase = elapsed * speed - i * 0.85;
      seg.rotation.z = Math.sin(phase) * (amp + i * 0.06);
      seg.rotation.x = Math.cos(phase * 0.78 + i * 0.4) * (amp * 0.75 + i * 0.04);
    }
  } else if (rig.fishTail) {
    // Lively fluttering baitfish tail!
    const speed = 9.5 + motionBoost * 7.0;
    rig.fishTail.rotation.y = Math.sin(elapsed * speed) * 0.55;
    rig.root.rotation.z = Math.sin(elapsed * 2.8) * 0.08;
  }
}

/** Realistic First-Person Hands & Forearms Rig (attached to camera space!) */
export interface FirstPersonArmsRig {
  root: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  rodMount: THREE.Object3D;
  inspectMount: THREE.Object3D;
  bogaGrip: THREE.Group;
  landingNet: THREE.Group;
  skinMat: THREE.MeshStandardMaterial;
  sleeveMat: THREE.MeshStandardMaterial;
}

export function buildBogaGrip(): THREE.Group {
  const g = new THREE.Group();
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc8d0d6, roughness: 0.22, metalness: 0.9 });
  const gripMat = new THREE.MeshStandardMaterial({ color: 0x1e2124, roughness: 0.85 });

  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.34, 12), steelMat);
  tube.rotation.x = Math.PI / 2;
  g.add(tube);

  const rubber = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.028, 0.14, 12), gripMat);
  rubber.rotation.x = Math.PI / 2;
  rubber.position.z = -0.1;
  g.add(rubber);

  const trigger = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.018, 0.04), steelMat);
  trigger.position.set(0, -0.028, 0.03);
  g.add(trigger);

  // Jaws clamping fish mouth
  const jawTop = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.095), steelMat);
  jawTop.position.set(0, 0.018, 0.2);
  jawTop.rotation.x = 0.22;
  g.add(jawTop);
  const jawBot = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.018, 0.095), steelMat);
  jawBot.position.set(0, -0.018, 0.2);
  jawBot.rotation.x = -0.22;
  g.add(jawBot);

  return g;
}

export function buildLandingNet(): THREE.Group {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x6b4f32, roughness: 0.72 });
  const aluMat = new THREE.MeshStandardMaterial({ color: 0x8f989e, roughness: 0.35, metalness: 0.75 });
  const netMat = new THREE.MeshStandardMaterial({
    color: 0x2f4734,
    roughness: 0.9,
    wireframe: true,
    transparent: true,
    opacity: 0.78,
  });

  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.95, 10), poleMat);
  handle.rotation.x = Math.PI / 2;
  handle.position.set(0, 0, -0.52);
  g.add(handle);

  const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.02, 8, 22), aluMat);
  hoop.scale.set(0.95, 1.25, 1);
  hoop.rotation.x = Math.PI / 2;
  hoop.position.set(0, 0, 0.42);
  g.add(hoop);

  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.44, 14, 10, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5), netMat);
  bag.scale.set(0.94, 0.92, 1.24);
  bag.position.set(0, -0.02, 0.42);
  g.add(bag);

  return g;
}

export function buildFirstPersonArmsRig(): FirstPersonArmsRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd6a37c, roughness: 0.65 });
  const sleeveMat = new THREE.MeshStandardMaterial({ color: 0xe6decb, roughness: 0.82 });
  const watchMat = new THREE.MeshStandardMaterial({ color: 0x2f2822, roughness: 0.45, metalness: 0.4 });

  // Right arm holding fishing rod grip
  const rightArm = new THREE.Group();
  rightArm.position.set(0.34, -0.34, -0.44);
  rightArm.rotation.set(0.06, 0.1, 0);
  root.add(rightArm);

  const rForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.058, 0.42, 12), skinMat);
  rForearm.rotation.x = Math.PI / 2;
  rForearm.position.set(0, -0.04, 0.16);
  rightArm.add(rForearm);

  const rSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.24, 12), sleeveMat);
  rSleeve.rotation.x = Math.PI / 2;
  rSleeve.position.set(0, -0.04, 0.36);
  rightArm.add(rSleeve);

  const rHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.085, 0.11), skinMat);
  rHand.position.set(0, -0.02, -0.05);
  rightArm.add(rHand);

  // Rod mount angled naturally forward over the water so FULL rod up to orange tip stays visible!
  const rodMount = new THREE.Object3D();
  rodMount.position.set(-0.02, -0.05, -0.05);
  rodMount.rotation.set(-1.26, 0.1, 0.06);
  rightArm.add(rodMount);

  // Left arm turning reel / holding Boga Grip
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.18, -0.44, -0.52);
  leftArm.rotation.set(0.28, -0.42, 0);
  root.add(leftArm);

  const lForearm = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.056, 0.42, 12), skinMat);
  lForearm.rotation.x = Math.PI / 2;
  lForearm.position.set(0, -0.04, 0.16);
  leftArm.add(lForearm);

  const watch = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.049, 0.032, 12), watchMat);
  watch.rotation.x = Math.PI / 2;
  watch.position.set(0, -0.04, 0.05);
  leftArm.add(watch);

  const lSleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.064, 0.072, 0.24, 12), sleeveMat);
  lSleeve.rotation.x = Math.PI / 2;
  lSleeve.position.set(0, -0.04, 0.36);
  leftArm.add(lSleeve);

  const lHand = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.085, 0.11), skinMat);
  lHand.position.set(0, -0.02, -0.05);
  leftArm.add(lHand);

  // Catch inspection mount (centered cleanly in front of player's eyes!)
  const inspectMount = new THREE.Object3D();
  inspectMount.position.set(0, -0.04, -1.25);
  root.add(inspectMount);

  const bogaGrip = buildBogaGrip();
  bogaGrip.visible = false;
  root.add(bogaGrip);

  const landingNet = buildLandingNet();
  landingNet.visible = false;
  root.add(landingNet);

  return { root, rightArm, leftArm, rodMount, inspectMount, bogaGrip, landingNet, skinMat, sleeveMat };
}

/** Friendly handcrafted NPC "Seu Zé" standing inside the Lojinha */
export interface SeuZeRig {
  root: THREE.Group;
  head: THREE.Object3D;
  rightArm: THREE.Object3D;
}

export function buildSeuZeNpc(): SeuZeRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc9926b, roughness: 0.72 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.85 });
  const apronMat = new THREE.MeshStandardMaterial({ color: 0x3b593c, roughness: 0.88 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0xc8a35a, roughness: 0.9 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x9b958c, roughness: 0.9 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.74, 0.36), shirtMat);
  torso.position.y = 1.25;
  torso.castShadow = true;
  root.add(torso);

  const apron = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.39), apronMat);
  apron.position.y = 1.15;
  root.add(apron);

  const legs = new THREE.Mesh(
    new THREE.BoxGeometry(0.5, 0.88, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x38322a, roughness: 0.9 })
  );
  legs.position.y = 0.44;
  root.add(legs);

  const head = new THREE.Group();
  head.position.set(0, 1.82, 0);
  root.add(head);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.add(face);

  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.07), hairMat);
  mustache.position.set(0, -0.07, 0.21);
  head.add(mustache);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x181410, roughness: 0.2 });
  [-0.09, 0.09].forEach((ex) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    e.position.set(ex, 0.06, 0.21);
    head.add(e);
  });

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.54, 0.05, 16), hatMat);
  brim.position.y = 0.22;
  head.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.28, 0.22, 14), hatMat);
  crown.position.y = 0.34;
  head.add(crown);

  const armGeo = new THREE.BoxGeometry(0.2, 0.58, 0.2);
  armGeo.translate(0, -0.22, 0);

  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.42, 1.48, 0);
  leftArm.rotation.x = -0.3;
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.42, 1.48, 0);
  const raMesh = new THREE.Mesh(armGeo, shirtMat);
  rightArm.add(raMesh);
  root.add(rightArm);

  return { root, head, rightArm };
}

/** Friendly handcrafted quest NPC "Seu Jão" standing on the river cabin porch */
export function buildSeuJaoNpc(): SeuZeRig {
  const root = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xb97c54, roughness: 0.76 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0x8f3926, roughness: 0.84 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x4b3b2a, roughness: 0.88 });
  const hatMat = new THREE.MeshStandardMaterial({ color: 0x2f2a24, roughness: 0.9 });
  const bandMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.65 });
  const beardMat = new THREE.MeshStandardMaterial({ color: 0xc2bcb2, roughness: 0.92 });

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.76, 0.36), shirtMat);
  torso.position.y = 1.25;
  torso.castShadow = true;
  root.add(torso);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.64, 0.4), vestMat);
  vest.position.y = 1.22;
  root.add(vest);

  const legs = new THREE.Mesh(
    new THREE.BoxGeometry(0.52, 0.88, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x2d3a46, roughness: 0.9 })
  );
  legs.position.y = 0.44;
  root.add(legs);

  const head = new THREE.Group();
  head.position.set(0, 1.84, 0);
  root.add(head);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), skinMat);
  head.add(face);

  // Classic river-guide gray beard
  const beard = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.16, 0.12), beardMat);
  beard.position.set(0, -0.14, 0.19);
  head.add(beard);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x181410, roughness: 0.2 });
  [-0.09, 0.09].forEach((ex) => {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeMat);
    e.position.set(ex, 0.06, 0.21);
    head.add(e);
  });

  // Wide dark expedition hat with golden band
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.05, 14), hatMat);
  brim.position.y = 0.22;
  head.add(brim);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.24, 12), hatMat);
  crown.position.y = 0.35;
  head.add(crown);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.305, 0.055, 12), bandMat);
  band.position.y = 0.27;
  head.add(band);

  const armGeo = new THREE.BoxGeometry(0.2, 0.58, 0.2);
  armGeo.translate(0, -0.22, 0);

  const leftArm = new THREE.Mesh(armGeo, shirtMat);
  leftArm.position.set(-0.44, 1.48, 0);
  leftArm.rotation.x = -0.35;
  root.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.44, 1.48, 0);
  const raMesh = new THREE.Mesh(armGeo, shirtMat);
  rightArm.add(raMesh);
  root.add(rightArm);

  return { root, head, rightArm };
}

export interface BoatRig {
  root: THREE.Group;
  propeller: THREE.Object3D | null;
  paddle: THREE.Object3D | null;
  seatPosition: THREE.Vector3;
  boatId: BoatId;
}

export function buildBoatModel(boatId: BoatId, maxAniso = 4): BoatRig {
  const root = new THREE.Group();
  let propeller: THREE.Object3D | null = null;
  let paddle: THREE.Object3D | null = null;

  if (boatId === 'canoa') {
    const woodMat = new THREE.MeshStandardMaterial({
      map: getWoodPlankTexture('dock', maxAniso),
      roughness: 0.78,
      side: THREE.DoubleSide,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      map: getWoodPlankTexture('dark', maxAniso),
      roughness: 0.85,
    });

    const shape = new THREE.Shape();
    shape.moveTo(0, 2.55);
    shape.quadraticCurveTo(0.82, 1.3, 0.78, 0);
    shape.quadraticCurveTo(0.82, -1.45, 0.36, -2.3);
    shape.lineTo(-0.36, -2.3);
    shape.quadraticCurveTo(-0.82, -1.45, -0.78, 0);
    shape.quadraticCurveTo(-0.82, 1.3, 0, 2.55);

    const floorGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03 });
    floorGeo.rotateX(Math.PI / 2);
    const floor = new THREE.Mesh(floorGeo, darkMat);
    floor.position.y = 0.08;
    floor.receiveShadow = true;
    root.add(floor);

    const wallPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const sx = Math.sin(a) * 0.78;
      const sz = Math.cos(a) * 2.4;
      const pinchedX = sx * (1 - 0.35 * Math.pow(Math.abs(Math.cos(a)), 2));
      wallPts.push(new THREE.Vector3(pinchedX, 0.42 + Math.pow(Math.abs(Math.cos(a)), 3) * 0.18, sz));
    }
    const gunwale = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(wallPts, true), 40, 0.12, 8, true), woodMat);
    root.add(gunwale);

    const sideShell = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.62, 0.56, 20, 1, true), woodMat);
    sideShell.scale.set(0.95, 1, 2.85);
    sideShell.position.y = 0.22;
    root.add(sideShell);

    [-1.1, 0.05, 1.15].forEach((bz) => {
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 0.32), woodMat);
      bench.position.set(0, 0.34, bz);
      root.add(bench);
    });

    const padGroup = new THREE.Group();
    padGroup.position.set(0.58, 0.48, -0.3);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.4, 8), darkMat);
    shaft.rotation.z = 0.35;
    padGroup.add(shaft);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.42, 0.03), woodMat);
    blade.position.set(0.28, -0.58, 0);
    blade.rotation.z = 0.35;
    padGroup.add(blade);
    root.add(padGroup);
    paddle = padGroup;

    return { root, propeller: null, paddle, seatPosition: new THREE.Vector3(0, 0.58, -0.35), boatId };
  }

  const aluMat = new THREE.MeshStandardMaterial({
    color: 0xbac3c9,
    roughness: 0.32,
    metalness: 0.78,
    side: THREE.DoubleSide,
  });
  const trimBlue = new THREE.MeshStandardMaterial({ color: 0x1e4c63, roughness: 0.42, metalness: 0.35 });
  const deckWood = new THREE.MeshStandardMaterial({ map: getWoodPlankTexture('cabin', maxAniso), roughness: 0.72 });
  const motorMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.3, metalness: 0.65 });

  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, 3.0);
  hullShape.quadraticCurveTo(0.95, 1.5, 0.98, -0.2);
  hullShape.lineTo(0.94, -2.5);
  hullShape.lineTo(-0.94, -2.5);
  hullShape.lineTo(-0.98, -0.2);
  hullShape.quadraticCurveTo(-0.95, 1.5, 0, 3.0);

  const hullFloor = new THREE.Mesh(
    new THREE.ExtrudeGeometry(hullShape, { depth: 0.16, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.03 }),
    aluMat
  );
  hullFloor.rotation.x = Math.PI / 2;
  hullFloor.position.y = 0.08;
  root.add(hullFloor);

  const walls = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 0.88, 0.68, 20, 1, true), aluMat);
  walls.scale.set(0.96, 1, 2.75);
  walls.position.y = 0.34;
  root.add(walls);

  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 1.0, 0.22, 20, 1, true), trimBlue);
  stripe.scale.set(0.965, 1, 2.76);
  stripe.position.y = 0.56;
  root.add(stripe);

  const transom = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.72, 0.12), trimBlue);
  transom.position.set(0, 0.36, -2.42);
  root.add(transom);

  const bowDeck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.08, 1.25), deckWood);
  bowDeck.position.set(0, 0.54, 1.45);
  root.add(bowDeck);

  [-1.3, -0.05].forEach((bz) => {
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.08, 0.42), deckWood);
    bench.position.set(0, 0.42, bz);
    root.add(bench);
  });

  [-0.95, 0.95].forEach((sx) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 3.6, 8), aluMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(sx, 0.74, -0.25);
    root.add(rail);
  });

  const motor = new THREE.Group();
  motor.position.set(0, 0.62, -2.56);
  root.add(motor);
  const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.62), motorMat);
  cowl.position.set(0, 0.38, -0.08);
  motor.add(cowl);
  const cowlStripe = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.08, 0.6),
    new THREE.MeshStandardMaterial({ color: 0xc93f2a, roughness: 0.35, metalness: 0.4 })
  );
  cowlStripe.position.set(0, 0.42, -0.08);
  motor.add(cowlStripe);
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.82, 0.24), motorMat);
  leg.position.set(0, -0.22, -0.1);
  motor.add(leg);
  const tiller = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 8), motorMat);
  tiller.rotation.x = Math.PI / 2 - 0.18;
  tiller.position.set(-0.22, 0.28, 0.36);
  motor.add(tiller);

  const propPivot = new THREE.Group();
  propPivot.position.set(0, -0.58, -0.26);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.04, 0.12, 8), aluMat);
  hub.rotation.x = Math.PI / 2;
  propPivot.add(hub);
  for (let b = 0; b < 3; b++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.014), aluMat);
    const ang = (b / 3) * Math.PI * 2;
    blade.position.set(Math.sin(ang) * 0.11, Math.cos(ang) * 0.11, 0);
    blade.rotation.z = -ang;
    blade.rotation.y = 0.35;
    propPivot.add(blade);
  }
  motor.add(propPivot);
  propeller = propPivot;

  return { root, propeller, paddle: null, seatPosition: new THREE.Vector3(0, 0.72, 0.15), boatId };
}
