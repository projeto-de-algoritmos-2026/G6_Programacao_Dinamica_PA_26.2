import type * as THREE from 'three';
import type { EntityKind } from '@spritebreach/shared';
import {
  createBacteriaRig,
  createMannequinRig,
  createPartygoerRig,
  createWatcherRig,
} from './entityFeaturedRigs.js';
import {
  createBoiledOneRig,
  createKunekuneRig,
  createTheLocustRig,
} from './entitySkeletalRigs.js';
import {
  createCamHeadRig,
  createGlitchPhantomRig,
  createInvertedCrawlerRig,
  createShadowCrowdRig,
  createSmilerRig,
} from './entityAnalogRigs.js';

export interface EntityDeathContext {
  x: number;
  z: number;
  elapsed: number;
  duration: number;
  fallDir: number;
  spawnBlood: (x: number, y: number, z: number, count: number, heavy?: boolean) => void;
  spawnPool: (x: number, z: number, scale: number) => void;
  spawnAsh: (x: number, y: number, z: number, radius: number, count: number) => void;
}

export interface EntityRig {
  root: THREE.Group;
  deathDuration?: number;
  update: (dtSec: number, timeSec: number, state: string, speed: number, distToPlayer?: number) => void;
  updateDeath?: (dtSec: number, timeSec: number, ctx: EntityDeathContext) => void;
}

const ENTITY_FACTORIES: Record<EntityKind, () => EntityRig> = {
  bacteria: createBacteriaRig,
  camhead: createCamHeadRig,
  watcher: createWatcherRig,
  mannequin: createMannequinRig,
  partygoer: createPartygoerRig,
  glitch_phantom: createGlitchPhantomRig,
  the_locust: createTheLocustRig,
  shadow_crowd: createShadowCrowdRig,
  inverted_crawler: createInvertedCrawlerRig,
  boiled_one: createBoiledOneRig,
  kunekune: createKunekuneRig,
  smiler: createSmilerRig,
};

export function createEntityRig(kind: EntityKind): EntityRig {
  return (ENTITY_FACTORIES[kind] ?? createSmilerRig)();
}
