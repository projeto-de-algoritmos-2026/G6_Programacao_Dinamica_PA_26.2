import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  RARITY_COLORS,
  type EntityKind,
  type Rarity,
  type SpriteType,
  type WeaponId,
} from '@spritebreach/shared';
import { applyPS1Material } from './PS1Renderer.js';
import { getSmilerPhotoTexture, getWatcherEyeImage } from './TextureFactory.js';

const loader = new GLTFLoader();
const gltfCache = new Map<string, GLTF | null>();
const gltfPending = new Map<string, Promise<GLTF | null>>();

function loadGLTF(key: string): Promise<GLTF | null> {
  if (gltfCache.has(key)) return Promise.resolve(gltfCache.get(key) ?? null);
  if (gltfPending.has(key)) return gltfPending.get(key)!;

  const promise = new Promise<GLTF | null>((resolve) => {
    loader.load(
      `/models/${key}.glb`,
      (gltf) => {
        gltfCache.set(key, gltf);
        resolve(gltf);
      },
      undefined,
      () => {
        gltfCache.set(key, null);
        resolve(null);
      },
    );
  });

  gltfPending.set(key, promise);
  return promise;
}

/**
 * Pré-carrega o protagonista, as 4 armas, mochila/props e os 3 monstros de terror reais (.glb):
 * - player.glb (protagonista estilizado com animações de tiro/corrida)
 * - monster_howler.glb (Ghoul rigged animado)
 * - monster_hound.glb (Crawling Mutated Human rigged animado)
 * - monster_spider.glb (Necromorph Slasher rigged animado)
 */
export async function preloadAllModels(): Promise<void> {
  const keys = [
    'player_swat',
    'player',
    'monster_bacteria',
    'monster_crawler',
    'weapon_pistol',
    'weapon_smg',
    'weapon_shotgun',
    'weapon_rifle',
    'backpack',
    'prop_almond',
    'prop_battery',
  ];
  await Promise.all(keys.map((k) => loadGLTF(k)));
}

function stylizePS1Model(
  root: THREE.Object3D,
  options?: {
    tintColor?: number;
    tintStrength?: number;
    emissiveColor?: number;
    emissiveIntensity?: number;
    hideSword?: boolean;
  },
): void {
  root.traverse((obj) => {
    if (options?.hideSword && obj.name.toLowerCase().includes('sword')) {
      obj.visible = false;
      return;
    }
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    mesh.frustumCulled = false;

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const clonedMats = mats.map((m) => {
      const mat = m.clone() as THREE.MeshStandardMaterial;
      if (mat.map) {
        mat.map.magFilter = THREE.NearestFilter;
        mat.map.minFilter = THREE.NearestFilter;
        mat.map.generateMipmaps = false;
        mat.map.needsUpdate = true;
      }
      if (typeof mat.metalness === 'number') {
        mat.metalness = 0.06;
      }
      if (typeof mat.roughness === 'number') {
        mat.roughness = 0.9;
      }
      if (options?.tintColor !== undefined && mat.color) {
        mat.color.lerp(new THREE.Color(options.tintColor), options.tintStrength ?? 0.35);
      }
      if (options?.emissiveColor !== undefined && mat.emissive) {
        mat.emissive.setHex(options.emissiveColor);
        mat.emissiveIntensity = options.emissiveIntensity ?? 0.18;
      }
      applyPS1Material(mat);
      return mat;
    });

    mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
  });
}

function normalizeModelToHeight(model: THREE.Object3D, targetHeight: number): number {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = targetHeight / Math.max(0.0001, size.y);
  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= scaledBox.min.y;
  return scale;
}

function normalizeModelToMaxDim(model: THREE.Object3D, targetMaxDim: number): void {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = new THREE.Vector3();
  box.getSize(size);
  const maxDim = Math.max(0.0001, size.x, size.y, size.z);
  const scale = targetMaxDim / maxDim;
  model.scale.multiplyScalar(scale);

  model.updateMatrixWorld(true);
  const scaledBox = new THREE.Box3().setFromObject(model);
  const center = new THREE.Vector3();
  scaledBox.getCenter(center);
  model.position.x -= center.x;
  model.position.y -= center.y;
  model.position.z -= center.z;
}

// ============================================================================
// 1. SPRITES (Espíritos-Travesseiro Fofos Estilo Fortnite + Textura Kawaii)
// ============================================================================

const spriteFaceCache = new Map<string, THREE.CanvasTexture>();

function getSpriteFaceTexture(cheekHex: string): THREE.CanvasTexture {
  if (spriteFaceCache.has(cheekHex)) return spriteFaceCache.get(cheekHex)!;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  ctx.fillStyle = cheekHex;
  ctx.globalAlpha = 0.75;
  ctx.beginPath();
  ctx.ellipse(14, 39, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.ellipse(50, 39, 7, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.fillStyle = '#090910';
  ctx.beginPath();
  ctx.ellipse(21, 29, 6.4, 8.6, 0, 0, Math.PI * 2);
  ctx.ellipse(43, 29, 6.4, 8.6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(23.5, 25.5, 2.6, 0, Math.PI * 2);
  ctx.arc(45.5, 25.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(19, 33, 1.4, 0, Math.PI * 2);
  ctx.arc(41, 33, 1.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#18181b';
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(29, 38, 3.2, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(35, 38, 3.2, 0.1 * Math.PI, 0.9 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteFaceCache.set(cheekHex, tex);
  return tex;
}

const SPRITE_PALETTE: Record<
  SpriteType,
  { body: number; belly: number; glow: number; cheek: string }
> = {
  water: { body: 0x38bdf8, belly: 0xbae6fd, glow: 0x7dd3fc, cheek: '#f472b6' },
  air: { body: 0xe2f5ff, belly: 0xffffff, glow: 0xbae6fd, cheek: '#fb7185' },
  light: { body: 0xfde047, belly: 0xfef9c3, glow: 0xfef08a, cheek: '#fb923c' },
  liminal_gold: { body: 0xf59e0b, belly: 0xfef08a, glow: 0xfde047, cheek: '#f43f5e' },
};

let cachedPillowGeo: THREE.BufferGeometry | null = null;
function getSculptedPillowGeometry(): THREE.BufferGeometry {
  if (cachedPillowGeo) return cachedPillowGeo;
  const geo = new THREE.SphereGeometry(0.27, 16, 14);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);
    const bottomPuff = y < 0 ? 1.15 : 0.95;
    x *= 1.18 * bottomPuff;
    z *= 0.78 * bottomPuff;
    y *= 1.02;
    const corner = Math.abs(x) * Math.abs(y) * 5.2;
    if (corner > 0.14) {
      const pull = Math.min(0.11, (corner - 0.14) * 0.42);
      x += Math.sign(x) * pull * 0.85;
      y += Math.sign(y) * pull * 1.1;
    }
    pos.setXYZ(i, x, y, z);
  }
  geo.computeVertexNormals();
  cachedPillowGeo = geo;
  return geo;
}

export interface SpriteRig {
  root: THREE.Group;
  update: (timeSec: number, phaseOffset?: number) => void;
}

export function createSpriteRig(spriteType: SpriteType): SpriteRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const pal = SPRITE_PALETTE[spriteType] ?? SPRITE_PALETTE.water;
  const bodyMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: pal.body,
      emissive: pal.body,
      emissiveIntensity: 0.4,
    }),
  );

  const bodyMesh = new THREE.Mesh(getSculptedPillowGeometry(), bodyMat);
  bodyMesh.position.y = 0.32;
  bodyPivot.add(bodyMesh);

  const belly = new THREE.Mesh(
    new THREE.SphereGeometry(0.16, 10, 8),
    applyPS1Material(
      new THREE.MeshLambertMaterial({
        color: pal.belly,
        emissive: pal.belly,
        emissiveIntensity: 0.28,
      }),
    ),
  );
  belly.scale.set(1.15, 0.9, 0.46);
  belly.position.set(0, 0.26, 0.16);
  bodyPivot.add(belly);

  const facePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.35, 0.34),
    new THREE.MeshBasicMaterial({
      map: getSpriteFaceTexture(pal.cheek),
      transparent: true,
      depthWrite: false,
    }),
  );
  facePlane.position.set(0, 0.34, 0.232);
  bodyPivot.add(facePlane);

  const armGeo = new THREE.CapsuleGeometry(0.052, 0.1, 4, 8);
  const armL = new THREE.Mesh(armGeo, bodyMat);
  armL.position.set(-0.31, 0.29, 0.04);
  armL.rotation.z = 0.65;
  const armR = new THREE.Mesh(armGeo, bodyMat);
  armR.position.set(0.31, 0.29, 0.04);
  armR.rotation.z = -0.65;
  bodyPivot.add(armL, armR);

  const orbitGroup = new THREE.Group();
  orbitGroup.position.y = 0.38;
  bodyPivot.add(orbitGroup);

  const sparkGeo = new THREE.OctahedronGeometry(0.042, 0);
  const sparkMat = new THREE.MeshBasicMaterial({ color: pal.glow });
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(sparkGeo, sparkMat);
    const a = (i / 3) * Math.PI * 2;
    s.position.set(Math.cos(a) * 0.42, (i - 1) * 0.08, Math.sin(a) * 0.42);
    orbitGroup.add(s);
  }

  return {
    root,
    update(timeSec: number, phaseOffset = 0) {
      const t = timeSec * 4.2 + phaseOffset;
      const hop = Math.abs(Math.sin(t));
      const squash = Math.max(0, 0.15 - hop * 0.24);
      bodyPivot.position.y = hop * 0.18;
      bodyPivot.scale.set(1 + squash, 1 - squash * 1.35 + hop * 0.08, 1 + squash);
      bodyPivot.rotation.z = Math.sin(t * 0.5) * 0.12;
      armL.rotation.z = 0.55 + Math.sin(t * 2) * 0.45;
      armR.rotation.z = -0.55 - Math.sin(t * 2) * 0.45;
      orbitGroup.rotation.y = timeSec * 2.2 + phaseOffset;
    },
  };
}

