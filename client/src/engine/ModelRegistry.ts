/**
 * Barrel público de modelos 3D PS1 (modularizado por SRP em ./models/*).
 */
export { preloadAllModels } from './models/assetCache.js';
export { createSpriteRig, type SpriteRig } from './models/spriteRig.js';
export { buildWeapon3D, createPlayerRig, type PlayerRig } from './models/playerRig.js';
export { buildRadio3D, type RadioVisual } from './models/radioModels.js';
export { createWorldPickupRig, type WorldPickupRig } from './models/pickupRig.js';
export { ALL_ENTITY_KINDS, createEntityRig, type EntityRig } from './models/entityRigs.js';
