import * as THREE from 'three';
import { RemotePlayerData } from '../multiplayer';

export interface RemotePlayerRig {
  id: string;
  root: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  rightArm: THREE.Group;
  rodGroup: THREE.Group;
  rodTip: THREE.Object3D;
  line: THREE.Line;
  linePositions: Float32Array;
  labelSprite: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  targetPos: THREE.Vector3;
  targetYaw: number;
  bobberPos: THREE.Vector3;
  phase: string;
  rodId: string | null;
  sitting: boolean;
  inBoat: boolean;
  walkCycle: number;
  dispose: () => void;
}

function makeNameTagTexture(name: string, level: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 56);

  ctx.fillStyle = 'rgba(20, 14, 9, 0.78)';
  ctx.strokeStyle = 'rgba(184, 140, 68, 0.8)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(10, 8, 236, 40, 12);
  ctx.fill();
  ctx.stroke();

  ctx.font = 'bold 21px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const shortName = name.length > 14 ? `${name.slice(0, 13)}…` : name;
  ctx.fillStyle = '#faf2e1';
  ctx.fillText(`${shortName} · Nv.${level}`, 128, 28);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function buildRemotePlayerRig(data: RemotePlayerData): RemotePlayerRig {
  const root = new THREE.Group();
  // Feet at y = 0 in local space
  const skinMat = new THREE.MeshStandardMaterial({ color: data.skin.skinTone, roughness: 0.68 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: data.skin.shirtColor, roughness: 0.84 });
  const shortsMat = new THREE.MeshStandardMaterial({ color: data.skin.shortsColor, roughness: 0.88 });
  const hairMat = new THREE.MeshStandardMaterial({ color: data.skin.hairColor, roughness: 0.9 });
  const hatMat = new THREE.MeshStandardMaterial({ color: data.skin.hatColor, roughness: 0.86 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x35251a, roughness: 0.9 });

  const legGeo = new THREE.BoxGeometry(0.18, 0.56, 0.2);
  legGeo.translate(0, -0.26, 0);
  const leftLeg = new THREE.Mesh(legGeo, shortsMat);
  leftLeg.position.set(-0.14, 0.86, 0);
  root.add(leftLeg);
  const lCalf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.34, 0.16), skinMat);
  lCalf.position.set(0, -0.62, 0);
  leftLeg.add(lCalf);
  const lBoot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.25), bootMat);
  lBoot.position.set(0, -0.8, 0.04);
  leftLeg.add(lBoot);

  const rightLeg = new THREE.Mesh(legGeo, shortsMat);
  rightLeg.position.set(0.14, 0.86, 0);
  root.add(rightLeg);
  const rCalf = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.34, 0.16), skinMat);
  rCalf.position.set(0, -0.62, 0);
  rightLeg.add(rCalf);
  const rBoot = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.12, 0.25), bootMat);
  rBoot.position.set(0, -0.8, 0.04);
  rightLeg.add(rBoot);

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.66, 0.3), shirtMat);
  torso.position.y = 1.18;
  torso.castShadow = false;
  root.add(torso);

  // Head + hair + eyes/glasses + custom hat
  const head = new THREE.Group();
  head.position.set(0, 1.72, 0);
  root.add(head);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
  head.add(face);
  const hair = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.4), hairMat);
  hair.position.set(0, 0.16, -0.01);
  head.add(hair);

  if (data.skin.glasses) {
    const gMat = new THREE.MeshStandardMaterial({ color: 0x16191c, roughness: 0.2, metalness: 0.45 });
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.05), gMat);
    bar.position.set(0, 0.04, 0.19);
    head.add(bar);
  } else {
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x181410 });
    [-0.08, 0.08].forEach((ex) => {
      const e = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.04), eyeMat);
      e.position.set(ex, 0.04, 0.19);
      head.add(e);
    });
  }

  if (data.skin.hatStyle === 'palha') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.48, 0.04, 12), hatMat);
    brim.position.y = 0.2;
    head.add(brim);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.19, 10), hatMat);
    crown.position.y = 0.3;
    head.add(crown);
  } else if (data.skin.hatStyle === 'bone') {
    const dome = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.4), hatMat);
    dome.position.set(0, 0.22, 0);
    head.add(dome);
    const bill = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.26), hatMat);
    bill.position.set(0, 0.16, 0.26);
    head.add(bill);
  } else if (data.skin.hatStyle === 'pescador') {
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.06, 10), hatMat);
    brim.position.y = 0.2;
    head.add(brim);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.16, 10), hatMat);
    top.position.y = 0.29;
    head.add(top);
  }

  // Left arm
  const armGeo = new THREE.BoxGeometry(0.15, 0.52, 0.16);
  armGeo.translate(0, -0.2, 0);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.36, 1.42, 0);
  leftArm.rotation.x = -0.15;
  root.add(leftArm);
  const lSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.19), shirtMat);
  lSleeve.position.set(0, -0.06, 0);
  leftArm.add(lSleeve);

  // Right arm holding compact fishing rod
  const rightArm = new THREE.Group();
  rightArm.position.set(0.36, 1.42, 0);
  rightArm.rotation.x = -0.62;
  const rArmMesh = new THREE.Mesh(armGeo, skinMat);
  rightArm.add(rArmMesh);
  const rSleeve = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.2, 0.19), shirtMat);
  rSleeve.position.set(0, -0.06, 0);
  rightArm.add(rSleeve);
  root.add(rightArm);

  const rodGroup = new THREE.Group();
  rodGroup.position.set(0, -0.44, 0.08);
  rodGroup.rotation.x = Math.PI * 0.58;
  const rodShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.028, 2.25, 6),
    new THREE.MeshStandardMaterial({ color: 0xccb072, roughness: 0.45 })
  );
  rodShaft.position.y = 1.05;
  rodGroup.add(rodShaft);
  const rodTip = new THREE.Object3D();
  rodTip.position.set(0, 2.18, 0);
  rodGroup.add(rodTip);
  rodGroup.visible = Boolean(data.rodId);
  rightArm.add(rodGroup);

  // Floating name & level tag above head
  const labelTex = makeNameTagTexture(data.name, data.level);
  const labelMat = new THREE.SpriteMaterial({
    map: labelTex,
    transparent: true,
    depthTest: true,
  });
  const labelSprite = new THREE.Sprite(labelMat);
  labelSprite.position.set(0, 2.48, 0);
  labelSprite.scale.set(1.9, 0.42, 1);
  root.add(labelSprite);

  // World-space taut fishing line from remote player's rod tip to their bobber
  const linePositions = new Float32Array(6);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xf4f8f0, transparent: true, opacity: 0.72 });
  const line = new THREE.Line(lineGeo, lineMat);
  line.frustumCulled = false;
  line.visible = false;

  root.position.set(data.x, data.y - 0.05, data.z);
  root.rotation.y = data.yaw;

  const dispose = () => {
    labelTex.dispose();
    labelMat.dispose();
    lineGeo.dispose();
    lineMat.dispose();
    skinMat.dispose();
    shirtMat.dispose();
    shortsMat.dispose();
    hairMat.dispose();
    hatMat.dispose();
    bootMat.dispose();
  };

  return {
    id: data.id,
    root,
    leftLeg,
    rightLeg,
    rightArm,
    rodGroup,
    rodTip,
    line,
    linePositions,
    labelSprite,
    labelTex,
    targetPos: new THREE.Vector3(data.x, data.y - 0.05, data.z),
    targetYaw: data.yaw,
    bobberPos: new THREE.Vector3(data.bx, data.by, data.bz),
    phase: data.phase,
    rodId: data.rodId,
    sitting: data.sitting,
    inBoat: data.inBoat,
    walkCycle: 0,
    dispose,
  };
}