// ============================================================================
// 2. ARMAS 3D REAIS (Cano alinhado EXATAMENTE para -Z, topo para +Y!)
// ============================================================================

function buildWeapon3D(weaponId: WeaponId, rarity: Rarity): THREE.Group {
  const wrapper = new THREE.Group();
  const rarityHex = new THREE.Color(RARITY_COLORS[rarity] || '#9ca3af').getHex();
  const gltf = gltfCache.get(`weapon_${weaponId}`);

  if (gltf) {
    const model = gltf.scene.clone(true);
    const targetLen =
      weaponId === 'rifle' ? 0.72 : weaponId === 'shotgun' ? 0.72 : weaponId === 'smg' ? 0.5 : 0.32;
    normalizeModelToMaxDim(model, targetLen);
    stylizePS1Model(model, {
      tintColor: rarityHex,
      tintStrength: 0.32,
      emissiveColor: rarityHex,
      emissiveIntensity: 0.15,
    });

    // Todos os modelos Quaternius de arma têm cano ao longo de +X e topo em +Y.
    // Rotação +PI/2 em Y gira +X -> -Z (exatamente pra frente da mira!) mantendo +Y para cima.
    const box = new THREE.Box3().setFromObject(model);
    const sz = new THREE.Vector3();
    box.getSize(sz);
    if (sz.x > sz.z) {
      model.rotation.y = Math.PI / 2;
    }

    wrapper.add(model);
    return wrapper;
  }

  const fallback = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.1, 0.55),
    applyPS1Material(new THREE.MeshLambertMaterial({ color: rarityHex })),
  );
  wrapper.add(fallback);
  return wrapper;
}

// ============================================================================
// 3. PROTAGONISTA PS1 (Animação fluida + Arma alinhada na mão mirando pra frente!)
// ============================================================================

export interface PlayerRig {
  root: THREE.Group;
  setWeapon: (weaponId: WeaponId, rarity: Rarity) => void;
  setCarriedSprite: (spriteType: string) => void;
  setSuitColor: (hexColor: string) => void;
  triggerRecoil: () => void;
  getMuzzleWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  updateAnimation: (
    dtSec: number,
    timeSec: number,
    moveSpeed: number,
    shieldRatio: number,
    isGrounded: boolean,
    isSliding: boolean,
    moveX?: number,
    moveZ?: number,
  ) => void;
}

let cachedSwatClips: THREE.AnimationClip[] | null = null;

/**
 * Retarget limpo das animações de tiro/corrida (apenas rotações .quaternion,
 * remapeando Body -> Hips) para o esqueleto humano do SWAT manter os pés no chão.
 */
function getRetargetedSwatClips(): THREE.AnimationClip[] {
  if (cachedSwatClips) return cachedSwatClips;
  const animGltf = gltfCache.get('player');
  if (!animGltf) return [];

  cachedSwatClips = animGltf.animations.map((clip) => {
    const tracks: THREE.KeyframeTrack[] = [];
    for (const tr of clip.tracks) {
      if (!tr.name.endsWith('.quaternion')) continue;
      if (tr.name.startsWith('PT.L.') || tr.name.startsWith('PT.R.')) continue;
      const cloned = tr.clone();
      if (cloned.name.startsWith('Body.')) {
        cloned.name = cloned.name.replace(/^Body\./, 'Hips.');
      }
      tracks.push(cloned);
    }
    return new THREE.AnimationClip(clip.name, clip.duration, tracks);
  });

  return cachedSwatClips;
}

function applySwatSuitColor(model: THREE.Object3D, hexColor: string): void {
  const mainColor = new THREE.Color(hexColor || '#eab308');
  const darkGear = mainColor.clone().lerp(new THREE.Color(0x14171d), 0.78);

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.name === 'Swat') {
        mat.color.copy(mainColor);
        mat.emissive.copy(mainColor);
        mat.emissiveIntensity = 0.08;
      } else if (mat.name === 'Swat_Black') {
        mat.color.copy(darkGear);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      } else if (mat.name === 'Visor') {
        mat.color.setHex(0x06090e);
        mat.roughness = 0.28;
        mat.metalness = 0.35;
      }
    }
  });
}

/**
 * Mochila tática SWAT compacta (estilo plate-carrier / MOLLE) montada mais baixa no dorso.
 */
function buildTacticalSwatBackpack(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x1a1e25 }));
  const strapMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x2e3540 }));
  const pouchMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x13161b }));
  const buckleMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x525b68 }));

  // Corpo principal compacto
  const mainPack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.36, 0.13), bodyMat);
  g.add(mainPack);

  // Topo chanfrado
  const topCap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.06, 0.11), strapMat);
  topCap.position.set(0, 0.19, 0.01);
  g.add(topCap);

  // Bolso frontal inferior tático
  const lowerPouch = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.15, 0.07), pouchMat);
  lowerPouch.position.set(0, -0.08, -0.085);
  g.add(lowerPouch);

  // 3 tiras MOLLE horizontais + fivelas
  for (let i = 0; i < 3; i++) {
    const molle = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.022, 0.02), strapMat);
    molle.position.set(0, 0.11 - i * 0.055, -0.072);
    g.add(molle);
  }
  for (const bx of [-0.08, 0.08]) {
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.04, 0.025), buckleMat);
    buckle.position.set(bx, 0.02, -0.085);
    g.add(buckle);
  }

  // Bolsos laterais de rádio/munição
  const sideGeo = new THREE.BoxGeometry(0.06, 0.16, 0.09);
  const sideL = new THREE.Mesh(sideGeo, pouchMat);
  sideL.position.set(-0.17, -0.04, 0);
  const sideR = new THREE.Mesh(sideGeo, pouchMat);
  sideR.position.set(0.17, -0.04, 0);
  g.add(sideL, sideR);

  // Antena tática curta no ombro esquerdo da mochila
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.24, 5), buckleMat);
  antenna.position.set(-0.14, 0.24, 0.02);
  g.add(antenna);

  // LED discreto tático (Overshield)
  const led = new THREE.Mesh(
    new THREE.BoxGeometry(0.09, 0.018, 0.015),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8 }),
  );
  led.position.set(0, 0.16, -0.075);
  g.add(led);

  return g;
}

