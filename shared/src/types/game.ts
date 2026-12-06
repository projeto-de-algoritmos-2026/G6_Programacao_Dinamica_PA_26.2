export const GAME_CONSTANTS = {
  GRID_SIZE: 112,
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
  RAID_DURATION_SEC: 420,
  TICK_RATE_HZ: 20,
  /** Últimos segundos da raid: fase de Apagão, quando a Tempestade fecha. */
  BLACKOUT_DURATION_SEC: 120,
  /** Raio final da zona segura no fim da raid. */
  STORM_END_RADIUS: 24,
  /** Dano por segundo para quem fica fora da zona segura. */
  STORM_DAMAGE_PER_SEC: 6,
  /** Sinais Liminais (Weighted Interval Scheduling) */
  SIGNAL_COUNT: 9,
  SIGNAL_RADIUS: 6,
  /** Fração mínima da janela que o jogador precisa passar sintonizado para capturar. */
  SIGNAL_CAPTURE_RATIO: 0.6,
  /** Antecedência (s) com que dá para sintonizar um sinal antes de a janela abrir. */
  SIGNAL_TUNE_LEAD_SEC: 20,
  /** Sinais nascem a até essa fração do meio-mapa a partir do centro (~80 m). */
  SIGNAL_AREA_RATIO: 0.36,
} as const;

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary' | 'mythic';

/**
 * 9 níveis liminares distintos das Backrooms:
 * 0: Level 0 — The Lobby (corredores infinitos amarelos fluorescentes)
 * 1: Level 1 — The Dead Mall (shopping liminal abandonado de pé-direito duplo com claraboia)
 * 2: Level 2 — Pipe Dreams (corredores baixos e claustrofóbicos de tubulações)
 * 3: Level 37 — Poolrooms (salões aquáticos amplos e muito iluminados)
 * 4: Level Fun (=)) (salões festivos macabros & labirinto de divisórias)
 * 5: Level ! — Run For Your Life (corredores hospitalares vermelhos de emergência)
 * 6: Level 94 — Motion (campo aberto de trigo a céu aberto com casas brancas surreais)
 * 7: Level 6 — Lights Out / Boiled Broadcast (bunker escuro quase breu & estática CRT)
 * 8: Level 188 — The Courtyard (pátio brutalista colossal a céu aberto cercado de janelas)
 */
export type BackroomsZone = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Altura arquitetural das paredes por zona (em metros) e se possui céu aberto (sem teto). */
export const ZONE_ARCHITECTURE: Record<
  BackroomsZone,
  { wallHeight: number; openSky: boolean }
> = {
  0: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.0, openSky: false },  // 3.60m — Escritório clássico
  1: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 2.15, openSky: false }, // 7.74m — Dead Mall com átrio alto
  2: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 0.86, openSky: false }, // 3.10m — Túneis baixos de canos
  3: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.75, openSky: false }, // 6.30m — Salões altos das Poolrooms
  4: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.3, openSky: false },  // 4.68m — Salão de festas
  5: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false }, // 3.78m — Corredor hospitalar Level !
  6: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.65, openSky: true },  // 5.94m — Casas surreais sob céu aberto
  7: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 0.94, openSky: false }, // 3.38m — Bunker CRT opressivo
  8: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 2.9, openSky: true },   // 10.44m — Fachadas de janelas sob céu aberto
};

export type SpriteType =
  | 'water'
  | 'air'
  | 'light'
  | 'liminal_gold'
  | 'hazmat'
  | 'neru'
  | 'pipe'
  | 'party'
  | 'scarecrow';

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
  | 'kunekune';

export interface PlayerInputMessage {
  seq: number;
  moveX: number; // -1..1 strafe
  moveZ: number; // -1..1 forward/back
  yaw: number;
  sprint: boolean;
  jump: boolean;
  slide: boolean;
  flashlightOn?: boolean;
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
}

export type SignalStatus = 'scheduled' | 'active' | 'done';

/** Sinal Liminal: um intervalo [start, end) da raid, com valor, para o Weighted Interval Scheduling. */
export interface SignalEventDTO {
  id: string;
  name: string;
  /** Segundos desde o início da raid. */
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
  /** Desempenho nos Sinais Liminais (Weighted Interval Scheduling). */
  signals?: SignalRaidSummary;
}
