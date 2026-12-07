export const GAME_CONSTANTS = {
  GRID_SIZE: 164,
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
  BACKPACK_MAX_OVERLOAD_EXTRA: 14,
  LOOT_INTERACT_RADIUS: 4.5,
  EXTRACTION_RADIUS: 3.2,
  EXTRACTION_COUNTDOWN_SEC: 12,
  RAID_DURATION_SEC: 540,
  TICK_RATE_HZ: 20,
  BLACKOUT_DURATION_SEC: 120,
  SIGNAL_COUNT: 9,
  SIGNAL_RADIUS: 6,
  SIGNAL_CAPTURE_RATIO: 0.6,
  SIGNAL_TUNE_LEAD_SEC: 20,
  SIGNAL_AREA_RATIO: 0.36,
} as const;

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

export type BackroomsZone =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;

export const ZONE_ARCHITECTURE: Record<
  BackroomsZone,
  { wallHeight: number; openSky: boolean }
> = {
  0: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.0, openSky: false },
  1: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.4, openSky: false },
  2: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false },
  3: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.75, openSky: false },
  4: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.3, openSky: false },
  5: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false },
  6: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.65, openSky: true },
  7: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.35, openSky: false },
  8: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 2.9, openSky: true },
  9: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false },
  10: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.35, openSky: false },
  11: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 2.65, openSky: true },
  12: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.8, openSky: true },
  13: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.45, openSky: false },
  14: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.9, openSky: true },
  15: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.65, openSky: false },
  16: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.75, openSky: true },
};

export type SpriteType =
  | 'lobby'
  | 'warehouse'
  | 'kitty'
  | 'pool'
  | 'fun'
  | 'run'
  | 'motion'
  | 'arcade'
  | 'window'
  | 'office'
  | 'hotel'
  | 'metro'
  | 'abyss'
  | 'end'
  | 'suburb'
  | 'mall'
  | 'sunroom';

export type SpriteBehavior = 'flee' | 'attract';

export type SpriteRole = 'survival' | 'pve' | 'pvp';

export type WeaponId = 'pistol' | 'smg' | 'shotgun' | 'rifle';

export type EntityKind =
  | 'bacteria'
  | 'camhead'
  | 'watcher'
  | 'mannequin'
  | 'partygoer'
  | 'smiler'
  | 'glitch_phantom'
  | 'the_locust'
  | 'shadow_crowd'
  | 'inverted_crawler'
  | 'boiled_one'
  | 'kunekune'
  | 'skin_stealer'
  | 'clump'
  | 'drowned_husk'
  | 'false_hydra'
  | 'wretch'
  | 'hound'
  | 'party_host'
  | 'cartoon_cat'
  | 'bridge_worm'
  | 'vita_mimic'
  | 'animation_head'
  | 'siren_head'
  | 'kitty_stalker'
  | 'porcelain_spider'
  | 'stitched_plush'
  | 'hollow_faceling'
  | 'alternate_stalker'
  | 'malo_entity'
  | 'teke_teke'
  | 'duller'
  | 'scp_939'
  | 'the_rake'
  | 'scp_610'
  | 'road_stalker'
  | 'deathmoth_queen'
  | 'tiny_leviathan'
  | 'ningen'
  | 'abyssal_angler'
  | 'scp_3199'
  | 'wendigo'
  | 'weeping_angel'
  | 'sleep_reaper'
  | 'night_ghoul'
  | 'memory_phantom'
  | 'mall_skeleton'
  | 'atrium_mimic'
  | 'sun_scarecrow'
  | 'venus_maw'
  | 'sun_mantis';

export interface PlayerInputMessage {
  seq: number;
  moveX: number;
  moveZ: number;
  yaw: number;
  sprint: boolean;
  jump: boolean;
  slide: boolean;
  flashlightOn?: boolean;
  reloading?: boolean;
  dt?: number;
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
  ads?: boolean;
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
  cooldownRemaining?: number;
  cooldownTotal?: number;
}

export type SignalStatus = 'scheduled' | 'active' | 'done';

export interface SignalEventDTO {
  id: string;
  name: string;
  start: number;
  end: number;
  value: number;
  x: number;
  z: number;
  zone: BackroomsZone;
  rewardCatalogIds: string[];
}

export interface SignalRaidSummary {
  events: SignalEventDTO[];
  capturedIds: string[];
  capturedValue: number;
  optimalValue: number;
  efficiencyPct: number;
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
  signals?: SignalRaidSummary;
}