export function createPlayerRig(isLocal: boolean, initialSuitColor = '#eab308'): PlayerRig {
  const root = new THREE.Group();
  const modelContainer = new THREE.Group();
  root.add(modelContainer);

  const swatGltf = gltfCache.get('player_swat');
  const fallbackGltf = gltfCache.get('player');
  const useSwat = Boolean(swatGltf);
  const gltf = swatGltf || fallbackGltf;

  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let activeClip = '';
  let handBone: THREE.Object3D | null = null;
  let loadedModel: THREE.Object3D | null = null;

  // Arma fica presa em root (orientação garantida: -Z = frente, +Y = cima),
  // e acompanha a posição exata do osso Hand.R a cada frame!
  const weaponAnchor = new THREE.Group();
  weaponAnchor.position.set(0.28, 1.25, -0.32);
  root.add(weaponAnchor);

  const muzzleFlash = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.13, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  muzzleFlash.position.set(0, 0.04, -0.52);
  muzzleFlash.visible = false;
  weaponAnchor.add(muzzleFlash);

  const spriteBackSlot = new THREE.Group();
  let shieldRingMat: THREE.MeshBasicMaterial | null = null;

  if (gltf) {
    const model = SkeletonUtils.clone(gltf.scene);
    loadedModel = model;

    stylizePS1Model(model, {
      hideSword: true,
    });
    if (useSwat) {
      applySwatSuitColor(model, initialSuitColor);
    }

    normalizeModelToHeight(model, 1.78);
    // Quaternius olha para +Z -> gira PI para olhar para -Z (frente da mira!)
    model.rotation.y = Math.PI;
    modelContainer.add(model);

    mixer = new THREE.AnimationMixer(model);
    const clips = useSwat ? getRetargetedSwatClips() : gltf.animations;
    for (const clip of clips) {
      actions[clip.name] = mixer.clipAction(clip);
    }

    const startClip =
      actions['CharacterArmature|Idle_Gun_Pointing'] ||
      actions['CharacterArmature|Idle_Neutral'];
    if (startClip) {
      startClip.play();
      activeClip = startClip.getClip().name;
    }

    handBone =
      model.getObjectByName('Middle2.R') ||
      model.getObjectByName('Hand.R') ||
      model.getObjectByName('Weapon') ||
      null;

    // Mochila tática SWAT reconstruída (mais baixa no dorso, estilo plate-carrier/MOLLE!)
    const torsoBone = model.getObjectByName('Torso') || model.getObjectByName('Chest');
    if (torsoBone) {
      model.updateMatrixWorld(true);
      const ws = new THREE.Vector3();
      torsoBone.getWorldScale(ws);
      const inv = 1 / Math.max(0.001, ws.x);

      const backAttach = new THREE.Group();
      backAttach.scale.setScalar(inv);
      // Posicionada mais baixa nas costas (meio das costas/lombar, bem colada ao colete)
      backAttach.position.set(0, -0.02 * inv, -0.17 * inv);
      torsoBone.add(backAttach);

      backAttach.add(buildTacticalSwatBackpack());

      // Sprite-travesseiro apoiado bem no topo da mochila tática
      spriteBackSlot.position.set(0, 0.23, -0.04);
      spriteBackSlot.scale.setScalar(0.6);
      backAttach.add(spriteBackSlot);
    } else {
      spriteBackSlot.position.set(0, 1.32, 0.25);
      spriteBackSlot.scale.setScalar(0.6);
      modelContainer.add(spriteBackSlot);
    }

    shieldRingMat = new THREE.MeshBasicMaterial({
      color: isLocal ? 0x38bdf8 : 0xf87171,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    });
    const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.46, 16), shieldRingMat);
    baseRing.rotation.x = -Math.PI / 2;
    baseRing.position.y = 0.03;
    root.add(baseRing);
  }

  let currentWeaponKey = '';
  let currentWeaponMesh: THREE.Group | null = null;
  let currentSpriteType = '';
  let currentSuitColor = initialSuitColor;
  let carriedSpriteRig: SpriteRig | null = null;
  let recoil = 0;
  let shootAnimTimer = 0;
  let muzzleTimer = 0;
  const tmpHandWorld = new THREE.Vector3();

  const playClip = (name: string, speed = 1.0) => {
    const next = actions[name];
    if (!next) return;
    next.setEffectiveTimeScale(speed);
    if (activeClip === name) return;
    const prev = actions[activeClip];
    activeClip = name;
    next.reset().setEffectiveWeight(1).play();
    if (prev && prev !== next) {
      prev.crossFadeTo(next, 0.16, false);
    }
  };

  return {
    root,
    setWeapon(weaponId, rarity) {
      const key = `${weaponId}:${rarity}`;
      if (currentWeaponKey === key) return;
      currentWeaponKey = key;
      if (currentWeaponMesh) {
        weaponAnchor.remove(currentWeaponMesh);
      }
      currentWeaponMesh = buildWeapon3D(weaponId, rarity);
      // Empunhadura encaixada direto na palma da mão direita (Hand.R) sem flutuar no ar!
      const zForward = weaponId === 'pistol' ? -0.05 : weaponId === 'smg' ? -0.09 : -0.13;
      currentWeaponMesh.position.set(0, 0.01, zForward);
      weaponAnchor.add(currentWeaponMesh);
      muzzleFlash.position.set(0, 0.04, zForward - (weaponId === 'pistol' ? 0.18 : 0.36));
    },
    setCarriedSprite(spriteType) {
      if (currentSpriteType === spriteType) return;
      currentSpriteType = spriteType;
      spriteBackSlot.clear();
      carriedSpriteRig = null;
      if (spriteType) {
        carriedSpriteRig = createSpriteRig(spriteType as SpriteType);
        spriteBackSlot.add(carriedSpriteRig.root);
      }
    },
    setSuitColor(hexColor) {
      if (!hexColor || currentSuitColor === hexColor || !loadedModel || !useSwat) return;
      currentSuitColor = hexColor;
      applySwatSuitColor(loadedModel, hexColor);
    },
    triggerRecoil() {
      recoil = 1.0;
      shootAnimTimer = 0.22;
      muzzleTimer = 0.055;
      muzzleFlash.visible = true;
      muzzleFlash.rotation.z = Math.random() * Math.PI;
    },
    getMuzzleWorldPosition(out: THREE.Vector3) {
      root.updateMatrixWorld(true);
      return muzzleFlash.getWorldPosition(out);
    },
    updateAnimation(
      dtSec,
      timeSec,
      moveSpeed,
      shieldRatio,
      isGrounded,
      isSliding,
      moveX = 0,
      moveZ = 0,
    ) {
      if (shootAnimTimer > 0) shootAnimTimer -= dtSec;
      if (recoil > 0.001) recoil = Math.max(0, recoil - dtSec * 8.5);
      if (muzzleTimer > 0) {
        muzzleTimer -= dtSec;
        if (muzzleTimer <= 0) muzzleFlash.visible = false;
      }

      // Sempre usa clips armados (Idle_Gun_Pointing / Idle_Gun_Shoot / Run_Shoot)
      // para o braço direito NUNCA soltar a arma ao andar de lado ou de ré!
      if (mixer) {
        if (isSliding) {
          playClip('CharacterArmature|Idle_Gun_Pointing', 1.0);
        } else if (!isGrounded) {
          playClip('CharacterArmature|Run_Shoot', 0.25);
        } else if (moveSpeed > 0.55) {
          const speedScale = THREE.MathUtils.clamp(moveSpeed / 7.8, 0.68, 1.28);
          const reverseSign = moveZ < -0.35 && Math.abs(moveZ) >= Math.abs(moveX) ? -0.82 : 1.0;
          playClip('CharacterArmature|Run_Shoot', speedScale * reverseSign);
        } else if (shootAnimTimer > 0) {
          playClip('CharacterArmature|Idle_Gun_Shoot', 1.45);
        } else {
          playClip('CharacterArmature|Idle_Gun_Pointing', 1.0);
        }
        mixer.update(dtSec);
      }

      // Inclinação dinâmica no Slide, Strafe e Pulo
      const targetTiltX = isSliding ? -0.7 : !isGrounded ? 0.14 : 0;
      const targetTiltZ = isSliding ? 0 : -moveX * 0.07;
      const targetDropY = isSliding ? -0.46 : 0;
      modelContainer.rotation.x = THREE.MathUtils.lerp(modelContainer.rotation.x, targetTiltX, 0.22);
      modelContainer.rotation.z = THREE.MathUtils.lerp(modelContainer.rotation.z, targetTiltZ, 0.18);
      modelContainer.position.y = THREE.MathUtils.lerp(modelContainer.position.y, targetDropY, 0.22);

      // Arma travada exatamente dentro da palma da mão direita (Hand.R)
      if (handBone && loadedModel) {
        root.updateMatrixWorld(true);
        handBone.getWorldPosition(tmpHandWorld);
        root.worldToLocal(tmpHandWorld);
        weaponAnchor.position.set(
          tmpHandWorld.x,
          tmpHandWorld.y + 0.01,
          tmpHandWorld.z + recoil * 0.08,
        );
        weaponAnchor.rotation.set(recoil * 0.16, 0, 0);
      }

      if (shieldRingMat && isLocal) {
        shieldRingMat.color.setHex(shieldRatio > 0.05 ? 0x38bdf8 : 0x334155);
      }

      if (carriedSpriteRig) {
        carriedSpriteRig.update(timeSec, moveSpeed > 7 ? 2.2 : 1.2);
      }
    },
  };
}

