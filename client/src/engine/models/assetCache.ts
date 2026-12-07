import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { applyPS1Material } from '../PS1Renderer.js';
import { assetUrl } from '../../assetUrl.js';

const ps1LambertCache = new Map<number, THREE.MeshLambertMaterial>();

export function getCachedPS1Lambert(hex: number): THREE.MeshLambertMaterial {
  let mat = ps1LambertCache.get(hex);
  if (!mat) {
    mat = applyPS1Material(new THREE.MeshLambertMaterial({ color: hex }));
    ps1LambertCache.set(hex, mat);
  }
  return mat;
}

const loader = new GLTFLoader();
export const gltfCache = new Map<string, GLTF | null>();
const gltfPending = new Map<string, Promise<GLTF | null>>();

function loadGLTF(key: string): Promise<GLTF | null> {
  if (gltfCache.has(key)) return Promise.resolve(gltfCache.get(key) ?? null);
  if (gltfPending.has(key)) return gltfPending.get(key)!;

  const promise = new Promise<GLTF | null>((resolve) => {
    loader.load(
      assetUrl(`/models/${key}.glb`),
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

const CORE_MODEL_KEYS = [
  'player_swat',
  'player',
  'weapon_pistol',
  'weapon_smg',
  'weapon_shotgun',
  'weapon_rifle',
  'prop_almond',
  'prop_battery',
  'monster_bacteria',
  'monster_skin_stealer',
  'monster_clump',
];

async function fetchManifestKeys(): Promise<string[]> {
  const baseKeys = [
    ...CORE_MODEL_KEYS,
    'monster_crawler',
    'monster_partygoer',
    'monster_kunekune',
    'monster_boiled',
    'monster_locust',
    'monster_mannequin',
  ];
  let extraKeys: string[] = [];
  try {
    const res = await fetch('/models/manifest.json');
    if (res.ok) {
      const data = (await res.json()) as { models?: unknown };
      if (Array.isArray(data.models)) {
        extraKeys = data.models.filter((m): m is string => typeof m === 'string' && m.length > 0);
      }
    }
  } catch {
  }
  return [...new Set([...baseKeys, ...extraKeys])];
}

export async function preloadCoreModels(): Promise<void> {
  await Promise.all(CORE_MODEL_KEYS.map((k) => loadGLTF(k)));
}

let bgPreloadPromise: Promise<void> | null = null;

export function preloadRemainingModelsInBackground(onModelLoaded?: (key: string) => void): Promise<void> {
  if (bgPreloadPromise) return bgPreloadPromise;
  bgPreloadPromise = (async () => {
    const allKeys = await fetchManifestKeys();
    const pending = allKeys.filter((k) => !gltfCache.has(k));
    const concurrency = 2;
    let cursor = 0;
    const worker = async () => {
      while (cursor < pending.length) {
        const key = pending[cursor++];
        const loaded = await loadGLTF(key);
        if (loaded) onModelLoaded?.(key);
      }
    };
    await Promise.all(Array.from({ length: concurrency }, () => worker()));
  })();
  return bgPreloadPromise;
}

export async function preloadAllModels(): Promise<void> {
  const allKeys = await fetchManifestKeys();
  await Promise.all(allKeys.map((k) => loadGLTF(k)));
}

export function stylizePS1Model(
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

export function normalizeModelToHeight(model: THREE.Object3D, targetHeight: number): number {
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

export function normalizeModelToMaxDim(model: THREE.Object3D, targetMaxDim: number): void {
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

