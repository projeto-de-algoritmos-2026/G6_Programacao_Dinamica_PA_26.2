import * as THREE from 'three';
import type { SpriteType } from '@spritebreach/shared';
import { applyPS1Material } from '../PS1Renderer.js';
import { attachSpriteAccessories } from './spriteAccessories.js';

// ============================================================================
// FORTNITE CHAPTER 6 SPRITES TEMÁTICOS & COLLAB (9 ÁREAS DAS BACKROOMS!)
// ============================================================================

interface SpritePalette {
  gradBottom: string;
  gradMid: string;
  gradTop: string;
  sheen: string;
  emissiveHex: number;
  emissiveIntensity: number;
  limbBottomHex: number;
  armHex: number;
  emblemColor: string;
  emblemGlow: string;
  eyeColor?: string;
  hideEyes?: boolean; // quando uma máscara/visor 3D já desenha os olhos (air/liminal_gold)
  translucent?: boolean;
  opacity?: number;
}

const SPRITE_PALETTE: Record<SpriteType, SpritePalette> = {
  hazmat: {
    gradBottom: '#ca8a04',
    gradMid: '#eab308',
    gradTop: '#fde047',
    sheen: 'rgba(254, 249, 195, 0.45)',
    emissiveHex: 0xca8a04,
    emissiveIntensity: 0.28,
    limbBottomHex: 0x18181b, // botinhas pretas do traje Hazmat!
    armHex: 0x18181b, // luvinhas pretas Hazmat!
    emblemColor: '#18181b',
    emblemGlow: 'rgba(250, 204, 21, 0.5)',
  },
  neru: {
    gradBottom: '#1c1d24', // saia/base preta com barra amarela Akita Neru!
    gradMid: '#3f4250', // blusa cinza-grafite
    gradTop: '#fff7e6', // rostinho claro fofo
    sheen: 'rgba(250, 204, 21, 0.32)',
    emissiveHex: 0xeab308,
    emissiveIntensity: 0.24,
    limbBottomHex: 0x18181f,
    armHex: 0x262834, // manguinhas escuras com punho amarelo!
    emblemColor: '#facc15',
    emblemGlow: 'rgba(250, 204, 21, 0.65)',
    eyeColor: '#ca8a04',
  },
  pipe: {
    gradBottom: '#78350f',
    gradMid: '#b45309',
    gradTop: '#d97706',
    sheen: 'rgba(254, 215, 170, 0.4)',
    emissiveHex: 0xb45309,
    emissiveIntensity: 0.28,
    limbBottomHex: 0x451a03,
    armHex: 0x92400e,
    emblemColor: '#fef08a',
    emblemGlow: 'rgba(251, 146, 60, 0.55)',
  },
  water: {
    gradBottom: '#2dd4bf',
    gradMid: '#0284c7',
    gradTop: '#3b82f6',
    sheen: 'rgba(224, 247, 255, 0.55)',
    emissiveHex: 0x0ea5e9,
    emissiveIntensity: 0.34,
    limbBottomHex: 0x2dd4bf,
    armHex: 0x0284c7,
    emblemColor: '#7dd3fc',
    emblemGlow: 'rgba(125, 211, 252, 0.5)',
    translucent: true,
    opacity: 0.92,
  },
  party: {
    gradBottom: '#f59e0b',
    gradMid: '#fde047',
    gradTop: '#fef9c3',
    sheen: 'rgba(255, 240, 245, 0.55)',
    emissiveHex: 0xeab308,
    emissiveIntensity: 0.32,
    limbBottomHex: 0xf472b6,
    armHex: 0xfde047,
    emblemColor: '#ec4899',
    emblemGlow: 'rgba(236, 72, 153, 0.55)',
  },
  air: {
    // Sprite Enfermeiro ! (Level ! — Corredor Hospitalar de Emergência!)
    gradBottom: '#bae6fd',
    gradMid: '#f1f5f9',
    gradTop: '#ffffff',
    sheen: 'rgba(255, 255, 255, 0.72)',
    emissiveHex: 0xf1f5f9,
    emissiveIntensity: 0.28,
    limbBottomHex: 0x93c5fd,
    armHex: 0xf8fafc,
    emblemColor: '#ef4444',
    emblemGlow: 'rgba(239, 68, 68, 0.55)',
  },
  scarecrow: {
    gradBottom: '#15803d',
    gradMid: '#65a30d',
    gradTop: '#d9b97e',
    sheen: 'rgba(254, 243, 199, 0.42)',
    emissiveHex: 0x4d7c0f,
    emissiveIntensity: 0.28,
    limbBottomHex: 0x166534,
    armHex: 0xca8a04,
    emblemColor: '#bbf7d0',
    emblemGlow: 'rgba(74, 222, 128, 0.55)',
  },
  light: {
    gradBottom: '#f59e0b',
    gradMid: '#fde047',
    gradTop: '#fef9c3',
    sheen: 'rgba(255, 253, 224, 0.65)',
    emissiveHex: 0xfacc15,
    emissiveIntensity: 0.42,
    limbBottomHex: 0xf59e0b,
    armHex: 0xfacc15,
    emblemColor: '#fef9c3',
    emblemGlow: 'rgba(254, 240, 138, 0.65)',
  },
  liminal_gold: {
    // Sprite Porteiro 188 (Level 188 — Pátio do Hotel de 1000 Janelas!)
    gradBottom: '#1c1917', // calça social escura de mensageiro
    gradMid: '#9f1239', // paletó bordô clássico de porteiro de hotel!
    gradTop: '#fff1e6', // rostinho claro fofo
    sheen: 'rgba(253, 224, 71, 0.28)',
    emissiveHex: 0xb45309,
    emissiveIntensity: 0.28,
    limbBottomHex: 0x18181b,
    armHex: 0x881337,
    emblemColor: '#fde047',
    emblemGlow: 'rgba(250, 204, 21, 0.6)',
  },
};

