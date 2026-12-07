import type { EntityKind } from '@spritebreach/shared';
import type { PlayerSchema } from '../schema/RaidState.js';

export interface PlayerSensoryInfo {
  flashlightOn: boolean;
  vx: number;
  vz: number;
  isSprinting: boolean;
  isSliding: boolean;
  isStealthed?: boolean;
}

export interface EntityRuntime {
  stunnedUntil: number;
  alertedUntil: number;
  targetX: number;
  targetZ: number;
  attackCooldownUntil: number;
  patrolTimer: number;
  stareSec: number;
  rageUntil: number;
  phaseTimer: number;
  specialCooldownUntil: number;
  flankSign: number;
  homeX: number;
  homeZ: number;
  chargeDirX: number;
  chargeDirZ: number;
  locustPhase: 'ambush' | 'windup' | 'lunge';
  locustPhaseUntil: number;
  attackAnimUntil: number;
  actionPhase: 'idle' | 'windup' | 'lunge' | 'recover';
  actionPhaseUntil: number;
  fleeUntil: number;
  damageAccum: number;
  glitchChargeSec: number;
  glitchBurstUntil: number;
  stalkStage: number;
  peekX: number;
  peekZ: number;
  peekRetargetAt: number;
  eyeContactUntil: number;
  lastHintByPlayer: Map<string, number>;
}

export interface EntityStatsConfig {
  patrolSpeed: number;
  chaseSpeed: number;
  sightRange: number;
  damage: number;
  maxHp: number;
  attackRange: number;
}