// ============================================================================
// 4. PICKUPS NO CHÃO (Armas .glb + Props .glb + Sprites Vivos)
// ============================================================================

export interface WorldPickupRig {
  root: THREE.Group;
  update: (dtSec: number, timeSec: number) => void;
}

export function createWorldPickupRig(
  kind: 'loot' | 'weapon',
  catalogId: string,
  rarity: Rarity,
  weaponId?: WeaponId,
  spriteType?: string,
): WorldPickupRig {
  const root = new THREE.Group();
  const color = new THREE.Color(RARITY_COLORS[rarity] || '#9ca3af');

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.48, 16),
    new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  root.add(ring);

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.2, 1.3, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.18,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  beam.position.y = 0.68;
  root.add(beam);

  if (kind === 'loot' && spriteType) {
    const spriteRig = createSpriteRig(spriteType as SpriteType);
    spriteRig.root.position.y = 0.05;
    root.add(spriteRig.root);
    const phase = Math.random() * Math.PI * 2;
    return {
      root,
      update(dtSec, timeSec) {
        spriteRig.update(timeSec, phase);
        spriteRig.root.rotation.y += dtSec * 0.9;
      },
    };
  }

  const propHolder = new THREE.Group();
  propHolder.position.y = 0.5;
  root.add(propHolder);

  if (kind === 'weapon') {
    const gun = buildWeapon3D(weaponId || 'rifle', rarity);
    gun.scale.setScalar(1.2);
    propHolder.add(gun);
  } else {
    propHolder.add(buildRelic3D(catalogId, color));
  }

  const phase = Math.random() * Math.PI * 2;
  return {
    root,
    update(dtSec, timeSec) {
      propHolder.rotation.y += dtSec * 1.4;
      propHolder.position.y = 0.5 + Math.sin(timeSec * 3.0 + phase) * 0.08;
    },
  };
}

function buildRelic3D(catalogId: string, rarityColor: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  if (catalogId === 'almond_water') {
    const gltf = gltfCache.get('prop_almond');
    if (gltf) {
      const m = gltf.scene.clone(true);
      normalizeModelToMaxDim(m, 0.42);
      stylizePS1Model(m, { tintColor: 0x38bdf8 });
      g.add(m);
      return g;
    }
  }
  if (catalogId === 'industrial_battery') {
    const gltf = gltfCache.get('prop_battery');
    if (gltf) {
      const m = gltf.scene.clone(true);
      normalizeModelToMaxDim(m, 0.46);
      stylizePS1Model(m, { tintColor: 0xc084fc });
      g.add(m);
      return g;
    }
  }
  if (catalogId === 'vhs_tape') {
    const casing = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.06, 0.24),
      applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x18181b })),
    );
    const label = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.065, 0.07),
      new THREE.MeshBasicMaterial({ color: 0x4ade80 }),
    );
    label.position.z = -0.06;
    g.add(casing, label);
    return g;
  }
  if (catalogId === 'fluorescent_bulb') {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.68, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    );
    tube.rotation.z = Math.PI / 3;
    g.add(tube);
    return g;
  }

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.2, 0),
    new THREE.MeshBasicMaterial({ color: rarityColor }),
  );
  const cage = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.38, 0.38),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, wireframe: true }),
  );
  g.add(core, cage);
  return g;
}

// ============================================================================
// 5. 10 ENTIDADES BIZARRAS DE TERROR ANALÓGICO PS1 + ANIMAÇÕES PERTURBADORAS
// ============================================================================

export interface EntityRig {
  root: THREE.Group;
  update: (dtSec: number, timeSec: number, state: string, speed: number, distToPlayer?: number) => void;
}