const bodyTexCache = new Map<SpriteType, THREE.CanvasTexture>();
const frontDecalCache = new Map<SpriteType, THREE.CanvasTexture>();

function getSpriteBodyTexture(spriteType: SpriteType): THREE.CanvasTexture {
  if (bodyTexCache.has(spriteType)) return bodyTexCache.get(spriteType)!;
  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.water;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const g = ctx.createLinearGradient(0, 96, 0, 0);
  g.addColorStop(0.0, pal.gradBottom);
  g.addColorStop(0.52, pal.gradMid);
  g.addColorStop(1.0, pal.gradTop);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 96);

  const sheenGrad = ctx.createRadialGradient(22, 24, 3, 26, 30, 36);
  sheenGrad.addColorStop(0, pal.sheen);
  sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = sheenGrad;
  ctx.fillRect(0, 0, 64, 96);

  if (spriteType === 'neru') {
    // Barra dourada brilhante na bainha da saia da Akita Neru
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 82, 64, 5);
  } else if (spriteType === 'party') {
    // Confetes coloridos de Level Fun!
    const confetti = ['#ec4899', '#38bdf8', '#a855f7', '#ef4444', '#22c55e'];
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = confetti[i % confetti.length];
      ctx.fillRect((i * 19 + 7) % 56, (i * 23 + 11) % 86, 4, 4);
    }
  } else if (spriteType === 'water') {
    ctx.fillStyle = 'rgba(224, 247, 255, 0.28)';
    for (const [bx, by, r] of [
      [16, 16, 3],
      [48, 22, 2.5],
      [38, 12, 2],
      [12, 58, 2.2],
      [52, 64, 2.8],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spriteType === 'liminal_gold') {
    // Gola e faixa dourada do uniforme de porteiro do Hotel 188
    ctx.fillStyle = '#facc15';
    ctx.fillRect(0, 74, 64, 5);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, 44, 64, 3);
  } else if (spriteType === 'light') {
    ctx.fillStyle = 'rgba(255, 255, 230, 0.32)';
    for (const [bx, by, r] of [
      [14, 20, 2],
      [50, 28, 2.2],
      [26, 12, 1.8],
      [44, 72, 2],
    ]) {
      ctx.beginPath();
      ctx.arc(bx, by, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  bodyTexCache.set(spriteType, tex);
  return tex;
}

function getSpriteFrontDecalTexture(spriteType: SpriteType): THREE.CanvasTexture {
  if (frontDecalCache.has(spriteType)) return frontDecalCache.get(spriteType)!;
  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.water;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 160);

  // 1) Rosto personalizado por tema/collab
  if (!pal.hideEyes) {
    if (spriteType === 'light') {
      // Tela CRT retrô fofa: olhinhos digitais brilhantes ^ ^ + sorriso pixelado!
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(16, 26, 96, 62);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      for (const cx of [40, 88]) {
        ctx.beginPath();
        ctx.arc(cx, 62, 11, 1.15 * Math.PI, 1.85 * Math.PI);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(64, 62, 12, 0.22 * Math.PI, 0.78 * Math.PI);
      ctx.stroke();
    } else if (spriteType === 'party') {
      // Sorriso '=)' fofo e amigável (oposto dos Partygoers malvados!)
      ctx.fillStyle = 'rgba(244, 114, 182, 0.55)';
      ctx.beginPath();
      ctx.ellipse(24, 68, 9, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(104, 68, 9, 5, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#18181b';
      for (const cx of [38, 90]) {
        ctx.beginPath();
        ctx.ellipse(cx, 54, 10, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 2.5, 50, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#18181b';
      }
      ctx.strokeStyle = '#be123c';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(64, 58, 17, 0.2 * Math.PI, 0.8 * Math.PI);
      ctx.stroke();
    } else {
      // Olhos icônicos Fortnite Sprite (grandes, brilhantes, com duplo catchlight!)
      const eyeFill = pal.eyeColor || '#07080d';
      const drawEye = (cx: number, cy: number) => {
        ctx.fillStyle = '#07080d';
        ctx.beginPath();
        ctx.ellipse(cx, cy, 13.5, 14.5, 0, 0, Math.PI * 2);
        ctx.fill();

        if (pal.eyeColor) {
          ctx.fillStyle = eyeFill;
          ctx.beginPath();
          ctx.ellipse(cx, cy + 2, 10, 10.5, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(cx - 3.6, cy - 4.2, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx + 5.2, cy - 1.2, 2.2, 0, Math.PI * 2);
        ctx.fill();
      };
      drawEye(35, 58);
      drawEye(93, 58);

      if (spriteType === 'air') {
        // Curativo em X na bochecha do Sprite Enfermeiro !
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(96, 73);
        ctx.lineTo(108, 83);
        ctx.moveTo(108, 73);
        ctx.lineTo(96, 83);
        ctx.stroke();
      } else if (spriteType === 'liminal_gold') {
        // Monóculo dourado chique no olho direito do Porteiro do Hotel 188!
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.arc(93, 58, 18, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(111, 62);
        ctx.quadraticCurveTo(116, 78, 108, 92);
        ctx.stroke();
      }
      // Olhar tsundere/entediado fofo na Akita Neru (pálpebras retas + biquinho!)
      if (spriteType === 'neru') {
        ctx.fillStyle = '#fff7e6';
        ctx.fillRect(19, 41, 32, 11);
        ctx.fillRect(77, 41, 32, 11);
        ctx.strokeStyle = '#18181b';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(21, 52);
        ctx.lineTo(49, 53);
        ctx.moveTo(79, 53);
        ctx.lineTo(107, 52);
        ctx.stroke();
        // Biquinho tsundere minimalista
        ctx.beginPath();
        ctx.moveTo(57, 69);
        ctx.quadraticCurveTo(64, 65, 71, 69);
        ctx.stroke();
      } else {
        ctx.strokeStyle = '#0a0b10';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(64, 58, 13, 0.34 * Math.PI, 0.66 * Math.PI);
        ctx.stroke();
      }
    }
  } else if (spriteType === 'air') {
    // Sorrisinho confiante abaixo do visor Dash!
    ctx.strokeStyle = '#0a0b10';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(64, 64, 12, 0.3 * Math.PI, 0.7 * Math.PI);
    ctx.stroke();
  }

  // 2) Emblema elemental / temático na barriga (y = 114)
  ctx.save();
  ctx.translate(64, 114);
  ctx.shadowColor = pal.emblemGlow;
  ctx.shadowBlur = 10;

  if (spriteType === 'water') {
    ctx.strokeStyle = pal.emblemColor;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = pal.emblemColor;
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.bezierCurveTo(12, 0, 13, 13, 0, 14);
    ctx.bezierCurveTo(-13, 13, -12, 0, 0, -14);
    ctx.fill();
  } else if (spriteType === 'air') {
    // Cruz vermelha hospitalar de emergência (Level !)
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-5.5, -13, 11, 26);
    ctx.fillRect(-13, -5.5, 26, 11);
  } else if (spriteType === 'neru') {
    // Emblema "404 / ?" da Vocaloid amarela que nem existe!
    ctx.strokeStyle = pal.emblemColor;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 2);
  } else if (spriteType === 'hazmat') {
    // Triângulo de alerta A-Sync
    ctx.strokeStyle = '#18181b';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(0, -16);
    ctx.lineTo(16, 13);
    ctx.lineTo(-16, 13);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#18181b';
    ctx.fillRect(-2.5, -6, 5, 10);
    ctx.fillRect(-2.5, 6.5, 5, 4);
  } else if (spriteType === 'pipe') {
    // Engrenagem industrial
    ctx.strokeStyle = pal.emblemColor;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
      ctx.lineTo(Math.cos(a) * 21, Math.sin(a) * 21);
      ctx.stroke();
    }
  } else if (spriteType === 'scarecrow') {
    // Folha verde dentro do círculo (estilo Earth Sprite!)
    ctx.strokeStyle = pal.emblemColor;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.ellipse(0, 0, 10, 14, 0.35, 0, Math.PI * 2);
    ctx.fill();
  } else if (spriteType === 'light' || spriteType === 'party') {
    // Estrela de 4 pontas brilhante
    ctx.strokeStyle = pal.emblemColor;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = pal.emblemColor;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const r = i % 2 === 0 ? 15 : 5.5;
      const ang = (i * Math.PI) / 4;
      const px = Math.cos(ang) * r;
      const py = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  } else {
    // Liminal Gold — Porteiro 188: placa dourada de quarto "188"!
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.roundRect(-24, -14, 48, 28, 7);
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 18px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('188', 0, 1);
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  frontDecalCache.set(spriteType, tex);
  return tex;
}

const bodyGeoCache = new Map<boolean, THREE.BufferGeometry>();

function getFortniteLoafGeometry(wavyTop: boolean): THREE.BufferGeometry {
  if (bodyGeoCache.has(wavyTop)) return bodyGeoCache.get(wavyTop)!;
  const geo = new THREE.BoxGeometry(1, 1, 1, 12, 16, 8);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  const halfW = 0.2;
  const halfH = 0.255;
  const halfD = 0.14;
  const pExp = 3.4;

  for (let i = 0; i < pos.count; i++) {
    const bx = pos.getX(i) * 2;
    const by = pos.getY(i) * 2;
    const bz = pos.getZ(i) * 2;

    const lenP = Math.pow(
      Math.pow(Math.abs(bx), pExp) +
        Math.pow(Math.abs(by), pExp) +
        Math.pow(Math.abs(bz), pExp),
      1 / pExp,
    );
    const sx = bx / Math.max(0.0001, lenP);
    const sy = by / Math.max(0.0001, lenP);
    const sz = bz / Math.max(0.0001, lenP);

    const ny = (sy + 1) * 0.5;
    const taper = THREE.MathUtils.lerp(1.06, 0.86, ny * ny);
    const x = sx * halfW * taper;
    let y = sy * halfH;
    const z = sz * halfD * THREE.MathUtils.lerp(1.04, 0.9, ny);

    if (wavyTop && ny > 0.72) {
      const topMask = (ny - 0.72) / 0.28;
      y -= Math.cos(sx * Math.PI * 1.8) * 0.024 * topMask;
    }

    pos.setXYZ(i, x, y, z);
    uv.setXY(i, (sx + 1) * 0.5, THREE.MathUtils.clamp((y + halfH) / (halfH * 2), 0, 1));
  }

  geo.computeVertexNormals();
  bodyGeoCache.set(wavyTop, geo);
  return geo;
}

let cachedCurvedFrontGeo: THREE.BufferGeometry | null = null;
function getCurvedFrontDecalGeometry(): THREE.BufferGeometry {
  if (cachedCurvedFrontGeo) return cachedCurvedFrontGeo;
  const geo = new THREE.PlaneGeometry(0.32, 0.4, 8, 10);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / 0.16;
    const ny = y / 0.2;
    const zCurve = -(nx * nx * 0.022 + ny * ny * 0.018);
    const xTaper = x * THREE.MathUtils.lerp(1.02, 0.9, (ny + 1) * 0.5);
    pos.setXYZ(i, xTaper, y, zCurve);
  }
  geo.computeVertexNormals();
  cachedCurvedFrontGeo = geo;
  return geo;
}

const sharedLegGeo = new THREE.CapsuleGeometry(0.056, 0.06, 4, 8);
const sharedArmGeo = new THREE.CapsuleGeometry(0.036, 0.048, 4, 8);

export interface SpriteRig {
  root: THREE.Group;
  update: (timeSec: number, phaseOffset?: number, isCarried?: boolean) => void;
}

export function createSpriteRig(spriteType: SpriteType): SpriteRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.water;

  const bodyMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      map: getSpriteBodyTexture(spriteType),
      emissive: pal.emissiveHex,
      emissiveIntensity: pal.emissiveIntensity,
      transparent: Boolean(pal.translucent),
      opacity: pal.opacity ?? 1.0,
    }),
  );

  // 1) Corpo pillow-loaf alto estilo Fortnite
  const bodyMesh = new THREE.Mesh(getFortniteLoafGeometry(spriteType === 'water'), bodyMat);
  bodyMesh.position.y = 0.34;
  bodyPivot.add(bodyMesh);

  // 2) Rosto + Emblema temático na barriga
  const frontDecal = new THREE.Mesh(
    getCurvedFrontDecalGeometry(),
    new THREE.MeshBasicMaterial({
      map: getSpriteFrontDecalTexture(spriteType),
      transparent: true,
      depthWrite: false,
    }),
  );
  frontDecal.position.set(0, 0.335, 0.146);
  bodyPivot.add(frontDecal);

  // 3) Duas perninhas gordinhas integradas na base
  const legMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: pal.limbBottomHex,
      emissive: pal.limbBottomHex,
      emissiveIntensity: pal.emissiveIntensity * 0.85,
      transparent: Boolean(pal.translucent),
      opacity: pal.opacity ?? 1.0,
    }),
  );
  const legL = new THREE.Mesh(sharedLegGeo, legMat);
  legL.position.set(-0.112, 0.085, 0.005);
  legL.rotation.z = 0.07;
  const legR = new THREE.Mesh(sharedLegGeo, legMat);
  legR.position.set(0.112, 0.085, 0.005);
  legR.rotation.z = -0.07;
  bodyPivot.add(legL, legR);

  // 4) Dois bracinhos curtinhos saindo das laterais inferiores
  const armMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: pal.armHex,
      emissive: pal.armHex,
      emissiveIntensity: pal.emissiveIntensity * 0.85,
      transparent: Boolean(pal.translucent),
      opacity: pal.opacity ?? 1.0,
    }),
  );
  const armL = new THREE.Mesh(sharedArmGeo, armMat);
  armL.position.set(-0.215, 0.235, 0.015);
  armL.rotation.z = 1.02;
  const armR = new THREE.Mesh(sharedArmGeo, armMat);
  armR.position.set(0.215, 0.235, 0.015);
  armR.rotation.z = -1.02;
  bodyPivot.add(armL, armR);

  // 5) Acessórios 3D temáticos / collab exclusivos de cada área!
  const updateAccessories = attachSpriteAccessories(spriteType, bodyPivot);

  return {
    root,
    update(timeSec: number, phaseOffset = 0, isCarried = false) {
      if (isCarried) {
        const t = timeSec * 4.4 + phaseOffset;
        bodyPivot.position.y = Math.sin(t) * 0.032;
        bodyPivot.rotation.z = Math.sin(t * 0.55) * 0.1;
        bodyPivot.rotation.x = Math.cos(t * 0.8) * 0.05;
        bodyPivot.scale.set(1 + Math.sin(t) * 0.03, 1 - Math.sin(t) * 0.03, 1);

        legL.rotation.x = -0.22 + Math.sin(t * 1.2) * 0.32;
        legR.rotation.x = -0.22 - Math.sin(t * 1.2) * 0.32;
        armL.rotation.z = 0.95 + Math.sin(t * 1.4) * 0.35;
        armR.rotation.z = -0.95 - Math.sin(t * 1.4) * 0.35;
      } else {
        const t = timeSec * 4.2 + phaseOffset;
        const hop = Math.abs(Math.sin(t));
        const squash = Math.max(0, 0.14 - hop * 0.24);
        bodyPivot.position.y = hop * 0.2;
        bodyPivot.scale.set(1 + squash, 1 - squash * 1.25 + hop * 0.08, 1 + squash);
        bodyPivot.rotation.z = Math.sin(t * 0.5) * 0.13;
        bodyPivot.rotation.x = hop * 0.08;

        legL.rotation.x = Math.sin(t) * 0.38;
        legR.rotation.x = -Math.sin(t) * 0.38;
        armL.rotation.z = 0.85 + Math.sin(t * 2) * 0.48;
        armR.rotation.z = -0.85 - Math.sin(t * 2) * 0.48;
      }

      updateAccessories(timeSec, phaseOffset, isCarried);
    },
  };
}
