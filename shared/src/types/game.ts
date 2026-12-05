export const GAME_CONSTANTS = {
  GRID_SIZE: 56,
  CELL_SIZE: 4,
  WALL_HEIGHT: 3.6,
  PLAYER_RADIUS: 0.45,
  PLAYER_HEIGHT: 1.78,
  WALK_SPEED: 6.2,
  SPRINT_SPEED: 9.8,
  SLIDE_SPEED: 13.8,
  SLIDE_DURATION_MS: 800,
  SLIDE_COOLDOWN_MS: 1100,
  JUMP_VELOCITY: 8.6,
  GRAVITY: -24.0,
  MAX_HP: 100,
  MAX_SHIELD: 50,
  SHIELD_REGEN_DELAY_MS: 5000,
  SHIELD_REGEN_PER_SEC: 10,
  MAX_STAMINA: 100,
  BACKPACK_CAPACITY: 20,
  LOOT_INTERACT_RADIUS: 4.5,
  EXTRACTION_RADIUS: 3.2,
  EXTRACTION_COUNTDOWN_SEC: 12,
  RAID_DURATION_SEC: 360,
  TICK_RATE_HZ: 20,
} as const;

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

/**
 * 6 níveis distintos das Backrooms:
 * 0: Level 0 — The Lobby (amarelo clássico)
 * 1: Level 1 — Habitable Zone (concreto úmido)
 * 2: Level 2 — Pipe Dreams (canos enferrujados)
 * 3: Level 37 — Poolrooms (azulejos brancos/ciano)
 * 4: Level Fun (=)) (festa macabra)
 * 5: Level ! — Run For Your Life (corredor vermelho de emergência / núcleo mítico)
 */
export type BackroomsZone = 0 | 1 | 2 | 3 | 4 | 5;

export type SpriteType = 'water' | 'air' | 'light' | 'liminal_gold';

export type WeaponId = 'pistol' | 'smg' | 'shotgun' | 'rifle';

export type EntityKind =
  | 'bacteria'
  | 'camhead'
  | 'watcher'
  | 'mannequin'
  | 'partygoer'
  | 'smiler'
  | 'glitch_phantom'
  | 'whisper_mouth'
  | 'shadow_crowd'
  | 'inverted_crawler';

export interface PlayerInputMessage {
  seq: number;
  moveX: number; // -1..1 strafe
  moveZ: number; // -1..1 forward/back
  yaw: number;
  sprint: boolean;
  jump: boolean;
  slide: boolean;
}

export interface ShootMessage {
  yaw: number;
  pitch: number;
  originX: number;
  originY: number;
  originZ: number;
  dirX: number;
  dirY: number;
  dirZ: number;
}

export interface OptimizeKnapsackMessage {
  nearbyItemIds: string[];
}

export interface PickupItemMessage {
  worldItemId: string;
}

export interface DropItemMessage {
  instanceId: string;
}

export interface ActivateSpriteMessage {
  instanceId: string;
}

export interface StartExtractionMessage {
  extractionId: string;
}

export interface BackpackItemDTO {
  instanceId: string;
  catalogId: string;
  name: string;
  weight: number;
  value: number;
  category: 'sprite' | 'relic' | 'consumable';
  rarity: Rarity;
  spriteType?: SpriteType;
}

export interface RaidReport {
  extracted: boolean;
  reason: 'extracted' | 'eliminated' | 'blackout' | 'disconnected';
  extractedValue: number;
  optimalValue: number;
  efficiencyPct: number;
  extractedItems: BackpackItemDTO[];
  discoveredItems: BackpackItemDTO[];
  capacity: number;
  kills: number;
  durationSec: number;
}
