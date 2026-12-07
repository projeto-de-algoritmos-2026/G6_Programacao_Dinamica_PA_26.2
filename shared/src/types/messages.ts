import type { KnapsackResult } from '../algorithms/knapsack.js';
import type {
  ActivateSpriteMessage,
  DropItemMessage,
  OptimizeKnapsackMessage,
  PickupItemMessage,
  PlayerInputMessage,
  RaidReport,
  ShootMessage,
  StartExtractionMessage,
  WeaponId,
} from './game.js';

export interface ClientMessages {
  input: PlayerInputMessage;
  shoot: ShootMessage;
  reload_complete: Record<string, never>;
  pickup: PickupItemMessage;
  drop_item: DropItemMessage;
  optimize_knapsack: OptimizeKnapsackMessage;
  activate_sprite: ActivateSpriteMessage;
  start_extraction: StartExtractionMessage;
}

export interface ToastMessage {
  type: 'info' | 'warning' | 'alert';
  message: string;
}

export interface HitFeedbackMessage {
  targetType: 'player' | 'entity';
  damage: number;
}

export interface ShotFxMessage {
  shooterId: string;
  x: number;
  z: number;
  dx: number;
  dz: number;
  weaponId: WeaponId;
}

export interface EntityHitMessage {
  entityId: string;
  x: number;
  z: number;
  dirX: number;
  dirZ: number;
  fatal: boolean;
}

export interface SpriteFlashMessage {
  x: number;
  z: number;
  color: string;
}

export interface PvpEffectMessage {
  kind: 'flashbang' | 'jammed' | 'baited' | 'siphoned';
  durationMs?: number;
}

export interface ServerMessages {
  toast: ToastMessage;
  hit_feedback: HitFeedbackMessage;
  knapsack_result: KnapsackResult;
  raid_report: RaidReport;
  shot_fx: ShotFxMessage;
  sprite_flash: SpriteFlashMessage;
  pvp_effect: PvpEffectMessage;
  entity_hit: EntityHitMessage;
}

export interface RaidJoinOptions {
  nickname: string;
  suitColor: string;
  soloMode: boolean;
  seed?: number;
  starterSpriteId?: string;
}
