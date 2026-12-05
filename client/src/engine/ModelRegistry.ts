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
import { getSmilerPhotoTexture } from './TextureFactory.js';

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
    'player',
    'monster_howler',
    'monster_hound',
    'monster_spider',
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
  triggerRecoil: () => void;
  getMuzzleWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  updateAnimation: (
    dtSec: number,
    timeSec: number,
    moveSpeed: number,
    shieldRatio: number,
    isGrounded: boolean,
    isSliding: boolean,
  ) => void;
}

export function createPlayerRig(isLocal: boolean): PlayerRig {
  const root = new THREE.Group();
  const modelContainer = new THREE.Group();
  root.add(modelContainer);

  const gltf = gltfCache.get('player');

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
      tintColor: isLocal ? 0x93c5fd : 0xf87171,
      tintStrength: isLocal ? 0.14 : 0.45,
      emissiveColor: isLocal ? 0x1e3a8a : 0x7f1d1d,
      emissiveIntensity: 0.08,
    });

    normalizeModelToHeight(model, 1.78);
    // Quaternius olha para +Z -> gira PI para olhar para -Z (frente da mira!)
    model.rotation.y = Math.PI;
    modelContainer.add(model);

    mixer = new THREE.AnimationMixer(model);
    for (const clip of gltf.animations) {
      actions[clip.name] = mixer.clipAction(clip);
    }

    const startClip =
      actions['CharacterArmature|Idle_Gun_Pointing'] ||
      actions['CharacterArmature|Idle_Neutral'];
    if (startClip) {
      startClip.play();
      activeClip = startClip.getClip().name;
    }

    handBone = model.getObjectByName('Hand.R') || model.getObjectByName('Weapon') || null;

    // Mochila tática e Sprite presos nas costas do tronco (osso Chest)
    const chestBone = model.getObjectByName('Chest') || model.getObjectByName('Torso');
    const packGltf = gltfCache.get('backpack');
    if (chestBone) {
      model.updateMatrixWorld(true);
      const ws = new THREE.Vector3();
      chestBone.getWorldScale(ws);
      const inv = 1 / Math.max(0.001, ws.x);

      const backAttach = new THREE.Group();
      backAttach.scale.setScalar(inv);
      backAttach.position.set(0, 0.1 * inv, -0.22 * inv);
      chestBone.add(backAttach);

      if (packGltf) {
        const pack = packGltf.scene.clone(true);
        normalizeModelToMaxDim(pack, 0.48);
        stylizePS1Model(pack);
        backAttach.add(pack);
      }

      spriteBackSlot.position.set(0, 0.22, -0.14);
      spriteBackSlot.scale.setScalar(0.65);
      backAttach.add(spriteBackSlot);
    } else {
      spriteBackSlot.position.set(0, 1.45, 0.3);
      spriteBackSlot.scale.setScalar(0.65);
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
      // Empunhadura na mão, cano projetado para -Z (frente)
      const zForward = weaponId === 'pistol' ? -0.12 : -0.22;
      currentWeaponMesh.position.set(0, 0.03, zForward);
      weaponAnchor.add(currentWeaponMesh);
      muzzleFlash.position.set(0, 0.05, zForward - 0.36);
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
    updateAnimation(dtSec, timeSec, moveSpeed, shieldRatio, isGrounded, isSliding) {
      if (shootAnimTimer > 0) shootAnimTimer -= dtSec;
      if (recoil > 0.001) recoil = Math.max(0, recoil - dtSec * 8.5);
      if (muzzleTimer > 0) {
        muzzleTimer -= dtSec;
        if (muzzleTimer <= 0) muzzleFlash.visible = false;
      }

      // Locomoção suave sem alternância buggada:
      // Run_Shoot mantém a arma apontada para frente tanto andando (0.72x) quanto correndo (1.18x)!
      if (mixer) {
        if (isSliding) {
          playClip('CharacterArmature|Idle_Gun_Pointing', 1.0);
        } else if (!isGrounded) {
          playClip('CharacterArmature|Run_Shoot', 0.28);
        } else if (moveSpeed > 0.55) {
          const speedScale = THREE.MathUtils.clamp(moveSpeed / 7.8, 0.65, 1.25);
          playClip('CharacterArmature|Run_Shoot', speedScale);
        } else if (shootAnimTimer > 0) {
          playClip('CharacterArmature|Idle_Gun_Shoot', 1.45);
        } else {
          playClip('CharacterArmature|Idle_Gun_Pointing', 1.0);
        }
        mixer.update(dtSec);
      }

      // Inclinação visual dramática durante o Slide Zero Build
      const targetTiltX = isSliding ? -0.68 : 0;
      const targetDropY = isSliding ? -0.46 : 0;
      modelContainer.rotation.x = THREE.MathUtils.lerp(modelContainer.rotation.x, targetTiltX, 0.22);
      modelContainer.position.y = THREE.MathUtils.lerp(modelContainer.position.y, targetDropY, 0.22);

      // Cola a arma na posição exata do osso da mão direita (Hand.R),
      // mas sempre nivelada olhando EXATAMENTE para frente (-Z) e para cima (+Y)!
      if (handBone && loadedModel) {
        root.updateMatrixWorld(true);
        handBone.getWorldPosition(tmpHandWorld);
        root.worldToLocal(tmpHandWorld);
        weaponAnchor.position.set(
          tmpHandWorld.x,
          tmpHandWorld.y + 0.02,
          tmpHandWorld.z + recoil * 0.1,
        );
        weaponAnchor.rotation.set(recoil * 0.18, 0, 0);
      }

      if (shieldRingMat && isLocal) {
        shieldRingMat.color.setHex(shieldRatio > 0.05 ? 0x38bdf8 : 0x334155);
      }

      if (carriedSpriteRig) {
        carriedSpriteRig.update(timeSec, 1.2);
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
// 5. MONSTROS DE TERROR REAIS PS1 (Ghoul, Crawling Mutated Human, Necromorph, Smiler)
// ============================================================================

export interface EntityRig {
  root: THREE.Group;
  update: (dtSec: number, timeSec: number, state: string, speed: number) => void;
}

export function createEntityRig(kind: EntityKind): EntityRig {
  if (kind === 'smiler') return createSmilerRig();
  if (kind === 'hound') return createHorrorGLBRig('monster_hound', 1.15, 0x3a2626, 1.85);
  if (kind === 'spider') return createHorrorGLBRig('monster_spider', 2.15, 0x2b1414, 1.55);
  return createHorrorGLBRig('monster_howler', 2.2, 0x241c18, 1.6);
}

/**
 * Carrega monstros de terror reais rigged (.glb):
 * - monster_howler.glb = Ghoul assustador (Level 0 / Level Fun)
 * - monster_hound.glb  = Crawling Mutated Human rastejando (Level 1)
 * - monster_spider.glb = Necromorph Slasher abominação (Level 2 / Level Fun)
 */
function createHorrorGLBRig(
  key: string,
  targetHeight: number,
  emissiveTint: number,
  chaseSpeedMult: number,
): EntityRig {
  const root = new THREE.Group();
  const gltf = gltfCache.get(key);

  if (gltf) {
    const model = SkeletonUtils.clone(gltf.scene);
    stylizePS1Model(model, {
      emissiveColor: emissiveTint,
      emissiveIntensity: 0.22,
    });
    normalizeModelToHeight(model, targetHeight);
    root.add(model);

    const mixer = new THREE.AnimationMixer(model);
    const clip = gltf.animations[0];
    const action = clip ? mixer.clipAction(clip) : null;
    if (action) action.play();

    // Sem PointLight por monstro (mantém 60+ FPS garantidos no WebGL!)
    const chaseRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.72, 14),
      new THREE.MeshBasicMaterial({
        color: 0x991b1b,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    chaseRing.rotation.x = -Math.PI / 2;
    chaseRing.position.y = 0.04;
    root.add(chaseRing);

    return {
      root,
      update(dtSec, timeSec, state) {
        if (state === 'stunned') {
          if (action) action.setEffectiveTimeScale(0.15);
          model.rotation.z = Math.sin(timeSec * 36) * 0.2;
          chaseRing.visible = false;
          mixer.update(dtSec);
          return;
        }
        const chasing = state === 'chase';
        model.rotation.z = chasing ? Math.sin(timeSec * 18) * 0.06 : 0;
        chaseRing.visible = chasing;
        if (chasing) {
          const s = 1 + Math.sin(timeSec * 10) * 0.15;
          chaseRing.scale.set(s, s, 1);
        }
        if (action) {
          action.setEffectiveTimeScale(chasing ? chaseSpeedMult : 0.72);
        }
        mixer.update(dtSec);
      },
    };
  }

  return createSmilerRig();
}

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

  const shadow = new THREE.Mesh(
    new THREE.ConeGeometry(0.65, 2.05, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0x020204,
      transparent: true,
      opacity: 0.84,
      side: THREE.DoubleSide,
    }),
  );
  shadow.position.y = 1.05;
  root.add(shadow);

  return {
    root,
    update(_dtSec, timeSec, state) {
      if (state === 'stunned') {
        const s = 0.85 + Math.sin(timeSec * 35) * 0.12;
        faceSprite.scale.set(s, s, 1);
        faceSprite.position.y = 1.48 + Math.sin(timeSec * 25) * 0.08;
        return;
      }
      const chasing = state === 'chase';
      const bob = Math.sin(timeSec * (chasing ? 5.2 : 2.1)) * 0.16;
      const pulse = chasing ? 1.85 + Math.sin(timeSec * 10) * 0.16 : 1.48;
      faceSprite.position.y = 1.62 + bob;
      faceSprite.scale.set(pulse, pulse, 1);
      shadow.rotation.y = timeSec * 1.4;
    },
  };
}
