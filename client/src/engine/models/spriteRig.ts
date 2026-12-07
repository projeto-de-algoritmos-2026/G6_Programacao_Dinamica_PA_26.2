import * as THREE from 'three';
import type { SpriteType } from '@spritebreach/shared';
import { applyPS1Material } from '../PS1Renderer.js';
import { attachSpriteAccessories } from './spriteAccessories.js';

// ============================================================================
// 14 SPRITES EXCLUSIVOS — 1 POR ZONA DAS BACKROOMS (REFEITOS DO ZERO)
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
  blushColor?: string;
  translucent?: boolean;
  opacity?: number;
}

const SPRITE_PALETTE: Record<SpriteType, SpritePalette> = {
  lobby: {
    gradBottom: '#a16207',
    gradMid: '#eab308',
    gradTop: '#fef08a',
    sheen: 'rgba(254, 249, 195, 0.5)',
    emissiveHex: 0xca8a04,
    emissiveIntensity: 0.32,
    limbBottomHex: 0x18181b,
    armHex: 0xca8a04,
    emblemColor: '#18181b',
    emblemGlow: 'rgba(253, 224, 71, 0.65)',
  },
  warehouse: {
    gradBottom: '#334155',
    gradMid: '#ea580c',
    gradTop: '#fed7aa',
    sheen: 'rgba(255, 237, 213, 0.42)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.3,
    limbBottomHex: 0x1e293b,
    armHex: 0xf97316,
    emblemColor: '#fef08a',
    emblemGlow: 'rgba(249, 115, 22, 0.6)',
  },
  kitty: {
    gradBottom: '#ec4899',
    gradMid: '#f9a8d4',
    gradTop: '#fdf2f8',
    sheen: 'rgba(255, 255, 255, 0.6)',
    emissiveHex: 0xf472b6,
    emissiveIntensity: 0.34,
    limbBottomHex: 0xf472b6,
    armHex: 0xfbcfe8,
    emblemColor: '#fef08a',
    emblemGlow: 'rgba(244, 114, 182, 0.65)',
    eyeColor: '#4c1d95',
    blushColor: 'rgba(244, 114, 182, 0.62)',
  },
  pool: {
    gradBottom: '#14b8a6',
    gradMid: '#0284c7',
    gradTop: '#7dd3fc',
    sheen: 'rgba(224, 247, 255, 0.6)',
    emissiveHex: 0x0ea5e9,
    emissiveIntensity: 0.36,
    limbBottomHex: 0x2dd4bf,
    armHex: 0x38bdf8,
    emblemColor: '#e0f2fe',
    emblemGlow: 'rgba(56, 189, 248, 0.65)',
    translucent: true,
    opacity: 0.9,
  },
  fun: {
    gradBottom: '#f59e0b',
    gradMid: '#facc15',
    gradTop: '#fef9c3',
    sheen: 'rgba(255, 245, 200, 0.55)',
    emissiveHex: 0xeab308,
    emissiveIntensity: 0.35,
    limbBottomHex: 0xec4899,
    armHex: 0xfde047,
    emblemColor: '#ec4899',
    emblemGlow: 'rgba(236, 72, 153, 0.65)',
  },
  run: {
    gradBottom: '#991b1b',
    gradMid: '#ef4444',
    gradTop: '#fee2e2',
    sheen: 'rgba(255, 255, 255, 0.58)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.36,
    limbBottomHex: 0xdc2626,
    armHex: 0xf8fafc,
    emblemColor: '#ffffff',
    emblemGlow: 'rgba(239, 68, 68, 0.72)',
  },
  motion: {
    gradBottom: '#15803d',
    gradMid: '#65a30d',
    gradTop: '#7dd3fc',
    sheen: 'rgba(255, 255, 255, 0.45)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.32,
    limbBottomHex: 0x166534,
    armHex: 0x84cc16,
    emblemColor: '#fef9c3',
    emblemGlow: 'rgba(132, 204, 22, 0.6)',
  },
  arcade: {
    gradBottom: '#3b0764',
    gradMid: '#9333ea',
    gradTop: '#f0abfc',
    sheen: 'rgba(56, 189, 248, 0.45)',
    emissiveHex: 0xa855f7,
    emissiveIntensity: 0.42,
    limbBottomHex: 0x06b6d4,
    armHex: 0xd946ef,
    emblemColor: '#22d3ee',
    emblemGlow: 'rgba(34, 211, 238, 0.75)',
    eyeColor: '#22d3ee',
  },
  window: {
    gradBottom: '#334155',
    gradMid: '#94a3b8',
    gradTop: '#f8fafc',
    sheen: 'rgba(255, 255, 255, 0.55)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.34,
    limbBottomHex: 0x475569,
    armHex: 0xcbd5e1,
    emblemColor: '#fef08a',
    emblemGlow: 'rgba(226, 232, 240, 0.75)',
    eyeColor: '#f8fafc',
  },
  office: {
    gradBottom: '#3f3f46',
    gradMid: '#d6d3d1',
    gradTop: '#f5f5f4',
    sheen: 'rgba(187, 247, 208, 0.42)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.3,
    limbBottomHex: 0x27272a,
    armHex: 0xa8a29e,
    emblemColor: '#22c55e',
    emblemGlow: 'rgba(34, 197, 94, 0.7)',
    eyeColor: '#22c55e',
  },
  hotel: {
    gradBottom: '#4c0519',
    gradMid: '#9f1239',
    gradTop: '#fde68a',
    sheen: 'rgba(253, 224, 71, 0.4)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.34,
    limbBottomHex: 0x18181b,
    armHex: 0x881337,
    emblemColor: '#fde047',
    emblemGlow: 'rgba(245, 158, 11, 0.72)',
  },
  metro: {
    gradBottom: '#1e293b',
    gradMid: '#2563eb',
    gradTop: '#93c5fd',
    sheen: 'rgba(219, 234, 254, 0.48)',
    emissiveHex: 0xffffff,
    emissiveIntensity: 0.34,
    limbBottomHex: 0x0f172a,
    armHex: 0x3b82f6,
    emblemColor: '#facc15',
    emblemGlow: 'rgba(96, 165, 250, 0.7)',
  },
  abyss: {
    gradBottom: '#042f2e',
    gradMid: '#0e7490',
    gradTop: '#22d3ee',
    sheen: 'rgba(103, 232, 249, 0.5)',
    emissiveHex: 0x06b6d4,
    emissiveIntensity: 0.44,
    limbBottomHex: 0x083344,
    armHex: 0x0891b2,
    emblemColor: '#67e8f9',
    emblemGlow: 'rgba(34, 211, 238, 0.8)',
    eyeColor: '#67e8f9',
    translucent: true,
    opacity: 0.92,
  },
  end: {
    gradBottom: '#022c22',
    gradMid: '#059669',
    gradTop: '#6ee7b7',
    sheen: 'rgba(167, 243, 208, 0.55)',
    emissiveHex: 0x10b981,
    emissiveIntensity: 0.48,
    limbBottomHex: 0x064e3b,
    armHex: 0x10b981,
    emblemColor: '#fde047',
    emblemGlow: 'rgba(52, 211, 153, 0.85)',
    eyeColor: '#fde047',
  },
  suburb: {
    gradBottom: '#0f172a',
    gradMid: '#1e3a5f',
    gradTop: '#fcd34d',
    sheen: 'rgba(254, 243, 199, 0.52)',
    emissiveHex: 0xf59e0b,
    emissiveIntensity: 0.4,
    limbBottomHex: 0x0f172a,
    armHex: 0x334155,
    emblemColor: '#fde68a',
    emblemGlow: 'rgba(251, 191, 36, 0.8)',
    eyeColor: '#fde68a',
  },
  mall: {
    gradBottom: '#5c432b',
    gradMid: '#b5946d',
    gradTop: '#f3e5c8',
    sheen: 'rgba(255, 248, 225, 0.48)',
    emissiveHex: 0xd6b68c,
    emissiveIntensity: 0.36,
    limbBottomHex: 0x4b3621,
    armHex: 0xc9a87c,
    emblemColor: '#fef3c7',
    emblemGlow: 'rgba(217, 119, 6, 0.65)',
  },
  sunroom: {
    gradBottom: '#4d7c0f',
    gradMid: '#eab308',
    gradTop: '#fef9c3',
    sheen: 'rgba(255, 252, 220, 0.62)',
    emissiveHex: 0xfacc15,
    emissiveIntensity: 0.44,
    limbBottomHex: 0x3f6212,
    armHex: 0xfde047,
    emblemColor: '#ffffff',
    emblemGlow: 'rgba(250, 204, 21, 0.85)',
  },
};