export const ENTITY_CONFIG: Record<EntityKind, EntityStatsConfig> = {
  // 12 espécies existentes (HP reforçado ~1.8x para criar tensão real de sobrevivência!)
  bacteria: { patrolSpeed: 2.2, chaseSpeed: 9.4, sightRange: 3.2, damage: 26, maxHp: 280, attackRange: 2.0 },
  camhead: { patrolSpeed: 2.3, chaseSpeed: 6.4, sightRange: 26, damage: 22, maxHp: 260, attackRange: 1.95 },
  watcher: { patrolSpeed: 2.4, chaseSpeed: 7.4, sightRange: 30, damage: 20, maxHp: 245, attackRange: 2.1 },
  mannequin: { patrolSpeed: 0.0, chaseSpeed: 11.5, sightRange: 28, damage: 28, maxHp: 260, attackRange: 1.95 },
  partygoer: { patrolSpeed: 2.2, chaseSpeed: 8.6, sightRange: 24, damage: 26, maxHp: 320, attackRange: 2.1 },
  smiler: { patrolSpeed: 2.5, chaseSpeed: 9.8, sightRange: 25, damage: 36, maxHp: 310, attackRange: 2.1 },
  glitch_phantom: { patrolSpeed: 2.6, chaseSpeed: 7.8, sightRange: 24, damage: 25, maxHp: 270, attackRange: 2.15 },
  the_locust: { patrolSpeed: 0.0, chaseSpeed: 14.5, sightRange: 16, damage: 32, maxHp: 310, attackRange: 2.2 },
  shadow_crowd: { patrolSpeed: 2.4, chaseSpeed: 7.4, sightRange: 24, damage: 23, maxHp: 275, attackRange: 2.0 },
  inverted_crawler: { patrolSpeed: 2.8, chaseSpeed: 8.4, sightRange: 20, damage: 24, maxHp: 245, attackRange: 1.95 },
  boiled_one: { patrolSpeed: 1.4, chaseSpeed: 3.2, sightRange: 28, damage: 32, maxHp: 520, attackRange: 2.25 },
  kunekune: { patrolSpeed: 0.0, chaseSpeed: 7.8, sightRange: 36, damage: 30, maxHp: 350, attackRange: 2.2 },

  // 30 espécies por nível das Backrooms:
  skin_stealer: { patrolSpeed: 2.4, chaseSpeed: 10.5, sightRange: 22, damage: 28, maxHp: 360, attackRange: 2.1 },
  clump: { patrolSpeed: 1.2, chaseSpeed: 9.2, sightRange: 18, damage: 30, maxHp: 300, attackRange: 2.3 },
  drowned_husk: { patrolSpeed: 2.0, chaseSpeed: 10.5, sightRange: 20, damage: 27, maxHp: 330, attackRange: 2.1 },
  false_hydra: { patrolSpeed: 0.8, chaseSpeed: 4.5, sightRange: 24, damage: 34, maxHp: 460, attackRange: 4.2 },
  wretch: { patrolSpeed: 3.0, chaseSpeed: 11.8, sightRange: 24, damage: 24, maxHp: 235, attackRange: 2.0 },
  hound: { patrolSpeed: 3.2, chaseSpeed: 12.6, sightRange: 24, damage: 28, maxHp: 270, attackRange: 2.15 },
  party_host: { patrolSpeed: 0.9, chaseSpeed: 2.4, sightRange: 22, damage: 35, maxHp: 620, attackRange: 2.7 },
  cartoon_cat: { patrolSpeed: 2.6, chaseSpeed: 10.2, sightRange: 26, damage: 36, maxHp: 390, attackRange: 3.8 },
  bridge_worm: { patrolSpeed: 0.0, chaseSpeed: 9.6, sightRange: 18, damage: 38, maxHp: 375, attackRange: 2.35 },
  vita_mimic: { patrolSpeed: 0.0, chaseSpeed: 9.8, sightRange: 22, damage: 31, maxHp: 340, attackRange: 2.1 },
  animation_head: { patrolSpeed: 2.2, chaseSpeed: 8.5, sightRange: 28, damage: 29, maxHp: 310, attackRange: 2.1 },
  siren_head: { patrolSpeed: 2.0, chaseSpeed: 6.2, sightRange: 34, damage: 45, maxHp: 740, attackRange: 3.2 },
  kitty_stalker: { patrolSpeed: 1.6, chaseSpeed: 5.8, sightRange: 28, damage: 40, maxHp: 560, attackRange: 2.5 },
  porcelain_spider: { patrolSpeed: 3.2, chaseSpeed: 11.4, sightRange: 22, damage: 22, maxHp: 220, attackRange: 2.3 },
  stitched_plush: { patrolSpeed: 0.0, chaseSpeed: 7.2, sightRange: 20, damage: 33, maxHp: 410, attackRange: 2.2 },
  hollow_faceling: { patrolSpeed: 1.5, chaseSpeed: 9.0, sightRange: 24, damage: 26, maxHp: 290, attackRange: 2.1 },
  alternate_stalker: { patrolSpeed: 1.8, chaseSpeed: 8.8, sightRange: 28, damage: 30, maxHp: 350, attackRange: 2.25 },
  malo_entity: { patrolSpeed: 2.1, chaseSpeed: 9.5, sightRange: 26, damage: 29, maxHp: 330, attackRange: 2.15 },
  teke_teke: { patrolSpeed: 2.8, chaseSpeed: 11.6, sightRange: 22, damage: 32, maxHp: 255, attackRange: 2.4 },
  duller: { patrolSpeed: 2.4, chaseSpeed: 8.9, sightRange: 24, damage: 25, maxHp: 300, attackRange: 2.05 },
  scp_939: { patrolSpeed: 2.5, chaseSpeed: 9.8, sightRange: 4.0, damage: 34, maxHp: 430, attackRange: 2.5 },
  the_rake: { patrolSpeed: 3.0, chaseSpeed: 10.8, sightRange: 22, damage: 29, maxHp: 275, attackRange: 2.15 },
  scp_610: { patrolSpeed: 1.8, chaseSpeed: 5.4, sightRange: 22, damage: 33, maxHp: 520, attackRange: 2.35 },
  road_stalker: { patrolSpeed: 2.0, chaseSpeed: 6.4, sightRange: 28, damage: 34, maxHp: 480, attackRange: 2.4 },
  deathmoth_queen: { patrolSpeed: 2.6, chaseSpeed: 9.4, sightRange: 26, damage: 30, maxHp: 355, attackRange: 2.5 },
  tiny_leviathan: { patrolSpeed: 2.4, chaseSpeed: 8.2, sightRange: 30, damage: 48, maxHp: 820, attackRange: 3.4 },
  ningen: { patrolSpeed: 2.0, chaseSpeed: 7.6, sightRange: 28, damage: 34, maxHp: 490, attackRange: 3.2 },
  abyssal_angler: { patrolSpeed: 0.4, chaseSpeed: 9.8, sightRange: 22, damage: 31, maxHp: 325, attackRange: 2.3 },
  scp_3199: { patrolSpeed: 3.0, chaseSpeed: 10.4, sightRange: 24, damage: 31, maxHp: 360, attackRange: 2.15 },
  wendigo: { patrolSpeed: 2.6, chaseSpeed: 11.0, sightRange: 28, damage: 37, maxHp: 440, attackRange: 2.35 },

  // 9 espécies de Analog Horror (Nível 9, Nível 33 e Nível 150):
  weeping_angel: { patrolSpeed: 1.8, chaseSpeed: 4.8, sightRange: 28, damage: 28, maxHp: 450, attackRange: 2.2 },
  sleep_reaper: { patrolSpeed: 2.0, chaseSpeed: 8.2, sightRange: 28, damage: 38, maxHp: 520, attackRange: 2.65 },
  night_ghoul: { patrolSpeed: 2.2, chaseSpeed: 11.2, sightRange: 26, damage: 29, maxHp: 315, attackRange: 2.15 },
  memory_phantom: { patrolSpeed: 2.0, chaseSpeed: 12.8, sightRange: 30, damage: 42, maxHp: 600, attackRange: 2.5 },
  mall_skeleton: { patrolSpeed: 2.0, chaseSpeed: 9.4, sightRange: 26, damage: 27, maxHp: 310, attackRange: 2.1 },
  atrium_mimic: { patrolSpeed: 1.8, chaseSpeed: 6.8, sightRange: 24, damage: 30, maxHp: 415, attackRange: 2.35 },
  sun_scarecrow: { patrolSpeed: 1.4, chaseSpeed: 10.2, sightRange: 26, damage: 30, maxHp: 375, attackRange: 2.25 },
  venus_maw: { patrolSpeed: 2.2, chaseSpeed: 8.6, sightRange: 26, damage: 34, maxHp: 400, attackRange: 2.3 },
  sun_mantis: { patrolSpeed: 2.5, chaseSpeed: 9.2, sightRange: 28, damage: 33, maxHp: 365, attackRange: 2.35 },
};

/** Produto escalar entre a direção de visão do jogador (frente = -sin, -cos) e a direção até a entidade. */
export function playerLookDot(player: PlayerSchema, ex: number, ez: number): number {
  const dx = ex - player.x;
  const dz = ez - player.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return 1;
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  return (fwdX * dx + fwdZ * dz) / dist;
}
