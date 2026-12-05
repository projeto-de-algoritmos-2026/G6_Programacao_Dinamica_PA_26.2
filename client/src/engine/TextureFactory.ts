import * as THREE from 'three';

const textureLoader = new THREE.TextureLoader();

function loadPS1Texture(url: string, repeat = 1): THREE.Texture {
  const tex = textureLoader.load(url);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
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

export interface BackroomsTextures {
  level0Wall: THREE.Texture;
  level0Floor: THREE.Texture;
  level0Ceiling: THREE.Texture;
  level1Wall: THREE.Texture;
  level2Wall: THREE.Texture;
  poolWall: THREE.Texture;
  levelFunWall: THREE.Texture;
  levelRunWall: THREE.Texture;
  exitDoor: THREE.Texture;
}

export function createBackroomsTextures(): BackroomsTextures {
  return {
    level0Wall: loadPS1Texture('/textures/level0_wall.jpg', 1),
    level0Floor: loadPS1Texture('/textures/level0_floor.jpg', 1),
    level0Ceiling: loadPS1Texture('/textures/level0_ceiling.jpg', 1),
    level1Wall: loadPS1Texture('/textures/level1_wall.jpg', 1),
    level2Wall: loadPS1Texture('/textures/level2_wall.jpg', 1),
    poolWall: loadPS1Texture('/textures/pool_wall.jpg', 1),
    levelFunWall: loadPS1Texture('/textures/levelfun_wall.jpg', 1),
    levelRunWall: loadPS1Texture('/textures/levelrun_wall.jpg', 1),
    exitDoor: makeExitDoorTexture(),
  };
}

let cachedSmilerTex: THREE.Texture | null = null;
export function getSmilerPhotoTexture(): THREE.Texture {
  if (!cachedSmilerTex) {
    cachedSmilerTex = textureLoader.load('/textures/smiler_face.jpg');
    cachedSmilerTex.magFilter = THREE.NearestFilter;
    cachedSmilerTex.minFilter = THREE.NearestFilter;
    cachedSmilerTex.generateMipmaps = false;
    cachedSmilerTex.colorSpace = THREE.SRGBColorSpace;
  }
  return cachedSmilerTex;
}

let cachedWatcherEyeImg: HTMLImageElement | null = null;
export function getWatcherEyeImage(): HTMLImageElement {
  if (!cachedWatcherEyeImg) {
    const img = new Image();
    img.src = '/textures/watcher_eye.png';
    cachedWatcherEyeImg = img;
  }
  return cachedWatcherEyeImg;
}