const bodyTexCache = new Map<SpriteType, THREE.CanvasTexture>();
const frontDecalCache = new Map<string, THREE.CanvasTexture>();

function getSpriteBodyTexture(spriteType: SpriteType): THREE.CanvasTexture {
  if (bodyTexCache.has(spriteType)) return bodyTexCache.get(spriteType)!;
  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.lobby;

  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 96);
  grad.addColorStop(0.0, pal.gradTop);
  grad.addColorStop(0.54, pal.gradMid);
  grad.addColorStop(1.0, pal.gradBottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 96);

  // Padrões temáticos sutis por zona (preservando o visual macio/translúcido dos Sprites do Fortnite)
  if (spriteType === 'lobby') {
    ctx.fillStyle = 'rgba(133, 77, 14, 0.11)';
    for (let x = 2; x < 64; x += 8) ctx.fillRect(x, 0, 2, 96);
  } else if (spriteType === 'warehouse') {
    ctx.fillStyle = 'rgba(24, 24, 27, 0.45)';
    ctx.fillRect(0, 76, 64, 10);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.72)';
    for (let x = -12; x < 76; x += 14) {
      ctx.beginPath();
      ctx.moveTo(x, 86);
      ctx.lineTo(x + 5, 86);
      ctx.lineTo(x + 10, 76);
      ctx.lineTo(x + 5, 76);
      ctx.closePath();
      ctx.fill();
    }
  } else if (spriteType === 'kitty') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.32)';
    for (let i = 0; i < 8; i++) {
      ctx.beginPath();
      ctx.arc((i * 17 + 8) % 58 + 3, 22 + (i % 4) * 18, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spriteType === 'pool') {
    // Cáusticas suaves de água e bolhinhas estilo Water Sprite do Fortnite
    ctx.fillStyle = 'rgba(224, 247, 255, 0.36)';
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(8 + ((i * 19) % 48), 24 + ((i * 13) % 60), 1.8 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spriteType === 'fun') {
    const confetti = ['#ec4899', '#38bdf8', '#22c55e', '#a855f7', '#ef4444'];
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = confetti[i % confetti.length];
      ctx.globalAlpha = 0.55;
      ctx.fillRect((i * 13 + 6) % 54, 58 + ((i * 17) % 30), 3, 3);
    }
    ctx.globalAlpha = 1;
  } else if (spriteType === 'run') {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(0, 68, 64, 10);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.55)';
    ctx.fillRect(0, 71, 64, 4);
  } else if (spriteType === 'motion') {
    ctx.fillStyle = 'rgba(101, 163, 13, 0.45)';
    ctx.beginPath();
    ctx.moveTo(0, 62);
    ctx.quadraticCurveTo(32, 52, 64, 62);
    ctx.lineTo(64, 96);
    ctx.lineTo(0, 96);
    ctx.closePath();
    ctx.fill();
  } else if (spriteType === 'arcade') {
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.26)';
    ctx.lineWidth = 1;
    for (let y = 58; y < 96; y += 10) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(64, y);
      ctx.stroke();
    }
    for (let x = 8; x < 64; x += 12) {
      ctx.beginPath();
      ctx.moveTo(x, 58);
      ctx.lineTo(x, 96);
      ctx.stroke();
    }
  } else if (spriteType === 'window') {
    for (let y = 62; y < 88; y += 12) {
      for (let x = 8; x < 56; x += 14) {
        ctx.fillStyle = (x + y) % 28 === 0 ? 'rgba(254, 240, 138, 0.55)' : 'rgba(30, 41, 59, 0.35)';
        ctx.fillRect(x, y, 7, 7);
      }
    }
  } else if (spriteType === 'office') {
    ctx.fillStyle = 'rgba(34, 197, 94, 0.12)';
    for (let y = 4; y < 48; y += 5) ctx.fillRect(0, y, 64, 1);
    ctx.fillStyle = 'rgba(39, 39, 42, 0.45)';
    ctx.fillRect(0, 72, 64, 24);
  } else if (spriteType === 'hotel') {
    ctx.fillStyle = 'rgba(136, 19, 55, 0.45)';
    ctx.fillRect(0, 64, 64, 32);
    ctx.fillStyle = 'rgba(250, 204, 21, 0.65)';
    ctx.fillRect(0, 64, 64, 3);
  } else if (spriteType === 'metro') {
    for (let x = 0; x < 64; x += 8) {
      ctx.fillStyle = (x / 8) % 2 === 0 ? 'rgba(250, 204, 21, 0.65)' : 'rgba(15, 23, 42, 0.55)';
      ctx.fillRect(x, 76, 8, 5);
      ctx.fillStyle = (x / 8) % 2 === 0 ? 'rgba(15, 23, 42, 0.55)' : 'rgba(250, 204, 21, 0.65)';
      ctx.fillRect(x, 81, 8, 5);
    }
  } else if (spriteType === 'abyss') {
    ctx.fillStyle = 'rgba(103, 232, 249, 0.58)';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath();
      ctx.arc((i * 15 + 7) % 56 + 4, (i * 17 + 14) % 78 + 8, 1.6 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (spriteType === 'end') {
    ctx.fillStyle = 'rgba(253, 224, 71, 0.28)';
    for (let x = 4; x < 64; x += 10) {
      ctx.fillRect(x, (x * 7) % 36, 2, 14);
      ctx.fillRect(x + 4, 52 + ((x * 5) % 30), 2, 12);
    }
  }

  // Brilho suave translúcido no topo e na barriguinha (estética mochi/gummy do Fortnite)
  const topGlow = ctx.createRadialGradient(32, 18, 2, 32, 22, 32);
  topGlow.addColorStop(0, pal.sheen);
  topGlow.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = topGlow;
  ctx.fillRect(0, 0, 64, 54);

  const bellyGlow = ctx.createRadialGradient(32, 58, 2, 32, 58, 26);
  bellyGlow.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  bellyGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = bellyGlow;
  ctx.fillRect(0, 32, 64, 54);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  bodyTexCache.set(spriteType, tex);
  return tex;
}

function getSpriteFrontDecalTexture(
  spriteType: SpriteType,
  sleeping = false,
): THREE.CanvasTexture {
  const cacheKey = `${spriteType}:${sleeping ? 'sleep' : 'awake'}`;
  if (frontDecalCache.has(cacheKey)) return frontDecalCache.get(cacheKey)!;
  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.lobby;

  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 160);

  // =========================================================================
  // 1) ROSTO FIEL AOS SPRITES DO FORTNITE (Water / Air / Earth Sprite)
  // Olhos ovais escuros grandes e brilhantes com brilho colorido na íris inferior
  // + expressão minimalista super fofa (●  ᴗ  ●)
  // =========================================================================
  const eyeY = 64;
  const eyeOffsetX = 25;
  const isGlowingEye =
    spriteType === 'window' ||
    spriteType === 'abyss' ||
    spriteType === 'end' ||
    spriteType === 'arcade' ||
    spriteType === 'office';

  const eyeBaseColor = '#0a1020';
  const irisGlowColor = pal.eyeColor ?? pal.gradTop;
  const mouthColor = '#0c1326';

  // Bochechas suaves discretas abaixo dos olhos
  const blushColor = pal.blushColor ?? 'rgba(255, 165, 195, 0.36)';
  for (const side of [-1, 1]) {
    const bx = 64 + side * 34;
    const by = eyeY + 17;
    const blushGrad = ctx.createRadialGradient(bx, by, 1, bx, by, 10);
    blushGrad.addColorStop(0, blushColor);
    blushGrad.addColorStop(1, 'rgba(255, 165, 195, 0)');
    ctx.fillStyle = blushGrad;
    ctx.beginPath();
    ctx.ellipse(bx, by, 10, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  if (sleeping) {
    // Olhinhos fechados tranquilos em arco suave (︶   ︶)
    ctx.strokeStyle = isGlowingEye ? irisGlowColor : eyeBaseColor;
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const ex = 64 + side * eyeOffsetX;
      ctx.beginPath();
      ctx.arc(ex, eyeY - 1, 9.8, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.stroke();
    }

    // Boquinha miúda relaxada ("o") bem entre os olhinhos
    ctx.fillStyle = mouthColor;
    ctx.beginPath();
    ctx.ellipse(64, eyeY + 10, 3.4, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    // Olhos ovais verticais fofos e brilhantes estilo Water/Air Sprite do Fortnite
    for (const side of [-1, 1]) {
      const ex = 64 + side * eyeOffsetX;

      // Base escura brilhante (oval vertical macia)
      ctx.fillStyle = eyeBaseColor;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 10.6, 13.8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Brilho luminoso característico na metade inferior da íris (estética Fortnite Sprite!)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 9.6, 12.6, 0, 0, Math.PI * 2);
      ctx.clip();
      const irisGrad = ctx.createRadialGradient(ex, eyeY + 9, 1.5, ex, eyeY + 8, 11.5);
      irisGrad.addColorStop(0, irisGlowColor);
      irisGrad.addColorStop(0.55, pal.gradMid);
      irisGrad.addColorStop(1, 'rgba(10, 16, 32, 0)');
      ctx.globalAlpha = isGlowingEye ? 0.92 : 0.62;
      ctx.fillStyle = irisGrad;
      ctx.fillRect(ex - 12, eyeY - 2, 24, 18);
      ctx.restore();

      // Brilho especular principal nítido no canto superior esquerdo
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex - 3.6, eyeY - 5.2, 3.6, 4.2, -0.22, 0, Math.PI * 2);
      ctx.fill();

      // Pontinho secundário bem discreto
      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(ex + 3.4, eyeY + 5.2, 1.65, 0, Math.PI * 2);
      ctx.fill();
    }

    // Boquinha pequena e limpa entre a base dos olhos
    ctx.strokeStyle = mouthColor;
    ctx.fillStyle = mouthColor;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (spriteType === 'kitty') {
      ctx.beginPath();
      ctx.arc(59.8, eyeY + 8, 4.2, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(68.2, eyeY + 8, 4.2, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
    } else if (spriteType === 'run') {
      ctx.beginPath();
      ctx.ellipse(64, eyeY + 9.5, 4.2, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (spriteType === 'fun') {
      ctx.beginPath();
      ctx.arc(64, eyeY + 6.5, 6.8, 0.08 * Math.PI, 0.92 * Math.PI);
      ctx.stroke();
    } else if (spriteType === 'hotel') {
      ctx.beginPath();
      ctx.moveTo(56, eyeY + 9);
      ctx.quadraticCurveTo(60, eyeY + 6.5, 64, eyeY + 9);
      ctx.quadraticCurveTo(68, eyeY + 6.5, 72, eyeY + 9);
      ctx.stroke();
    } else {
      // Sorriso minimalista delicado (estilo Water/Air Sprite calmo e feliz)
      ctx.beginPath();
      ctx.arc(64, eyeY + 6.8, 5.4, 0.14 * Math.PI, 0.86 * Math.PI);
      ctx.stroke();
    }
  }

  // =========================================================================
  // 2) EMBLEMA DISCRETO DA ZONA NA BARRIGUINHA
  // =========================================================================
  const cx = 64;
  const cy = 122;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(0.62, 0.62);
  ctx.translate(-cx, -cy);
  ctx.globalAlpha = 0.82;
  ctx.shadowColor = pal.emblemGlow;
  ctx.shadowBlur = 6;
  ctx.fillStyle = pal.emblemColor;
  ctx.strokeStyle = pal.emblemColor;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (spriteType === 'lobby') {
    // Raio fluorescente
    ctx.beginPath();
    ctx.moveTo(cx + 4, cy - 16);
    ctx.lineTo(cx - 10, cy + 2);
    ctx.lineTo(cx, cy + 2);
    ctx.lineTo(cx - 5, cy + 16);
    ctx.lineTo(cx + 11, cy - 2);
    ctx.lineTo(cx + 1, cy - 2);
    ctx.closePath();
    ctx.fill();
  } else if (spriteType === 'warehouse') {
    // Engrenagem industrial
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
      ctx.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
      ctx.stroke();
    }
  } else if (spriteType === 'kitty') {
    // Coração fofo
    ctx.beginPath();
    ctx.moveTo(cx, cy + 13);
    ctx.bezierCurveTo(cx - 18, cy + 2, cx - 18, cy - 14, cx, cy - 4);
    ctx.bezierCurveTo(cx + 18, cy - 14, cx + 18, cy + 2, cx, cy + 13);
    ctx.fill();
  } else if (spriteType === 'pool') {
    // Gota d'água
    ctx.beginPath();
    ctx.moveTo(cx, cy - 15);
    ctx.bezierCurveTo(cx + 14, cy + 1, cx + 12, cy + 15, cx, cy + 15);
    ctx.bezierCurveTo(cx - 12, cy + 15, cx - 14, cy + 1, cx, cy - 15);
    ctx.fill();
  } else if (spriteType === 'fun') {
    // Estrela de festa
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i * 4 * Math.PI) / 5 - Math.PI / 2;
      const x = cx + Math.cos(a) * 15;
      const y = cy + Math.sin(a) * 15;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  } else if (spriteType === 'run') {
    // Exclamação "!" de emergência
    ctx.fillRect(cx - 4, cy - 16, 8, 20);
    ctx.beginPath();
    ctx.arc(cx, cy + 12, 4.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (spriteType === 'motion') {
    // Brotinho/folha stop-motion
    ctx.beginPath();
    ctx.moveTo(cx, cy + 14);
    ctx.lineTo(cx, cy - 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx - 8, cy - 5, 8, 4.5, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 8, cy - 5, 8, 4.5, 0.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (spriteType === 'arcade') {
    // D-Pad 8-bit
    ctx.fillRect(cx - 4, cy - 14, 8, 28);
    ctx.fillRect(cx - 14, cy - 4, 28, 8);
  } else if (spriteType === 'window') {
    // Janelinha 2x2 iluminada
    ctx.fillRect(cx - 12, cy - 12, 10, 10);
    ctx.fillRect(cx + 2, cy - 12, 10, 10);
    ctx.fillRect(cx - 12, cy + 2, 10, 10);
    ctx.fillRect(cx + 2, cy + 2, 10, 10);
  } else if (spriteType === 'office') {
    // Prompt ">_"
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('>_', cx, cy + 2);
  } else if (spriteType === 'hotel') {
    // Chave dourada do Hotel
    ctx.beginPath();
    ctx.arc(cx - 8, cy, 7, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 1, cy);
    ctx.lineTo(cx + 15, cy);
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx + 10, cy + 7);
    ctx.moveTo(cx + 15, cy);
    ctx.lineTo(cx + 15, cy + 7);
    ctx.stroke();
  } else if (spriteType === 'metro') {
    // Placa "M" do metrô
    ctx.beginPath();
    ctx.arc(cx, cy, 14, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 19px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('M', cx, cy + 1);
  } else if (spriteType === 'abyss') {
    // Âncora abissal
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.lineTo(cx, cy + 13);
    ctx.moveTo(cx - 8, cy - 6);
    ctx.lineTo(cx + 8, cy - 6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy + 2, 12, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
  } else if (spriteType === 'end') {
    // Disquete retrô "The End"
    ctx.strokeRect(cx - 12, cy - 12, 24, 24);
    ctx.fillRect(cx - 7, cy - 12, 14, 9);
    ctx.fillRect(cx - 8, cy + 2, 16, 10);
  } else if (spriteType === 'suburb') {
    // Janela de cabeceira noturna com cruz + lua
    ctx.strokeRect(cx - 11, cy - 12, 22, 24);
    ctx.beginPath();
    ctx.moveTo(cx, cy - 12);
    ctx.lineTo(cx, cy + 12);
    ctx.moveTo(cx - 11, cy);
    ctx.lineTo(cx + 11, cy);
    ctx.stroke();
  } else if (spriteType === 'mall') {
    // Disco rachado de memória sépia
    ctx.beginPath();
    ctx.arc(cx, cy, 13, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (spriteType === 'sunroom') {
    // Sol radiante sorridente com raios
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 10, cy + Math.sin(a) * 10);
      ctx.lineTo(cx + Math.cos(a) * 15, cy + Math.sin(a) * 15);
      ctx.stroke();
    }
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  frontDecalCache.set(cacheKey, tex);
  return tex;
}

const bodyGeoCache = new Map<boolean, THREE.BufferGeometry>();

// Silhueta quadradinha gordinha (squircle/marshmallow macio com cantinhos arredondados e 2 pontinhas suaves no topo — estilo Water/Air Sprite do Fortnite, SEM formato de ovo!)
const BODY_HALF_W = 0.228;
const BODY_HALF_H = 0.222;
const BODY_HALF_D = 0.156;
const BODY_CENTER_Y = 0.29;

function squircleDepthFactor(rx: number, ry: number): number {
  const ax = Math.min(1, Math.abs(rx));
  const ay = Math.min(1, Math.abs(ry));
  // Superelipse suave: centro bem estufado e bordas arredondadas (marshmallow macio, não achatado!)
  const r2 = Math.pow(ax, 3.2) + Math.pow(ay, 3.2);
  return 0.38 + 0.62 * Math.sqrt(Math.max(0, 1 - Math.min(1, r2) * 0.78));
}

function getSpriteLoafGeometry(wavyTop: boolean): THREE.BufferGeometry {
  if (bodyGeoCache.has(wavyTop)) return bodyGeoCache.get(wavyTop)!;
  const geo = new THREE.BoxGeometry(1, 1, 1, 16, 16, 10);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;

  // Expoente 3.4 cria quadrado bem fofinho e arredondado (squircle — nem ovo=2 nem pontudo=8!)
  const exp = 3.4;

  for (let i = 0; i < pos.count; i++) {
    const bx = pos.getX(i) * 2;
    const by = pos.getY(i) * 2;
    const bz = pos.getZ(i) * 2;

    const normXY = Math.pow(
      Math.pow(Math.abs(bx), exp) + Math.pow(Math.abs(by), exp),
      1 / exp,
    );
    const invXY = normXY > 1.0 ? 1.0 / normXY : 1.0;
    const rx = bx * invXY;
    const ry = by * invXY;

    // Bochechas/base levemente mais cheinhas e topo plano-arredondado com 2 calombinhos fofos nos cantos superiores
    const lowerChub = 1.0 + Math.max(0, -ry) * 0.06;
    let x = rx * BODY_HALF_W * lowerChub;
    let y = ry * BODY_HALF_H;

    // Dois cantinhos superiores levemente levantados (assinatura fofa dos Sprites do Fortnite!)
    if (ry > 0.55) {
      const topW = (ry - 0.55) / 0.45;
      const earBump = Math.exp(-Math.pow((Math.abs(rx) - 0.68) / 0.34, 2)) * 0.032 * topW;
      const centerDip = wavyTop ? -Math.cos(rx * Math.PI * 1.5) * 0.012 * topW : 0;
      y += earBump + centerDip;
      x *= 1.0 + earBump * 0.65;
    }

    const smoothBz = Math.sign(bz) * Math.pow(Math.abs(bz), 0.74);
    const zBackScale = bz < 0 ? 0.9 : 1.04;
    const z = smoothBz * BODY_HALF_D * squircleDepthFactor(rx, ry) * zBackScale;

    pos.setXYZ(i, x, y, z);
    uv.setXY(
      i,
      THREE.MathUtils.clamp((rx + 1) * 0.5, 0, 1),
      THREE.MathUtils.clamp((y + BODY_HALF_H) / (BODY_HALF_H * 2), 0, 1),
    );
  }

  geo.computeVertexNormals();
  bodyGeoCache.set(wavyTop, geo);
  return geo;
}

let cachedCurvedFrontGeo: THREE.BufferGeometry | null = null;
function getCurvedFrontDecalGeometry(): THREE.BufferGeometry {
  if (cachedCurvedFrontGeo) return cachedCurvedFrontGeo;
  const w = BODY_HALF_W * 1.68;
  const h = BODY_HALF_H * 1.66;
  const geo = new THREE.PlaneGeometry(w, h, 12, 12);
  const pos = geo.attributes.position;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const rx = THREE.MathUtils.clamp(x / BODY_HALF_W, -0.95, 0.95);
    const ry = THREE.MathUtils.clamp(y / BODY_HALF_H, -0.95, 0.95);
    const zSurf = BODY_HALF_D * squircleDepthFactor(rx, ry) * 1.04 + 0.007;
    pos.setXYZ(i, x, y, zSurf);
  }
  geo.computeVertexNormals();
  cachedCurvedFrontGeo = geo;
  return geo;
}

// Perninhas e bracinhos curtinhos e gordinhos estilo Fortnite Sprite
const sharedLegGeo = new THREE.CapsuleGeometry(0.05, 0.024, 5, 8);
const sharedArmGeo = new THREE.CapsuleGeometry(0.036, 0.026, 5, 8);

let cachedSleepZTex: THREE.CanvasTexture | null = null;
function getSleepZTexture(): THREE.CanvasTexture {
  if (cachedSleepZTex) return cachedSleepZTex;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 32, 32);
  ctx.font = 'bold 24px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 4;
  ctx.strokeText('Z', 16, 17);
  ctx.fillStyle = '#bae6fd';
  ctx.fillText('Z', 16, 17);
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedSleepZTex = tex;
  return tex;
}

export interface SpriteRig {
  root: THREE.Group;
  update: (
    timeSec: number,
    phaseOffset?: number,
    isCarried?: boolean,
    isSleeping?: boolean,
    aiState?: string,
  ) => void;
}

export function createSpriteRig(spriteType: SpriteType): SpriteRig {
  const root = new THREE.Group();
  const scaleWrap = new THREE.Group();
  scaleWrap.scale.setScalar(0.6);
  root.add(scaleWrap);
  const bodyPivot = new THREE.Group();
  scaleWrap.add(bodyPivot);

  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.lobby;
  const bodyTex = getSpriteBodyTexture(spriteType);
  const useEmissiveMap = pal.emissiveHex === 0xffffff;

  const bodyMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      map: bodyTex,
      emissive: pal.emissiveHex,
      emissiveMap: useEmissiveMap ? bodyTex : null,
      emissiveIntensity: pal.emissiveIntensity,
      transparent: Boolean(pal.translucent),
      opacity: pal.opacity ?? 1.0,
    }),
  );

  // 1) Corpo gordinho em forma de gota/mochi (estilo Fortnite Chapter 6 Sprite!)
  const isAquatic = spriteType === 'pool' || spriteType === 'abyss';
  const bodyMesh = new THREE.Mesh(getSpriteLoafGeometry(isAquatic), bodyMat);
  bodyMesh.position.y = BODY_CENTER_Y;
  bodyPivot.add(bodyMesh);

  // 2) Rosto Fortnite + Emblema discreto da zona (moldado direto na superfície arredondada)
  const awakeDecalTex = getSpriteFrontDecalTexture(spriteType, false);
  const sleepDecalTex = getSpriteFrontDecalTexture(spriteType, true);
  const frontDecalMat = applyPS1Material(
    new THREE.MeshBasicMaterial({
      map: awakeDecalTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    }),
  );
  const frontDecal = new THREE.Mesh(getCurvedFrontDecalGeometry(), frontDecalMat);
  frontDecal.position.set(0, BODY_CENTER_Y, 0);
  bodyPivot.add(frontDecal);
  let wasSleeping = false;

  // 3) Duas perninhas curtinhas e gordinhas saindo da base arredondada
  const legMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: pal.limbBottomHex,
      emissive: pal.limbBottomHex,
      emissiveIntensity: 0.22,
      transparent: Boolean(pal.translucent),
      opacity: pal.opacity ?? 1.0,
    }),
  );
  const legL = new THREE.Mesh(sharedLegGeo, legMat);
  legL.position.set(-0.105, 0.064, 0.012);
  legL.rotation.z = 0.08;
  const legR = new THREE.Mesh(sharedLegGeo, legMat);
  legR.position.set(0.105, 0.064, 0.012);
  legR.rotation.z = -0.08;
  bodyPivot.add(legL, legR);

  // 4) Dois bracinhos curtinhos saindo das laterais do corpinho quadrado macio
  const armMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: pal.armHex,
      emissive: pal.armHex,
      emissiveIntensity: 0.22,
      transparent: Boolean(pal.translucent),
      opacity: pal.opacity ?? 1.0,
    }),
  );
  const armL = new THREE.Mesh(sharedArmGeo, armMat);
  armL.position.set(-0.228, 0.24, 0.035);
  armL.rotation.set(0.18, 0, 0.72);
  const armR = new THREE.Mesh(sharedArmGeo, armMat);
  armR.position.set(0.228, 0.24, 0.035);
  armR.rotation.set(0.18, 0, -0.72);
  bodyPivot.add(armL, armR);

  // 5) Acessórios 3D exclusivos de cada uma das 14 zonas!
  const updateAccessories = attachSpriteAccessories(spriteType, bodyPivot);

  // 6) Partículas "Zzz" flutuantes quando dormindo em cooldown
  const sleepZMat = new THREE.SpriteMaterial({
    map: getSleepZTexture(),
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const sleepZs: THREE.Sprite[] = [];
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(sleepZMat);
    sp.visible = false;
    sp.scale.set(0.11, 0.11, 1);
    scaleWrap.add(sp);
    sleepZs.push(sp);
  }

  return {
    root,
    update(timeSec: number, phaseOffset = 0, isCarried = false, isSleeping = false, aiState = 'idle') {
      if (isSleeping !== wasSleeping) {
        frontDecalMat.map = isSleeping ? sleepDecalTex : awakeDecalTex;
        frontDecalMat.needsUpdate = true;
        wasSleeping = isSleeping;
      }

      if (isSleeping) {
        const breath = Math.sin(timeSec * 1.8 + phaseOffset);
        bodyPivot.position.y = (isCarried ? -0.025 : -0.015) + breath * 0.008;
        bodyPivot.rotation.x = 0.22 + breath * 0.03;
        bodyPivot.rotation.z = Math.sin(timeSec * 0.9 + phaseOffset) * 0.04;
        bodyPivot.scale.set(1 + breath * 0.025, 0.92 - breath * 0.025, 1 + breath * 0.025);

        legL.rotation.x = -0.28;
        legR.rotation.x = -0.28;
        armL.rotation.z = 0.42;
        armR.rotation.z = -0.42;
        bodyMat.emissiveIntensity = pal.emissiveIntensity * 0.42;

        for (let i = 0; i < sleepZs.length; i++) {
          const cyc = (timeSec * 0.55 + i * 0.33 + phaseOffset * 0.1) % 1.0;
          const sp = sleepZs[i];
          sp.visible = true;
          sp.position.set(
            0.1 + Math.sin(timeSec * 2.2 + i * 2) * 0.045 + cyc * 0.08,
            0.49 + cyc * 0.3,
            0.08,
          );
          const sc = (0.075 + i * 0.018) * Math.sin(cyc * Math.PI);
          sp.scale.set(sc, sc, 1);
        }
        updateAccessories(timeSec * 0.25, phaseOffset, isCarried);
        return;
      }

      bodyMat.emissiveIntensity = pal.emissiveIntensity;
      for (let i = 0; i < sleepZs.length; i++) {
        sleepZs[i].visible = false;
      }

      if (isCarried) {
        const t = timeSec * 4.2 + phaseOffset;
        bodyPivot.position.y = Math.sin(t) * 0.022;
        bodyPivot.rotation.z = Math.sin(t * 0.55) * 0.085;
        bodyPivot.rotation.x = Math.cos(t * 0.8) * 0.04;
        bodyPivot.scale.set(1 + Math.sin(t) * 0.025, 1 - Math.sin(t) * 0.025, 1);

        legL.rotation.x = -0.18 + Math.sin(t * 1.2) * 0.26;
        legR.rotation.x = -0.18 - Math.sin(t * 1.2) * 0.26;
        armL.rotation.z = 0.68 + Math.sin(t * 1.4) * 0.26;
        armR.rotation.z = -0.68 - Math.sin(t * 1.4) * 0.26;
      } else {
        const freq = aiState === 'flee' ? 8.5 : aiState === 'attract' ? 5.6 : 4.2;
        const hopAmp = aiState === 'flee' ? 0.24 : aiState === 'attract' ? 0.21 : 0.18;
        const t = timeSec * freq + phaseOffset;
        const hop = Math.abs(Math.sin(t));
        const squash = Math.max(0, 0.14 - hop * 0.24);
        bodyPivot.position.y = hop * hopAmp;
        bodyPivot.scale.set(1 + squash, 1 - squash * 1.25 + hop * 0.08, 1 + squash);
        bodyPivot.rotation.z = Math.sin(t * 0.5) * (aiState === 'flee' ? 0.2 : 0.13);
        bodyPivot.rotation.x = hop * 0.08 + (aiState === 'flee' ? 0.15 : 0);

        legL.rotation.x = Math.sin(t) * (aiState === 'flee' ? 0.55 : 0.36);
        legR.rotation.x = -Math.sin(t) * (aiState === 'flee' ? 0.55 : 0.36);
        armL.rotation.z =
          (aiState === 'flee' ? 1.15 : 0.68) + Math.sin(t * 2) * (aiState === 'flee' ? 0.45 : 0.36);
        armR.rotation.z =
          (aiState === 'flee' ? -1.15 : -0.68) - Math.sin(t * 2) * (aiState === 'flee' ? 0.45 : 0.36);
      }

      updateAccessories(timeSec, phaseOffset, isCarried);
    },
  };
}
