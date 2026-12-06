import { GAME_CONSTANTS } from '../types/game.js';

/** Centro do mapa (no plano XZ), para onde a Tempestade fecha. */
export function getStormCenter(): { x: number; z: number } {
  const c = (GAME_CONSTANTS.GRID_SIZE * GAME_CONSTANTS.CELL_SIZE) / 2;
  return { x: c, z: c };
}

/** Raio que cobre o mapa inteiro (até os cantos), com folga. */
export function getFullMapStormRadius(): number {
  const c = (GAME_CONSTANTS.GRID_SIZE * GAME_CONSTANTS.CELL_SIZE) / 2;
  return Math.hypot(c, c) + 12;
}

/**
 * Raio da Tempestade em função do tempo restante de raid: cobre o mapa todo
 * até o Apagão (últimos BLACKOUT_DURATION_SEC) e então fecha linearmente até
 * STORM_END_RADIUS.
 */
export function computeStormRadius(timeRemainingSec: number): number {
  const full = getFullMapStormRadius();
  const blackout = GAME_CONSTANTS.BLACKOUT_DURATION_SEC;
  if (timeRemainingSec > blackout) return full;
  const progress = 1 - Math.max(0, timeRemainingSec) / blackout;
  const end = GAME_CONSTANTS.STORM_END_RADIUS;
  return Math.max(end, full - progress * (full - end));
}

/**
 * Dano acumulado da Tempestade: o servidor roda a 20 Hz, então 6 HP/s viram
 * 0,3 HP por tick. Arredondar a cada tick dava 0, ou 1 com Math.max, o que
 * resultava em 20 HP/s. Aqui o resto fracionário é guardado entre os ticks.
 *
 * Retorna o dano inteiro a aplicar neste tick e o novo acumulador.
 */
export function accumulateStormDamage(
  accumulator: number,
  dtSec: number,
  damagePerSec: number = GAME_CONSTANTS.STORM_DAMAGE_PER_SEC,
): { damage: number; accumulator: number } {
  const total = accumulator + damagePerSec * dtSec;
  // o epsilon evita perder 1 HP por erro de ponto flutuante (0.3 * 10 = 2.9999…)
  const damage = Math.floor(total + 1e-9);
  return { damage, accumulator: Math.max(0, total - damage) };
}