let cachedPartygoerCalmTex: THREE.CanvasTexture | null = null;
let cachedPartygoerScreamTex: THREE.CanvasTexture | null = null;
function getPartygoerFaceTextures(): { calm: THREE.CanvasTexture; scream: THREE.CanvasTexture } {
  if (cachedPartygoerCalmTex && cachedPartygoerScreamTex) {
    return { calm: cachedPartygoerCalmTex, scream: cachedPartygoerScreamTex };
  }

  const makeFace = (screaming: boolean) => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#cfa936';
    ctx.fillRect(0, 0, 96, 96);
    ctx.fillStyle = 'rgba(40, 22, 12, 0.35)';
    ctx.fillRect(0, 70, 96, 26);

    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(22, 18, 14, screaming ? 28 : 22);
    ctx.fillRect(60, 18, 14, screaming ? 28 : 22);
    ctx.fillStyle = '#120404';
    ctx.fillRect(25, 21, 8, screaming ? 22 : 16);
    ctx.fillRect(63, 21, 8, screaming ? 22 : 16);

    if (screaming) {
      // Boca escancarada sangrenta durante a perseguição
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(48, 66, 26, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090202';
      ctx.beginPath();
      ctx.ellipse(48, 66, 20, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7e5e4';
      for (let tx = 32; tx <= 64; tx += 8) {
        ctx.fillRect(tx - 2, 52, 4, 6);
        ctx.fillRect(tx - 2, 74, 4, 6);
      }
    } else {
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(48, 46, 30, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = '#1c0505';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(48, 46, 30, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  cachedPartygoerCalmTex = makeFace(false);
  cachedPartygoerScreamTex = makeFace(true);
  return { calm: cachedPartygoerCalmTex, scream: cachedPartygoerScreamTex };
}

let cachedGlitchCanvas: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  lastUpdate: number;
  frame: number;
} | null = null;

function getVhsGlitchTexture(timeSec: number): THREE.CanvasTexture {
  if (!cachedGlitchCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    cachedGlitchCanvas = { canvas, ctx, tex, lastUpdate: -1, frame: 0 };
  }
  if (timeSec - cachedGlitchCanvas.lastUpdate > 0.065) {
    cachedGlitchCanvas.lastUpdate = timeSec;
    cachedGlitchCanvas.frame++;
    const { ctx, frame } = cachedGlitchCanvas;
    ctx.clearRect(0, 0, 64, 96);

    for (let y = 4; y < 92; y += 3) {
      const w = y < 26 ? 22 : y < 60 ? 36 : 24;
      const sliceShift = Math.sin(y * 0.25 + frame * 1.9) * 8 + (Math.random() - 0.5) * 10;
      const x = 32 - w / 2 + sliceShift;
      const roll = Math.random();
      ctx.fillStyle =
        roll < 0.24
          ? 'rgba(239, 68, 68, 0.94)'
          : roll < 0.38
            ? 'rgba(255, 255, 255, 0.88)'
            : 'rgba(10, 4, 8, 0.94)';
      ctx.fillRect(x, y, w + (Math.random() - 0.5) * 8, 3);
    }

    // Flashes subliminares raros "RUN" na estática VHS
    if (frame % 23 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('RUN', 32, 52);
    } else {
      ctx.fillStyle = Math.random() > 0.25 ? '#ffffff' : '#ef4444';
      ctx.fillRect(21, 16, 6, 4);
      ctx.fillRect(37, 16, 6, 4);
    }
    cachedGlitchCanvas.tex.needsUpdate = true;
  }
  return cachedGlitchCanvas.tex;
}

export function createEntityRig(kind: EntityKind): EntityRig {
  switch (kind) {
    case 'bacteria':
      return createBacteriaRig();
    case 'camhead':
      return createCamHeadRig();
    case 'watcher':
      return createWatcherRig();
    case 'mannequin':
      return createMannequinRig();
    case 'partygoer':
      return createPartygoerRig();
    case 'glitch_phantom':
      return createGlitchPhantomRig();
    case 'whisper_mouth':
      return createWhisperMouthRig();
    case 'shadow_crowd':
      return createShadowCrowdRig();
    case 'inverted_crawler':
      return createInvertedCrawlerRig();
    case 'smiler':
    default:
      return createSmilerRig();
  }
}

/**
 * 1. THE WATCHER — SÓ O OLHO (GIF Analógico P&B usando a foto anexada!):
 * Zero anéis ou formas extras: apenas o olho humano fotorrealista P&B flutuando no breu,
 * com olhar que vira pros lados e trava em você, piscadas lentas/bruscas e tremor VHS!
 */
function createWatcherRig(): EntityRig {
  const root = new THREE.Group();
  const eyeImg = getWatcherEyeImage();

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  const dynTex = new THREE.CanvasTexture(canvas);
  dynTex.magFilter = THREE.NearestFilter;
  dynTex.minFilter = THREE.NearestFilter;
  dynTex.generateMipmaps = false;
  dynTex.colorSpace = THREE.SRGBColorSpace;

  const spriteMat = new THREE.SpriteMaterial({
    map: dynTex,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const eyeSprite = new THREE.Sprite(spriteMat);
  eyeSprite.position.y = 1.68;
  eyeSprite.scale.set(1.55, 1.55, 1);
  root.add(eyeSprite);

  const seed = Math.random() * 50;
  let lastDraw = -1;

  return {
    root,
    update(_dtSec, timeSec, state) {
      const chasing = state === 'chase';
      const stunned = state === 'stunned';

      // Atualiza o "GIF" do olho em ~16 FPS (textura de fita VHS assombrada)
      if (timeSec - lastDraw >= 0.06) {
        lastDraw = timeSec;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 160, 160);

        if (eyeImg.complete && eyeImg.naturalWidth > 0) {
          // Olhar errático: vira pros lados bruscamente, congela encarando, depois vira de novo
          const gazeStep = Math.floor((timeSec + seed) * (chasing ? 3.2 : 1.1));
          const h1 = Math.sin(gazeStep * 19.37) * 43758.5;
          const frac1 = h1 - Math.floor(h1);
          const lookX = chasing
            ? (frac1 > 0.72 ? (frac1 - 0.86) * 48 : 0) + (Math.random() - 0.5) * 6
            : frac1 < 0.25
              ? -16
              : frac1 < 0.5
                ? 16
                : 0;
          const lookY = chasing ? (Math.random() - 0.5) * 5 : frac1 > 0.78 ? -8 : 0;

          // Escala/abertura + tremor nervoso
          const stretchY = stunned ? 0.2 : chasing ? 1.16 + Math.sin(timeSec * 22) * 0.08 : 1.0;
          const drawW = 148;
          const drawH = 148 * stretchY;
          ctx.drawImage(
            eyeImg,
            80 - drawW / 2 + lookX,
            80 - drawH / 2 + lookY,
            drawW,
            drawH,
          );

          // Piscada realista de pálpebra fechando sobre o olho no preto
          const blinkCycle = (timeSec + seed) % (chasing ? 2.8 : 4.2);
          let lidClosed = 0;
          if (stunned) {
            lidClosed = 0.85;
          } else if (blinkCycle > (chasing ? 2.6 : 3.92)) {
            const p = (blinkCycle - (chasing ? 2.6 : 3.92)) / (chasing ? 0.2 : 0.28);
            lidClosed = Math.sin(p * Math.PI);
          }
          if (lidClosed > 0.02) {
            const coverH = Math.round(80 * lidClosed);
            ctx.fillStyle = '#000000';
            ctx.fillRect(0, 0, 160, coverH);
            ctx.fillRect(0, 160 - coverH, 160, coverH);
          }

          // Ruído VHS sutil em frames raros
          if (chasing && Math.random() < 0.22) {
            ctx.fillStyle = 'rgba(255,255,255,0.16)';
            ctx.fillRect(0, Math.floor(Math.random() * 140), 160, 2);
          }
        }
        dynTex.needsUpdate = true;
      }

      const bob = Math.sin(timeSec * (chasing ? 4.8 : 1.6) + seed) * 0.14;
      const jitterX = chasing && Math.sin(timeSec * 47) > 0.84 ? (Math.random() - 0.5) * 0.26 : 0;
      eyeSprite.position.set(jitterX, 1.68 + bob, 0);
      const sz = stunned ? 0.95 : chasing ? 1.82 + Math.sin(timeSec * 15) * 0.12 : 1.5;
      eyeSprite.scale.set(sz, sz, 1);
    },
  };
}

/**
 * 2. WHISPER MOUTH (NOVO — A Boca P&B no Escuro, mesma estética analógica do Olho e Smiler!):
 * Boca humana granulada P&B gritando e mastigando em stop-motion flutuando na escuridão.
 */
function createWhisperMouthRig(): EntityRig {
  const root = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  sprite.position.y = 1.52;
  sprite.scale.set(1.45, 1.45, 1);
  root.add(sprite);

  const seed = Math.random() * 40;
  let lastDraw = -1;

  return {
    root,
    update(_dtSec, timeSec, state) {
      const chasing = state === 'chase';
      const stunned = state === 'stunned';
      if (timeSec - lastDraw >= 0.075) {
        lastDraw = timeSec;
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, 128, 128);

        // Abertura errática da mandíbula (sussurro lento -> grito escancarado na perseguição!)
        const qt = Math.floor((timeSec + seed) * (chasing ? 11 : 5));
        const openAmt = stunned
          ? 0.08
          : chasing
            ? 0.55 + Math.abs(Math.sin(qt * 1.7)) * 0.45
            : 0.18 + Math.abs(Math.sin(qt * 0.9)) * 0.35;

        const rx = 44 + (chasing ? 6 : 0);
        const ry = Math.max(8, Math.round(44 * openAmt));

        // Contorno pálido granulado dos lábios em P&B
        const grad = ctx.createRadialGradient(64, 64, ry * 0.4, 64, 64, rx + 12);
        grad.addColorStop(0, '#000000');
        grad.addColorStop(0.62, '#a8a8a8');
        grad.addColorStop(0.84, '#444444');
        grad.addColorStop(1, '#000000');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(64, 64, rx + 8, ry + 10, 0, 0, Math.PI * 2);
        ctx.fill();

        // Cavidade negra interior
        ctx.fillStyle = '#000000';
        ctx.beginPath();
        ctx.ellipse(64, 64, rx - 4, ry, 0, 0, Math.PI * 2);
        ctx.fill();

        // Fileiras de dentes humanos irregulares em P&B brilhando no escuro
        ctx.fillStyle = '#e5e5e5';
        for (let i = -3; i <= 3; i++) {
          const tx = 64 + i * 10;
          const curve = (i * i) * 0.65;
          const hTooth = 6 + ((Math.abs(i) * 3) % 4);
          // Dentes superiores
          ctx.fillRect(tx - 3.5, 64 - ry + curve, 7, hTooth);
          // Dentes inferiores
          ctx.fillRect(tx - 3.5, 64 + ry - curve - hTooth, 7, hTooth);
        }

        // Ruído granulado VHS
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        for (let n = 0; n < 24; n++) {
          ctx.fillRect(Math.random() * 128, Math.random() * 128, 2, 2);
        }
        tex.needsUpdate = true;
      }

      sprite.position.set(
        chasing ? (Math.random() - 0.5) * 0.14 : 0,
        1.52 + Math.sin(timeSec * 3.5 + seed) * 0.14,
        0,
      );
      const sc = stunned ? 0.85 : chasing ? 1.72 : 1.38;
      sprite.scale.set(sc, sc * (chasing ? 1.15 : 1.0), 1);
    },
  };
}

/**
 * 3. SHADOW CROWD (NOVO — Os Vultos / 3 Ecos Temporais Sombrios):
 * 3 silhuetas humanas negras translúcidas fora de fase que se separam, flutuam e se fundem
 * com olhos minúsculos brancos fixos em você!
 */
function createShadowCrowdRig(): EntityRig {
  const root = new THREE.Group();
  const ghosts: THREE.Group[] = [];
  const swatGltf = gltfCache.get('player_swat');

  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    if (swatGltf) {
      const m = SkeletonUtils.clone(swatGltf.scene);
      m.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.frustumCulled = false;
          mesh.material = new THREE.MeshBasicMaterial({
            color: i === 0 ? 0x050508 : 0x0d0b14,
            transparent: true,
            opacity: i === 0 ? 0.88 : 0.42,
            depthWrite: i === 0,
          });
        }
      });
      normalizeModelToHeight(m, 2.15 + i * 0.1);
      m.scale.x *= 0.82;
      g.add(m);
    }

    if (i === 0) {
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const eL = new THREE.Mesh(new THREE.SphereGeometry(0.028, 5, 5), eyeMat);
      eL.position.set(-0.07, 1.92, 0.18);
      const eR = eL.clone();
      eR.position.x = 0.07;
      g.add(eL, eR);
    }
    root.add(g);
    ghosts.push(g);
  }

  return {
    root,
    update(_dtSec, timeSec, state) {
      const chasing = state === 'chase';
      const stunned = state === 'stunned';
      const qt = Math.floor(timeSec * (chasing ? 9 : 5)) / (chasing ? 9 : 5);

      ghosts.forEach((g, idx) => {
        if (idx === 0) {
          g.position.y = Math.sin(timeSec * 3.2) * 0.12;
          g.rotation.z = stunned ? Math.sin(timeSec * 35) * 0.25 : Math.sin(qt * 5) * 0.08;
        } else {
          // Ecos laterais que se separam e se juntam em stop-motion
          const spread = stunned ? 1.4 : chasing ? 0.55 + Math.sin(qt * 8 + idx) * 0.35 : 0.35;
          const angle = qt * (idx === 1 ? 2.4 : -2.1) + idx * Math.PI;
          g.position.set(
            Math.cos(angle) * spread,
            Math.sin(qt * 4 + idx) * 0.16,
            Math.sin(angle) * spread * 0.6,
          );
          g.rotation.y = Math.sin(qt * 6 + idx) * 0.35;
        }
      });
    },
  };
}

