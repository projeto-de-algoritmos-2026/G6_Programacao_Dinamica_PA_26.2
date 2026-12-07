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
 * 14 níveis clássicos das Backrooms (1 por rádio!):
 * 0: Nível 0 – "O Lobby" (The Lobby)
 * 1: Nível 1 – "Zona Habitável" (Habitable Zone — armazém de concreto & bases M.E.G.)
 * 2: Nível 974 – "A Casa do Kitty" (Kitty's House — casa pastel fofa infinita)
 * 3: Nível 37 – "Poolrooms" (Sublimity — piscinas infinitas de azulejos brancos)
 * 4: Nível Fun (=)) – "Diversão" (salão de festas infantil colorido)
 * 5: Nível ! – "Corra Pela Sua Vida!" (Run For Your Life! — corredor hospitalar vermelho)
 * 6: Nível 94 – "Animação" (Motion — colinas verdes, casas de brinquedo, castelo flutuante & trigais)
 * 7: Nível 3999 – "O Verdadeiro Fim" (fliperama infinito com paredes de vidro para o espaço)
 * 8: Nível 188 – "O Pátio das Janelas" (pátio branco quadrado cheio de janelas iluminadas)
 * 9: Nível 4 – "Escritório Abandonado" (prédio comercial vazio rico em Água de Amêndoas)
 * 10: Nível 5 – "Hotel do Terror" (hotel vintage dos anos 1920)
 * 11: Nível 11 – "A Cidade Infinita" (metrópole interminável a céu aberto)
 * 12: Nível 7 – "Talassofobia" (oceano infinito escuro com passarelas)
 * 13: The End ("O Fim") (biblioteca moderna com computadores de saída falsa)
 * 14: Nível 9 – "Os Subúrbios Noturnos" (bairro suburbano à meia-noite eterna — 13 Angels)
 * 15: Nível 33 – "O Shopping Infinito" (shopping nostálgico dos anos 80 em sépia — Burning Memory)
 * 16: Nível 150 – "A Estufa Solar" (jardim de vidro sob sol artificial ofuscante — Living in the Sunlight)
 */
export type BackroomsZone =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16;

/** Altura arquitetural das paredes por zona (em metros) e se possui céu aberto (sem teto). */
export const ZONE_ARCHITECTURE: Record<
  BackroomsZone,
  { wallHeight: number; openSky: boolean }
> = {
  0: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.0, openSky: false },  // 3.60m — Nível 0: O Lobby
  1: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.4, openSky: false },  // 5.04m — Nível 1: Zona Habitável (armazém de concreto)
  2: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false }, // 3.78m — Nível 974: A Casa do Kitty
  3: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.75, openSky: false }, // 6.30m — Nível 37: Poolrooms
  4: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.3, openSky: false },  // 4.68m — Nível Fun (=))
  5: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false }, // 3.78m — Nível !: Corra Pela Sua Vida!
  6: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.65, openSky: true },  // 5.94m — Nível 94: Animação (céu aberto + castelo flutuante)
  7: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.35, openSky: false }, // 4.86m — Nível 3999: O Verdadeiro Fim (fliperama espacial)
  8: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 2.9, openSky: true },   // 10.44m — Nível 188: O Pátio das Janelas
  9: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.05, openSky: false }, // 3.78m — Nível 4: Escritório Abandonado
  10: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.35, openSky: false }, // 4.86m — Nível 5: Hotel do Terror
  11: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 2.65, openSky: true },  // 9.54m — Nível 11: A Cidade Infinita
  12: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.8, openSky: true },   // 6.48m — Nível 7: Talassofobia (oceano aberto!)
  13: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.45, openSky: false }, // 5.22m — The End ("O Fim" — biblioteca moderna)
  14: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.9, openSky: true },   // 6.84m — Nível 9: Os Subúrbios Noturnos (céu noturno!)
  15: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.65, openSky: false }, // 5.94m — Nível 33: O Shopping Infinito (átrio sépia!)
  16: { wallHeight: GAME_CONSTANTS.WALL_HEIGHT * 1.75, openSky: true },  // 6.30m — Nível 150: A Estufa Solar (céu solar ofuscante!)
};

/** 17 Sprites exclusivos — exatamente 1 por zona das Backrooms (0..16)! */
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
  moveX: number; // -1..1 strafe
  moveZ: number; // -1..1 forward/back
  yaw: number;
  sprint: boolean;
  jump: boolean;
  slide: boolean;
  flashlightOn?: boolean;
  reloading?: boolean;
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
