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
  createRoadStalkerRig,
  createCamHeadRig,
  createGlitchPhantomRig,
  createInvertedCrawlerRig,
  createShadowCrowdRig,
  createSmilerRig,
} from './entityAnalogRigs.js';
import {
  createBridgeWormRig,
  createCartoonCatRig,
  createClumpRig,
  createDrownedHuskRig,
  createFalseHydraRig,
  createHoundRig,
  createPartyHostRig,
  createSkinStealerRig,
  createVitaMimicRig,
  createWretchRig,
} from './entityRigsBatchA.js';
import {
  createAlternateStalkerRig,
  createAnimationHeadRig,
  createDullerRig,
  createHollowFacelingRig,
  createKittyStalkerRig,
  createMaloEntityRig,
  createPorcelainSpiderRig,
  createScp939Rig,
  createSirenHeadRig,
  createStitchedPlushRig,
  createTekeTekeRig,
} from './entityRigsBatchB.js';
import {
  createAbyssalAnglerRig,
  createDeathmothQueenRig,
  createNingenRig,
  createScp3199Rig,
  createScp610Rig,
  createTheRakeRig,
  createTinyLeviathanRig,
  createWendigoRig,
} from './entityRigsBatchC.js';
import {
  createAtriumMimicRig,
  createMallSkeletonRig,
  createMemoryPhantomRig,
  createNightGhoulRig,
  createSleepReaperRig,
  createSunMantisRig,
  createSunScarecrowRig,
  createVenusMawRig,
  createWeepingAngelRig,
} from './entityRigsBatchD.js';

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
  skin_stealer: createSkinStealerRig,
  clump: createClumpRig,
  drowned_husk: createDrownedHuskRig,
  false_hydra: createFalseHydraRig,
  wretch: createWretchRig,
  hound: createHoundRig,
  party_host: createPartyHostRig,
  cartoon_cat: createCartoonCatRig,
  bridge_worm: createBridgeWormRig,
  vita_mimic: createVitaMimicRig,
  animation_head: createAnimationHeadRig,
  siren_head: createSirenHeadRig,
  kitty_stalker: createKittyStalkerRig,
  porcelain_spider: createPorcelainSpiderRig,
  stitched_plush: createStitchedPlushRig,
  hollow_faceling: createHollowFacelingRig,
  alternate_stalker: createAlternateStalkerRig,
  malo_entity: createMaloEntityRig,
  teke_teke: createTekeTekeRig,
  duller: createDullerRig,
  scp_939: createScp939Rig,
  the_rake: createTheRakeRig,
  scp_610: createScp610Rig,
  road_stalker: createRoadStalkerRig,
  deathmoth_queen: createDeathmothQueenRig,
  tiny_leviathan: createTinyLeviathanRig,
  ningen: createNingenRig,
  abyssal_angler: createAbyssalAnglerRig,
  scp_3199: createScp3199Rig,
  wendigo: createWendigoRig,
  weeping_angel: createWeepingAngelRig,
  sleep_reaper: createSleepReaperRig,
  night_ghoul: createNightGhoulRig,
  memory_phantom: createMemoryPhantomRig,
  mall_skeleton: createMallSkeletonRig,
  atrium_mimic: createAtriumMimicRig,
  sun_scarecrow: createSunScarecrowRig,
  venus_maw: createVenusMawRig,
  sun_mantis: createSunMantisRig,
};

export const ALL_ENTITY_KINDS = Object.keys(ENTITY_FACTORIES) as EntityKind[];

export function createEntityRig(kind: EntityKind): EntityRig {
  return (ENTITY_FACTORIES[kind] ?? createSmilerRig)();
}