/**
 * 4. INVERTED CRAWLER (Ponte Invertida estilo O Exorcista — Barriga pra Cima!):
 * Corpo arqueado de barriga para cima suspenso nas 4 extremidades (braços e pernas alcançando o chão)
 * com a cabeça pendurada ao contrário olhando para frente em stop-motion 9 FPS!
 */
function createInvertedCrawlerRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const swatGltf = gltfCache.get('player_swat');
  let armL: THREE.Object3D | null = null;
  let armR: THREE.Object3D | null = null;
  let foreL: THREE.Object3D | null = null;
  let foreR: THREE.Object3D | null = null;
  let legL: THREE.Object3D | null = null;
  let legR: THREE.Object3D | null = null;
  let shinL: THREE.Object3D | null = null;
  let shinR: THREE.Object3D | null = null;
  let torso: THREE.Object3D | null = null;
  let head: THREE.Object3D | null = null;

  if (swatGltf) {
    const model = SkeletonUtils.clone(swatGltf.scene);
    stylizePS1Model(model, {
      tintColor: 0x1e1717,
      tintStrength: 0.9,
      emissiveColor: 0x3b0909,
      emissiveIntensity: 0.22,
    });
    normalizeModelToHeight(model, 1.9);
    // Barriga voltada para CIMA (ponte invertida aranha!), pés e mãos alcançando o piso!
    model.rotation.set(-Math.PI * 0.44, Math.PI, 0);
    model.position.set(0, 0.72, 0.35);
    pivot.add(model);

    armL = model.getObjectByName('UpperArm.L') || null;
    armR = model.getObjectByName('UpperArm.R') || null;
    foreL = model.getObjectByName('LowerArm.L') || null;
    foreR = model.getObjectByName('LowerArm.R') || null;
    legL = model.getObjectByName('UpperLeg.L') || null;
    legR = model.getObjectByName('UpperLeg.R') || null;
    shinL = model.getObjectByName('LowerLeg.L') || null;
    shinR = model.getObjectByName('LowerLeg.R') || null;
    torso = model.getObjectByName('Torso') || null;
    head = model.getObjectByName('Head') || null;
  }

  return {
    root,
    update(_dtSec, timeSec, state) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 38) * 0.32;
        return;
      }
      const chasing = state === 'chase';
      const qt = Math.floor(timeSec * (chasing ? 10 : 6)) / (chasing ? 10 : 6);
      const spd = chasing ? 16 : 7;

      // Arqueamento da ponte subindo e descendo enquanto corre de aranha!
      pivot.position.y = Math.abs(Math.sin(qt * spd)) * (chasing ? 0.16 : 0.06);
      pivot.rotation.z = Math.sin(qt * spd * 0.5) * 0.14;

      if (torso) {
        torso.rotation.x = -0.35 + Math.sin(qt * spd) * 0.12;
      }
      // Braços dobrados para trás alcançando o chão em ponte
      if (armL && armR) {
        armL.rotation.x = 1.75 + Math.sin(qt * spd) * 0.65;
        armR.rotation.x = 1.75 - Math.sin(qt * spd) * 0.65;
        armL.rotation.z = 0.55;
        armR.rotation.z = -0.55;
      }
      if (foreL && foreR) {
        foreL.rotation.x = -0.55;
        foreR.rotation.x = -0.55;
      }
      // Pernas dobradas para baixo apoiadas no chão em galope de aranha
      if (legL && legR) {
        legL.rotation.x = 1.15 - Math.sin(qt * spd) * 0.6;
        legR.rotation.x = 1.15 + Math.sin(qt * spd) * 0.6;
      }
      if (shinL && shinR) {
        shinL.rotation.x = -1.35;
        shinR.rotation.x = -1.35;
      }
      // Cabeça invertida pendurada tremendo enquanto te encara!
      if (head) {
        head.rotation.x = -0.95;
        head.rotation.z = Math.sin(timeSec * 36) * (chasing ? 0.42 : 0.14);
      }
    },
  };
}

