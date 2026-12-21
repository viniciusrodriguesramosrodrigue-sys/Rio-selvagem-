import * as THREE from 'three';
import { FishId } from './types';

const textureCache = new Map<string, THREE.CanvasTexture>();

function configureColorTexture(canvas: HTMLCanvasElement, repeatX = 1, repeatY = 1, maxAniso = 4): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = maxAniso;
  tex.needsUpdate = true;
  return tex;
}

export function getWoodPlankTexture(variant: 'dock' | 'cabin' | 'dark' = 'dock', maxAniso = 4): THREE.CanvasTexture {
  const key = `wood_${variant}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  const palettes = {
    dock: { base: '#705036', grain: '#4c331e', highlight: '#8e6847', seam: '#2b1b0f' },
    cabin: { base: '#5f422b', grain: '#3f2a19', highlight: '#7a5739', seam: '#24170c' },
    dark: { base: '#432f1f', grain: '#2b1d12', highlight: '#593e29', seam: '#191009' },
  };
  const pal = palettes[variant];
  ctx.fillStyle = pal.base;
  ctx.fillRect(0, 0, 512, 512);

  const plankCount = variant === 'dock' ? 6 : 8;
  const plankH = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const y0 = p * plankH;
    // Slight tone variation per plank
    ctx.fillStyle = p % 2 === 0 ? pal.base : pal.highlight;
    ctx.globalAlpha = 0.25 + (p % 3) * 0.08;
    ctx.fillRect(0, y0, 512, plankH);

    ctx.globalAlpha = 0.35;
    for (let g = 0; g < 18; g++) {
      ctx.strokeStyle = g % 3 === 0 ? pal.highlight : pal.grain;
      ctx.lineWidth = 1 + (g % 2);
      ctx.beginPath();
      const gy = y0 + (g / 18) * plankH;
      ctx.moveTo(0, gy);
      for (let x = 0; x <= 512; x += 32) {
        ctx.lineTo(x, gy + Math.sin(x * 0.02 + p * 3.1 + g) * 2.5);
      }
      ctx.stroke();
    }

    // Subtle wood knots
    const knotX = ((p * 137 + 80) % 440) + 36;
    const knotY = y0 + plankH * 0.5;
    ctx.globalAlpha = 0.26;
    ctx.fillStyle = pal.grain;
    ctx.beginPath();
    ctx.ellipse(knotX, knotY, 14, 5, 0.1, 0, Math.PI * 2);
    ctx.fill();

    // Seam
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = pal.seam;
    ctx.fillRect(0, y0, 512, 3);

    // Nail heads (separate beginPath per dot so Canvas never connects them into triangles!)
    ctx.fillStyle = '#2b2622';
    ctx.globalAlpha = 0.72;
    const nails: Array<[number, number]> = [
      [28, y0 + plankH * 0.28],
      [28, y0 + plankH * 0.72],
      [484, y0 + plankH * 0.28],
      [484, y0 + plankH * 0.72],
    ];
    for (let n = 0; n < nails.length; n++) {
      ctx.beginPath();
      ctx.arc(nails[n][0], nails[n][1], 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  const tex = configureColorTexture(canvas, variant === 'dock' ? 2 : 1, variant === 'dock' ? 4 : 1, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getThatchRoofTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'thatch_roof';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#6f5a33';
  ctx.fillRect(0, 0, 512, 512);

  for (let row = 0; row < 28; row++) {
    const y = (row / 28) * 512;
    ctx.fillStyle = row % 2 === 0 ? '#5c4927' : '#7f673b';
    ctx.fillRect(0, y, 512, 20);
    for (let x = 0; x < 512; x += 6) {
      const shade = (Math.sin(x * 0.4 + row * 1.7) * 0.5 + 0.5);
      ctx.strokeStyle = shade > 0.5 ? '#8f7443' : '#3d2f18';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (Math.random() - 0.5) * 4, y + 22);
      ctx.stroke();
    }
  }

  const tex = configureColorTexture(canvas, 3, 2, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getGroundTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'amazon_ground';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#3c5228';
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 4200; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const r = 2 + Math.random() * 10;
    const pick = Math.random();
    if (pick < 0.35) ctx.fillStyle = 'rgba(43, 66, 27, 0.45)';
    else if (pick < 0.65) ctx.fillStyle = 'rgba(72, 92, 39, 0.4)';
    else if (pick < 0.85) ctx.fillStyle = 'rgba(89, 73, 44, 0.32)';
    else ctx.fillStyle = 'rgba(104, 128, 52, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = configureColorTexture(canvas, 14, 14, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getBambooTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'bamboo_rod';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0, '#9c8343');
  grad.addColorStop(0.45, '#ccb063');
  grad.addColorStop(0.85, '#8c7236');
  grad.addColorStop(1, '#78612b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 512);

  // Subtle vertical fibers
  ctx.strokeStyle = 'rgba(92, 69, 28, 0.25)';
  ctx.lineWidth = 1;
  for (let x = 0; x < 256; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 512);
    ctx.stroke();
  }
  // Bamboo nodal rings
  for (let y = 64; y < 512; y += 96) {
    ctx.fillStyle = '#5c461f';
    ctx.fillRect(0, y, 256, 7);
    ctx.fillStyle = '#e0c77d';
    ctx.fillRect(0, y + 7, 256, 3);
  }

  const tex = configureColorTexture(canvas, 1, 2, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getBarkTexture(maxAniso = 4): THREE.CanvasTexture {
  const key = 'bark_amazon';
  if (textureCache.has(key)) return textureCache.get(key)!;

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#4e3b2a';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 65; i++) {
    const x = Math.random() * 256;
    ctx.strokeStyle = i % 3 === 0 ? '#69523b' : '#2f2217';
    ctx.lineWidth = 2 + Math.random() * 4;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.bezierCurveTo(x + 8, 85, x - 8, 170, x + 3, 256);
    ctx.stroke();
  }

  // Moss flecks
  ctx.fillStyle = 'rgba(72, 104, 49, 0.35)';
  for (let i = 0; i < 30; i++) {
    ctx.beginPath();
    ctx.ellipse(Math.random() * 256, Math.random() * 256, 8 + Math.random() * 14, 4 + Math.random() * 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = configureColorTexture(canvas, 1, 2, maxAniso);
  textureCache.set(key, tex);
  return tex;
}

export function getFishSkinTexture(id: FishId, maxAniso = 4): THREE.CanvasTexture {
  const key = `fish_skin_${id}`;
  if (textureCache.has(key)) return textureCache.get(key)!;

  const w = 512;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // u = 0 is TAIL, u = 1 is HEAD (mapped in fishBuilder!)
  // v = 0 is BELLY (bottom), v = 1 is BACK (top) -> in canvas y=0 is top (back), y=h is bottom (belly)

  const paintScales = (alpha: number, size = 14, stroke = '#1c1814') => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.1;
    for (let row = 0; row < h / (size * 0.65); row++) {
      const y = row * size * 0.65;
      const offset = (row % 2) * (size * 0.5);
      for (let x = -size; x < w + size; x += size) {
        ctx.beginPath();
        ctx.arc(x + offset, y, size * 0.55, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      }
    }
    ctx.restore();
  };

  switch (id) {
    case 'pirarucu': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#324234');
      g.addColorStop(0.5, '#596348');
      g.addColorStop(0.82, '#c8bba0');
      g.addColorStop(1, '#e0d6bf');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Iconic glowing crimson-red rear scale wash
      const rg = ctx.createRadialGradient(w * 0.16, h * 0.55, 18, w * 0.28, h * 0.58, w * 0.42);
      rg.addColorStop(0, 'rgba(204, 43, 32, 0.92)');
      rg.addColorStop(0.6, 'rgba(179, 49, 34, 0.52)');
      rg.addColorStop(1, 'rgba(179, 49, 34, 0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);

      // Red-rimmed individual giant scales on rear 60%
      paintScales(0.38, 18, '#20261e');
      ctx.save();
      for (let i = 0; i < 65; i++) {
        const sx = Math.random() * w * 0.68;
        const sy = h * 0.22 + Math.random() * h * 0.62;
        ctx.fillStyle = sx < w * 0.42 ? 'rgba(224, 58, 36, 0.55)' : 'rgba(204, 80, 42, 0.35)';
        ctx.beginPath();
        ctx.arc(sx, sy, 6 + Math.random() * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'pirarara': {
      // Dark chocolate-olive saddle, crisp bright cream belly, vivid orange-red tail wash
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#272421');
      g.addColorStop(0.42, '#3d3730');
      g.addColorStop(0.55, '#dfd6c2');
      g.addColorStop(0.68, '#f4f0e6');
      g.addColorStop(1, '#ede8dd');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Crisp bright cream lateral band curving forward
      ctx.strokeStyle = '#f8f4ea';
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(w * 0.14, h * 0.52);
      ctx.quadraticCurveTo(w * 0.5, h * 0.44, w * 0.85, h * 0.55);
      ctx.stroke();

      // Tail orange glow
      const tg = ctx.createLinearGradient(0, 0, w * 0.28, 0);
      tg.addColorStop(0, 'rgba(224, 72, 24, 0.92)');
      tg.addColorStop(1, 'rgba(224, 72, 24, 0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, w * 0.3, h);

      // Mottled dark spots near upper back
      ctx.fillStyle = 'rgba(20, 17, 14, 0.55)';
      for (let i = 0; i < 40; i++) {
        ctx.beginPath();
        ctx.ellipse(Math.random() * w * 0.85, Math.random() * h * 0.38, 6 + Math.random() * 8, 4 + Math.random() * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'pintado': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#44484d');
      g.addColorStop(0.45, '#8d9196');
      g.addColorStop(0.75, '#cfd1d2');
      g.addColorStop(1, '#e8e7e4');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Bold iconic dark spots (pintas)
      ctx.fillStyle = '#1b1d20';
      for (let i = 0; i < 95; i++) {
        const sx = 20 + Math.random() * (w - 50);
        const sy = 14 + Math.random() * (h * 0.68);
        const rx = 5 + Math.random() * 9;
        const ry = 4 + Math.random() * 7;
        ctx.beginPath();
        ctx.ellipse(sx, sy, rx, ry, (Math.random() - 0.5) * 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'jau': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a2e1d');
      g.addColorStop(0.55, '#6b5636');
      g.addColorStop(0.85, '#b6a37a');
      g.addColorStop(1, '#c8b68c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Large irregular bronze & dark camouflage blotches
      for (let i = 0; i < 55; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(34, 26, 15, 0.58)' : 'rgba(163, 128, 69, 0.36)';
        ctx.beginPath();
        ctx.ellipse(Math.random() * w, Math.random() * h * 0.85, 14 + Math.random() * 20, 9 + Math.random() * 14, Math.random(), 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'dourado': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#966114');
      g.addColorStop(0.32, '#e2a82e');
      g.addColorStop(0.65, '#f2ca5b');
      g.addColorStop(1, '#fff0b8');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Fine longitudinal dusky scale lines
      ctx.strokeStyle = 'rgba(92, 54, 12, 0.38)';
      ctx.lineWidth = 2;
      for (let y = 18; y < h * 0.78; y += 13) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      paintScales(0.28, 12, '#7d4d0e');

      // Subtle reddish-orange tail wash
      const tg = ctx.createLinearGradient(0, 0, w * 0.22, 0);
      tg.addColorStop(0, 'rgba(196, 62, 22, 0.75)');
      tg.addColorStop(1, 'rgba(196, 62, 22, 0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, w * 0.25, h);
      break;
    }
    case 'tucunare': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#364b29');
      g.addColorStop(0.38, '#7f9937');
      g.addColorStop(0.7, '#d9b942');
      g.addColorStop(1, '#e87e2c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 3 bold vertical dark bars
      ctx.fillStyle = 'rgba(26, 33, 20, 0.85)';
      [0.34, 0.52, 0.70].forEach((pos) => {
        ctx.beginPath();
        ctx.ellipse(w * pos, h * 0.38, 18, h * 0.36, 0.06, 0, Math.PI * 2);
        ctx.fill();
      });

      // Signature black-gold eyespot (ocellus) at tail base!
      const ox = w * 0.14;
      const oy = h * 0.45;
      ctx.fillStyle = '#f2c938';
      ctx.beginPath();
      ctx.arc(ox, oy, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#141712';
      ctx.beginPath();
      ctx.arc(ox, oy, 16, 0, Math.PI * 2);
      ctx.fill();

      paintScales(0.22, 11, '#2a3620');
      break;
    }
    case 'piranha': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3c4347');
      g.addColorStop(0.42, '#7b878a');
      g.addColorStop(0.62, '#c83b27');
      g.addColorStop(1, '#9c1e16');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Metallic silver shimmer flecks
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 240, 210, 0.55)' : 'rgba(220, 232, 235, 0.42)';
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h * 0.72, 1.5 + Math.random() * 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      paintScales(0.28, 10, '#2c2f30');
      break;
    }
    case 'tambaqui': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5a634b');
      g.addColorStop(0.46, '#909878');
      g.addColorStop(0.6, '#2b2d29');
      g.addColorStop(1, '#1d1f1c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      paintScales(0.32, 14, '#292e24');

      // Subtle mottled olive patches on upper back
      ctx.fillStyle = 'rgba(42, 48, 34, 0.35)';
      for (let i = 0; i < 36; i++) {
        ctx.beginPath();
        ctx.ellipse(Math.random() * w, Math.random() * h * 0.48, 10 + Math.random() * 14, 7 + Math.random() * 10, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'matrinxa': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3e5766');
      g.addColorStop(0.38, '#a6bcc4');
      g.addColorStop(0.65, '#e2e9eb');
      g.addColorStop(1, '#f4f6f7');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Vibrant coral-orange tail & lower rear wash
      const tg = ctx.createLinearGradient(0, 0, w * 0.28, 0);
      tg.addColorStop(0, 'rgba(222, 92, 42, 0.85)');
      tg.addColorStop(1, 'rgba(222, 92, 42, 0)');
      ctx.fillStyle = tg;
      ctx.fillRect(0, 0, w * 0.32, h);

      paintScales(0.24, 11, '#586f7c');
      break;
    }
    case 'tilapia': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3e523d');
      g.addColorStop(0.5, '#738564');
      g.addColorStop(0.85, '#c7c2ab');
      g.addColorStop(1, '#dad3be');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Vertical dusky stripes
      ctx.fillStyle = 'rgba(34, 44, 32, 0.48)';
      for (let x = 52; x < w - 60; x += 48) {
        ctx.fillRect(x, 0, 18, h * 0.78);
      }
      paintScales(0.26, 13, '#2d3b2b');
      break;
    }
    case 'traira':
    case 'trairao': {
      const dark = id === 'trairao';
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, dark ? '#24291d' : '#39402b');
      g.addColorStop(0.52, dark ? '#464d36' : '#63684a');
      g.addColorStop(0.85, dark ? '#998f70' : '#bdb18b');
      g.addColorStop(1, dark ? '#a89f82' : '#ccc29e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // Camouflage chevron mottling
      ctx.fillStyle = dark ? 'rgba(20, 22, 14, 0.62)' : 'rgba(33, 36, 22, 0.52)';
      for (let i = 0; i < 60; i++) {
        const sx = Math.random() * w;
        const sy = Math.random() * h * 0.78;
        ctx.beginPath();
        ctx.ellipse(sx, sy, 12 + Math.random() * 14, 5 + Math.random() * 12, (Math.random() - 0.5) * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      paintScales(0.28, 12, '#1d2116');
      break;
    }
    case 'aruana': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#5a6e66');
      g.addColorStop(0.28, '#b8cbc6');
      g.addColorStop(0.68, '#e8eeea');
      g.addColorStop(1, '#f4f6f2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Warm pinkish-gold rim shimmer along flanks
      const rim = ctx.createLinearGradient(0, h * 0.25, 0, h * 0.65);
      rim.addColorStop(0, 'rgba(218, 148, 92, 0.28)');
      rim.addColorStop(1, 'rgba(218, 148, 92, 0)');
      ctx.fillStyle = rim;
      ctx.fillRect(0, h * 0.2, w, h * 0.5);
      paintScales(0.36, 17, '#7d928c');
      break;
    }
    case 'pacu': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3e442f');
      g.addColorStop(0.45, '#686e4c');
      g.addColorStop(0.75, '#d98a45');
      g.addColorStop(1, '#e69b4e');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      paintScales(0.28, 13, '#333827');
      break;
    }
    case 'piraiba': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#445058');
      g.addColorStop(0.5, '#73828c');
      g.addColorStop(0.78, '#cfd6d9');
      g.addColorStop(1, '#edf0ec');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Subtle leather sheen spots on back
      ctx.fillStyle = 'rgba(42, 50, 56, 0.28)';
      for (let i = 0; i < 28; i++) {
        ctx.beginPath();
        ctx.arc(Math.random() * w, Math.random() * h * 0.48, 5 + Math.random() * 10, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'cachara': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4b4e40');
      g.addColorStop(0.48, '#878772');
      g.addColorStop(0.72, '#e3dfd2');
      g.addColorStop(1, '#f2eee3');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Characteristic tiger stripes!
      ctx.strokeStyle = 'rgba(34, 34, 28, 0.78)';
      ctx.lineWidth = 10;
      for (let x = 28; x < w - 48; x += 34) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.quadraticCurveTo(x + ((x % 68) - 24) * 0.3, h * 0.38, x - 8, h * 0.68);
        ctx.stroke();
      }
      break;
    }
    case 'cachorra': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3e525c');
      g.addColorStop(0.32, '#a8bcc4');
      g.addColorStop(0.68, '#e3eaed');
      g.addColorStop(1, '#f7fafb');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Dark humeral spot behind gill
      ctx.fillStyle = 'rgba(28, 34, 38, 0.75)';
      ctx.beginPath();
      ctx.ellipse(w * 0.7, h * 0.42, 16, 22, 0.15, 0, Math.PI * 2);
      ctx.fill();
      paintScales(0.2, 9, '#5e737d');
      break;
    }
    case 'apaiari': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#1f211a');
      g.addColorStop(0.6, '#36362b');
      g.addColorStop(1, '#4a4636');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Fiery orange marbling bands
      ctx.fillStyle = 'rgba(224, 98, 34, 0.78)';
      for (let i = 0; i < 20; i++) {
        ctx.beginPath();
        ctx.ellipse(w * 0.2 + Math.random() * w * 0.62, h * 0.2 + Math.random() * h * 0.6, 10 + Math.random() * 14, 18 + Math.random() * 20, (Math.random() - 0.5) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      // Tail ocellus eye-spot!
      ctx.fillStyle = '#e87828';
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.45, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#121210';
      ctx.beginPath();
      ctx.arc(w * 0.16, h * 0.45, 14, 0, Math.PI * 2);
      ctx.fill();
      paintScales(0.22, 12, '#161712');
      break;
    }
    case 'bicuda': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3a4a3e');
      g.addColorStop(0.4, '#8e9e90');
      g.addColorStop(0.68, '#e3e8e4');
      g.addColorStop(1, '#f4f6f4');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Bold lateral olive-bronze band
      ctx.fillStyle = 'rgba(66, 74, 48, 0.55)';
      ctx.fillRect(0, h * 0.4, w, h * 0.14);
      paintScales(0.18, 9, '#556658');
      break;
    }
    case 'curimbata': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#44524f');
      g.addColorStop(0.42, '#b0bdb9');
      g.addColorStop(0.75, '#e2e6e3');
      g.addColorStop(1, '#f2f4f2');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Faint dusky bars
      ctx.fillStyle = 'rgba(60, 72, 68, 0.28)';
      for (let x = 60; x < w - 80; x += 42) {
        ctx.fillRect(x, 0, 14, h * 0.65);
      }
      paintScales(0.28, 12, '#5e6d69');
      break;
    }
    case 'pescada': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#4f626e');
      g.addColorStop(0.35, '#b6c7cf');
      g.addColorStop(0.68, '#edf2f4');
      g.addColorStop(1, '#f7f9fa');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      paintScales(0.22, 10, '#728591');
      break;
    }
    case 'jacunda': {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, '#3e442c');
      g.addColorStop(0.48, '#7d7f58');
      g.addColorStop(0.78, '#cbb989');
      g.addColorStop(1, '#d9c99c');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // Lateral dark stripe + red accent edge
      ctx.fillStyle = 'rgba(32, 30, 20, 0.72)';
      ctx.fillRect(0, h * 0.42, w, h * 0.14);
      ctx.fillStyle = 'rgba(202, 74, 42, 0.45)';
      ctx.fillRect(0, h * 0.36, w * 0.75, h * 0.06);
      paintScales(0.24, 11, '#2b301d');
      break;
    }
  }

  // Gill curve line (near head u ~ 0.73)
  ctx.strokeStyle = 'rgba(22, 18, 14, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(w * 0.79, h * 0.52, h * 0.34, Math.PI * 0.7, Math.PI * 1.32);
  ctx.stroke();

  const tex = configureColorTexture(canvas, 1, 1, maxAniso);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  textureCache.set(key, tex);
  return tex;
}
