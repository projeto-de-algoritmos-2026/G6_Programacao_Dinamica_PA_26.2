import * as THREE from 'three';
import type { BackroomsZone } from '@spritebreach/shared';
import { assetUrl } from '../assetUrl.js';

const textureLoader = new THREE.TextureLoader();

function loadPS1Texture(url: string, repeat = 1, clampVertical = false): THREE.Texture {
  const tex = textureLoader.load(assetUrl(url));
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = clampVertical ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeExitDoorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1c2229';
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = '#28313b';
  ctx.fillRect(10, 28, 50, 96);
  ctx.fillRect(68, 28, 50, 96);
  ctx.strokeStyle = '#11161b';
  ctx.lineWidth = 3;
  ctx.strokeRect(10, 28, 50, 96);
  ctx.strokeRect(68, 28, 50, 96);
  ctx.fillStyle = '#064e3b';
  ctx.fillRect(22, 6, 84, 18);
  ctx.fillStyle = '#34d399';
  ctx.font = 'bold 14px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('NO-CLIP EXIT', 64, 20);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ZoneTextureSet {
  wall: THREE.Texture;
  floor: THREE.Texture;
  ceiling?: THREE.Texture;
}

export interface BackroomsTextures {
  zones: Record<BackroomsZone, ZoneTextureSet>;
  exitDoor: THREE.Texture;
}

export function createBackroomsTextures(): BackroomsTextures {
  return {
    zones: {
      0: {
        wall: loadPS1Texture('/textures/level0_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level0_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level0_ceiling.jpg', 1),
      },
      1: {
        wall: loadPS1Texture('/textures/level1_wall.jpg', 1),
        floor: loadPS1Texture('/textures/level1_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level1_ceiling.jpg', 1),
      },
      2: {
        wall: loadPS1Texture('/textures/level974_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level974_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level974_ceiling.jpg', 1),
      },
      3: {
        wall: loadPS1Texture('/textures/pool_wall.jpg', 1),
        floor: loadPS1Texture('/textures/pool_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/pool_ceiling.jpg', 1),
      },
      4: {
        wall: loadPS1Texture('/textures/levelfun_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/levelfun_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/levelfun_ceiling.jpg', 1),
      },
      5: {
        wall: loadPS1Texture('/textures/levelrun_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/levelrun_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/levelrun_ceiling.jpg', 1),
      },
      6: {
        wall: loadPS1Texture('/textures/level94_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level94_floor.jpg', 1),
      },
      7: {
        wall: loadPS1Texture('/textures/level3999_wall.jpg', 1),
        floor: loadPS1Texture('/textures/level3999_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level3999_ceiling.jpg', 1),
      },
      8: {
        wall: loadPS1Texture('/textures/level188_wall.jpg', 1),
        floor: loadPS1Texture('/textures/level188_floor.jpg', 1),
      },
      9: {
        wall: loadPS1Texture('/textures/level4_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level4_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level4_ceiling.jpg', 1),
      },
      10: {
        wall: loadPS1Texture('/textures/level5_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level5_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level5_ceiling.jpg', 1),
      },
      11: {
        wall: loadPS1Texture('/textures/level11_wall.jpg', 1),
        floor: loadPS1Texture('/textures/level11_floor.jpg', 1),
      },
      12: {
        wall: loadPS1Texture('/textures/level7_wall.jpg', 1),
        floor: loadPS1Texture('/textures/level7_floor.jpg', 1),
      },
      13: {
        wall: loadPS1Texture('/textures/theend_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/theend_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/theend_ceiling.jpg', 1),
      },
      14: {
        wall: loadPS1Texture('/textures/level9_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level9_floor.jpg', 1),
      },
      15: {
        wall: loadPS1Texture('/textures/level33_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level33_floor.jpg', 1),
        ceiling: loadPS1Texture('/textures/level33_ceiling.jpg', 1),
      },
      16: {
        wall: loadPS1Texture('/textures/level150_wall.jpg', 1, true),
        floor: loadPS1Texture('/textures/level150_floor.jpg', 1),
      },
    },
    exitDoor: makeExitDoorTexture(),
  };
}