/**
 * 5. BACTERIA (Kane Pixels Backrooms — monster_bacteria.glb):
 * Anima sub-partes internas + stop-motion 7-10 FPS + tremores violentos estilo Jacob's Ladder!
 */
function createBacteriaRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const subParts: THREE.Object3D[] = [];
  const gltf = gltfCache.get('monster_bacteria');
  if (gltf) {
    const model = gltf.scene.clone(true);
    stylizePS1Model(model, {
      tintColor: 0x070609,
      tintStrength: 0.96,
      emissiveColor: 0x1a0909,
      emissiveIntensity: 0.18,
    });
    normalizeModelToHeight(model, 2.65);
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) subParts.push(o);
    });
    pivot.add(model);
  }

  return {
    root,
    update(_dtSec, timeSec, state) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 42) * 0.28;
        pivot.scale.set(0.9, 0.85, 0.9);
        return;
      }
      const chasing = state === 'chase';
      const fps = chasing ? 10 : 5.5;
      const qt = Math.floor(timeSec * fps) / fps;
      const spasm = Math.sin(timeSec * 57.0) * (chasing ? 0.1 : 0.02);

      pivot.position.y = Math.abs(Math.sin(qt * (chasing ? 12 : 4))) * (chasing ? 0.22 : 0.06);
      pivot.rotation.x = (chasing ? 0.3 : 0.07) + Math.sin(qt * 17) * 0.09;
      pivot.rotation.z = Math.sin(qt * (chasing ? 9.5 : 3.5)) * (chasing ? 0.26 : 0.1) + spasm;
      const stretch = chasing ? 1.0 + Math.sin(qt * 15) * 0.15 : 1.0;
      pivot.scale.set(1 / Math.sqrt(stretch), stretch, 1.0 + (chasing ? 0.12 : 0));

      // Contorção assíncrona nos próprios fios/membros internos
      subParts.forEach((part, idx) => {
        part.rotation.z = Math.sin(qt * (chasing ? 16 : 5) + idx * 1.7) * (chasing ? 0.14 : 0.04);
      });
    },
  };
}

/**
 * 6. CAMHEAD (Crânio Câmera de Vigilância — monster_crawler.glb):
 * Walk -> Scream -> Grab quando perto (< 4m) + feixe laser vermelho em alerta estroboscópico!
 */
function createCamHeadRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const gltf = gltfCache.get('monster_crawler');
  let mixer: THREE.AnimationMixer | null = null;
  let walkAct: THREE.AnimationAction | null = null;
  let screamAct: THREE.AnimationAction | null = null;
  let grabAct: THREE.AnimationAction | null = null;
  let active: 'walk' | 'scream' | 'grab' = 'walk';

  if (gltf) {
    const model = SkeletonUtils.clone(gltf.scene);
    stylizePS1Model(model, {
      emissiveColor: 0x260606,
      emissiveIntensity: 0.22,
    });
    normalizeModelToHeight(model, 2.15);
    pivot.add(model);

    mixer = new THREE.AnimationMixer(model);
    const wClip = THREE.AnimationClip.findByName(gltf.animations, 'Walk') || gltf.animations[0];
    const sClip = THREE.AnimationClip.findByName(gltf.animations, 'Scream') || wClip;
    const gClip = THREE.AnimationClip.findByName(gltf.animations, 'Grab') || sClip;
    if (wClip) {
      walkAct = mixer.clipAction(wClip);
      walkAct.play();
    }
    if (sClip) screamAct = mixer.clipAction(sClip);
    if (gClip) grabAct = mixer.clipAction(gClip);
  }

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.68, 5.5, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xff1e1e,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 1.85, 2.85);
  pivot.add(beam);

  let stepAcc = 0;

  return {
    root,
    update(dtSec, timeSec, state, _speed, distToPlayer = 99) {
      const chasing = state === 'chase';
      if (state === 'stunned') {
        beam.visible = false;
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.22;
        mixer?.update(dtSec * 0.15);
        return;
      }

      beam.visible = true;
      beam.rotation.z = Math.sin(timeSec * (chasing ? 11 : 2.2)) * 0.24;
      (beam.material as THREE.MeshBasicMaterial).opacity = chasing
        ? 0.28 + Math.sin(timeSec * 28) * 0.14
        : 0.12;

      if (mixer) {
        const nextMode: 'walk' | 'scream' | 'grab' =
          chasing && distToPlayer < 4.5 ? 'grab' : chasing ? 'scream' : 'walk';
        if (nextMode !== active) {
          const prevMap = { walk: walkAct, scream: screamAct, grab: grabAct };
          const prevA = prevMap[active];
          const nextA = prevMap[nextMode];
          active = nextMode;
          if (nextA) {
            nextA.reset().setEffectiveTimeScale(chasing ? 1.55 : 0.85).play();
            if (prevA && prevA !== nextA) prevA.crossFadeTo(nextA, 0.12, false);
          }
        }
        stepAcc += dtSec;
        const stepSize = chasing ? 0.08 : 0.04;
        if (stepAcc >= stepSize) {
          mixer.update(stepAcc);
          stepAcc = 0;
        }
      }
      pivot.rotation.z = chasing ? Math.sin(timeSec * 36) * 0.11 : 0;
    },
  };
}

/**
 * 7. MANNEQUIN (Manequim Sem Rosto — 6 Poses Coreografadas de Ossos Quebrados em 4.5 FPS!):
 */
const MANNEQUIN_POSES = [
  { headZ: 1.65, headX: -0.7, torsoX: -0.45, torsoZ: 0.35, armLX: -1.6, armRX: 0.5, armLZ: 0.9, armRZ: -0.3 },
  { headZ: -1.75, headX: 0.65, torsoX: 0.32, torsoZ: -0.4, armLX: 0.4, armRX: -1.7, armLZ: 0.3, armRZ: -1.1 },
  { headZ: 2.3, headX: -0.3, torsoX: -0.25, torsoZ: 0.15, armLX: -1.3, armRX: -1.3, armLZ: 1.2, armRZ: -1.2 },
  { headZ: -1.2, headX: -0.9, torsoX: -0.55, torsoZ: -0.25, armLX: -2.0, armRX: -0.6, armLZ: 0.4, armRZ: -0.8 },
  { headZ: 1.9, headX: 0.8, torsoX: 0.4, torsoZ: 0.38, armLX: -0.8, armRX: -2.1, armLZ: 1.0, armRZ: -0.4 },
  { headZ: -2.4, headX: -0.5, torsoX: -0.3, torsoZ: -0.18, armLX: -1.5, armRX: -1.5, armLZ: 0.2, armRZ: -0.2 },
];

function createMannequinRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const swatGltf = gltfCache.get('player_swat');
  let headBone: THREE.Object3D | null = null;
  let armL: THREE.Object3D | null = null;
  let armR: THREE.Object3D | null = null;
  let torso: THREE.Object3D | null = null;
  let legL: THREE.Object3D | null = null;
  let legR: THREE.Object3D | null = null;

  if (swatGltf) {
    const model = SkeletonUtils.clone(swatGltf.scene);
    stylizePS1Model(model, {
      tintColor: 0xd6cfc0,
      tintStrength: 0.94,
      emissiveColor: 0x1a1814,
      emissiveIntensity: 0.12,
    });
    normalizeModelToHeight(model, 2.08);
    model.scale.x *= 0.86;
    model.scale.z *= 0.86;
    pivot.add(model);

    headBone = model.getObjectByName('Head') || null;
    armL = model.getObjectByName('UpperArm.L') || null;
    armR = model.getObjectByName('UpperArm.R') || null;
    torso = model.getObjectByName('Torso') || null;
    legL = model.getObjectByName('UpperLeg.L') || null;
    legR = model.getObjectByName('UpperLeg.R') || null;
  }

  const seed = Math.floor(Math.random() * 10);

  return {
    root,
    update(_dtSec, timeSec, state) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.24;
        return;
      }
      const chasing = state === 'chase';
      const step = Math.floor(timeSec * (chasing ? 6.5 : 2.8));
      const pose = MANNEQUIN_POSES[(step + seed) % MANNEQUIN_POSES.length];

      if (headBone) {
        headBone.rotation.z = pose.headZ + (chasing ? Math.sin(timeSec * 48) * 0.18 : 0);
        headBone.rotation.x = pose.headX;
      }
      if (torso) {
        torso.rotation.x = pose.torsoX;
        torso.rotation.z = pose.torsoZ;
      }
      if (armL && armR) {
        armL.rotation.x = pose.armLX;
        armR.rotation.x = pose.armRX;
        armL.rotation.z = pose.armLZ;
        armR.rotation.z = pose.armRZ;
      }
      if (legL && legR) {
        const stride = Math.sin(step * 2.1) * (chasing ? 1.05 : 0.42);
        legL.rotation.x = stride;
        legR.rotation.x = -stride;
      }
      pivot.rotation.z = 0;
    },
  };
}

/**
 * 8. PARTYGOER ('=)' — Level Fun):
 * Troca a máscara '=)' por uma boca sangrenta escancarada ao perseguir + dança macabra!
 */
function createPartygoerRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const swatGltf = gltfCache.get('player_swat');
  let armL: THREE.Object3D | null = null;
  let armR: THREE.Object3D | null = null;
  let legL: THREE.Object3D | null = null;
  let legR: THREE.Object3D | null = null;

  if (swatGltf) {
    const model = SkeletonUtils.clone(swatGltf.scene);
    stylizePS1Model(model, {
      tintColor: 0xd4ad32,
      tintStrength: 0.92,
      emissiveColor: 0x382805,
      emissiveIntensity: 0.16,
    });
    normalizeModelToHeight(model, 2.2);
    model.scale.x *= 0.88;
    pivot.add(model);

    armL = model.getObjectByName('UpperArm.L') || null;
    armR = model.getObjectByName('UpperArm.R') || null;
    legL = model.getObjectByName('UpperLeg.L') || null;
    legR = model.getObjectByName('UpperLeg.R') || null;
  }

  const faces = getPartygoerFaceTextures();
  const maskMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      map: faces.calm,
      emissive: 0x3a2a05,
      emissiveIntensity: 0.35,
    }),
  );
  const mask = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.5, 0.44), maskMat);
  mask.position.set(0, 1.98, 0.04);
  pivot.add(mask);

  return {
    root,
    update(_dtSec, timeSec, state) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.25;
        return;
      }
      const chasing = state === 'chase';
      maskMat.map = chasing ? faces.scream : faces.calm;
      const qt = Math.floor(timeSec * (chasing ? 11 : 6)) / (chasing ? 11 : 6);

      pivot.position.y = Math.abs(Math.sin(qt * (chasing ? 13 : 5))) * (chasing ? 0.3 : 0.1);
      pivot.rotation.z = Math.sin(qt * 8.5) * (chasing ? 0.26 : 0.1);
      mask.rotation.z = Math.sin(qt * 4.5) > 0.35 ? 0.72 : -0.72;

      if (armL && armR) {
        armL.rotation.z = 1.2 + Math.sin(qt * 16) * 0.45;
        armR.rotation.z = -1.2 - Math.sin(qt * 16) * 0.45;
        armL.rotation.x = -0.9;
        armR.rotation.x = -0.9;
      }
      if (legL && legR) {
        const s = Math.sin(qt * (chasing ? 15 : 6)) * 0.9;
        legL.rotation.x = s;
        legR.rotation.x = -s;
      }
    },
  };
}

/**
 * 9. GLITCH PHANTOM (Anomalia Estática VHS Vermelha — Level !):
 */
function createGlitchPhantomRig(): EntityRig {
  const root = new THREE.Group();
  const spriteMat = new THREE.SpriteMaterial({
    map: getVhsGlitchTexture(0),
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.position.y = 1.45;
  sprite.scale.set(1.5, 2.35, 1);
  root.add(sprite);

  return {
    root,
    update(_dtSec, timeSec, state) {
      spriteMat.map = getVhsGlitchTexture(timeSec);
      const chasing = state === 'chase';
      if (state === 'stunned') {
        sprite.scale.set(0.8, 1.3, 1);
        spriteMat.opacity = 0.35;
        return;
      }
      const blink = Math.sin(timeSec * 31) * Math.cos(timeSec * 13);
      spriteMat.opacity = blink > 0.75 ? 0.1 : 0.96;
      sprite.position.x = chasing ? (Math.random() - 0.5) * 0.34 : 0;
      sprite.position.y = 1.45 + Math.sin(timeSec * 16) * 0.14;
      sprite.scale.set(
        chasing ? 1.7 + (Math.random() - 0.5) * 0.35 : 1.35,
        chasing ? 2.55 + (Math.random() - 0.5) * 0.35 : 2.25,
        1,
      );
    },
  };
}

/**
 * 10. THE SMILER (Poolrooms & Level ! — SÓ O SORRISO E OLHOS NA ESCURIDÃO, SEM CONE PRETO!)
 */
function createSmilerRig(): EntityRig {
  const root = new THREE.Group();

  const spriteMat = new THREE.SpriteMaterial({
    map: getSmilerPhotoTexture(),
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const faceSprite = new THREE.Sprite(spriteMat);
  faceSprite.position.y = 1.62;
  faceSprite.scale.set(1.6, 1.6, 1);
  root.add(faceSprite);

  return {
    root,
    update(_dtSec, timeSec, state, _speed, distToPlayer = 99) {
      if (state === 'stunned') {
        const s = 0.85 + Math.sin(timeSec * 35) * 0.12;
        faceSprite.scale.set(s, s, 1);
        faceSprite.position.y = 1.48 + Math.sin(timeSec * 25) * 0.08;
        return;
      }
      const chasing = state === 'chase';
      const closeBoost = chasing && distToPlayer < 6 ? 0.35 : 0;
      const bob = Math.sin(timeSec * (chasing ? 5.6 : 2.1)) * 0.16;
      const pulse = chasing ? 1.88 + closeBoost + Math.sin(timeSec * 16) * 0.2 : 1.48;
      const flicker = chasing && Math.sin(timeSec * 41) > 0.84;
      faceSprite.position.set(
        flicker ? (Math.random() - 0.5) * 0.38 : 0,
        1.62 + bob,
        0,
      );
      faceSprite.scale.set(pulse * (chasing ? 1.16 : 1), pulse, 1);
    },
  };
}