/**
 * Converte uma imagem JPG com fundo preto em CanvasTexture RGBA com canal alpha real (luma-key).
 * Elimina 100% o "quadrado" do PNG/JPG sob neblina e iluminação clara (NormalBlending + alphaTest)!
 */
function loadBlackKeyAlphaTexture(
  url: string,
  opts: {
    blackCutoff: number;
    fullAlphaAt: number;
    gridCols?: number;
    gridRows?: number;
    clamp?: boolean;
  },
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 4;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.clamp) {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    const cols = opts.gridCols ?? 1;
    const rows = opts.gridRows ?? 1;
    const tileW = w / cols;
    const tileH = h / rows;
    const span = Math.max(1, opts.fullAlphaAt - opts.blackCutoff);

    for (let y = 0; y < h; y++) {
      const ty = (y % tileH) / tileH;
      const dy = (ty - 0.5) * 2;
      for (let x = 0; x < w; x++) {
        const tx = (x % tileW) / tileW;
        const dx = (tx - 0.5) * 2;
        const i = (y * w + x) * 4;
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const maxC = Math.max(r, g, b);

        // Chaveamento suave do preto -> transparente + corte radial nas bordas de cada tile
        let alpha = 0;
        if (maxC > opts.blackCutoff) {
          alpha = Math.min(1, (maxC - opts.blackCutoff) / span);
        }
        const rad = Math.hypot(dx, dy);
        if (rad > 0.78) {
          const edgeFade = Math.max(0, 1 - (rad - 0.78) / 0.18);
          alpha *= edgeFade;
        }

        if (alpha <= 0.01) {
          d[i] = 0;
          d[i + 1] = 0;
          d[i + 2] = 0;
          d[i + 3] = 0;
        } else {
          // Despré-multiplica levemente para evitar halo cinza nas bordas
          const boost = Math.min(1.35, 1 / Math.max(0.55, alpha));
          d[i] = Math.min(255, Math.round(r * boost));
          d[i + 1] = Math.min(255, Math.round(g * boost));
          d[i + 2] = Math.min(255, Math.round(b * boost));
          d[i + 3] = Math.round(alpha * 255);
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    tex.needsUpdate = true;
  };
  img.src = assetUrl(url);
  return tex;
}

let cachedSmilerTex: THREE.CanvasTexture | null = null;
export function getSmilerPhotoTexture(): THREE.CanvasTexture {
  if (!cachedSmilerTex) {
    cachedSmilerTex = loadBlackKeyAlphaTexture('/textures/smiler_face.jpg', {
      blackCutoff: 24,
      fullAlphaAt: 85,
      clamp: true,
    });
  }
  return cachedSmilerTex;
}

let cachedSoftShadowDisc: THREE.CanvasTexture | null = null;
export function getSoftShadowDiscTexture(): THREE.CanvasTexture {
  if (!cachedSoftShadowDisc) {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 29);
    grad.addColorStop(0, 'rgba(3, 3, 6, 0.92)');
    grad.addColorStop(0.52, 'rgba(3, 3, 6, 0.58)');
    grad.addColorStop(0.85, 'rgba(3, 3, 6, 0.12)');
    grad.addColorStop(1, 'rgba(3, 3, 6, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    cachedSoftShadowDisc = new THREE.CanvasTexture(c);
    cachedSoftShadowDisc.magFilter = THREE.LinearFilter;
    cachedSoftShadowDisc.minFilter = THREE.LinearFilter;
    cachedSoftShadowDisc.generateMipmaps = false;
  }
  return cachedSoftShadowDisc;
}

let cachedWatcherSheetTex: THREE.CanvasTexture | null = null;
export function getWatcherEyeSheetTexture(): THREE.CanvasTexture {
  if (!cachedWatcherSheetTex) {
    cachedWatcherSheetTex = loadBlackKeyAlphaTexture('/textures/watcher_eye_sheet.jpg', {
      blackCutoff: 16,
      fullAlphaAt: 64,
      gridCols: 6,
      gridRows: 5,
      clamp: true,
    });
  }
  return cachedWatcherSheetTex;
}
