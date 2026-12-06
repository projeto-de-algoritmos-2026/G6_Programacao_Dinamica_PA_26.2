import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS } from '../types/game.js';
import {
  accumulateStormDamage,
  computeStormRadius,
  getFullMapStormRadius,
  getStormCenter,
} from './storm.js';

describe('Tempestade', () => {
  it('antes do Apagão, a zona segura cobre o mapa inteiro, inclusive os cantos', () => {
    const c = getStormCenter();
    const corner = Math.hypot(c.x, c.z);
    for (const t of [GAME_CONSTANTS.RAID_DURATION_SEC, 300, GAME_CONSTANTS.BLACKOUT_DURATION_SEC + 1]) {
      expect(computeStormRadius(t)).toBe(getFullMapStormRadius());
      expect(computeStormRadius(t)).toBeGreaterThan(corner);
    }
  });

  it('durante o Apagão, fecha de forma monotônica até o raio final', () => {
    let prev = Infinity;
    for (let t = GAME_CONSTANTS.BLACKOUT_DURATION_SEC; t >= 0; t -= 5) {
      const r = computeStormRadius(t);
      expect(r).toBeLessThanOrEqual(prev);
      prev = r;
    }
    expect(computeStormRadius(0)).toBe(GAME_CONSTANTS.STORM_END_RADIUS);
    expect(computeStormRadius(-10)).toBe(GAME_CONSTANTS.STORM_END_RADIUS);
  });

  it('acumula o dano fracionário: 1 s a 20 Hz dá exatamente STORM_DAMAGE_PER_SEC', () => {
    const dt = 1 / GAME_CONSTANTS.TICK_RATE_HZ;
    let acc = 0;
    let total = 0;
    for (let i = 0; i < GAME_CONSTANTS.TICK_RATE_HZ * 10; i++) {
      const r = accumulateStormDamage(acc, dt);
      acc = r.accumulator;
      total += r.damage;
      expect(Number.isInteger(r.damage)).toBe(true);
    }
    expect(total).toBe(GAME_CONSTANTS.STORM_DAMAGE_PER_SEC * 10);
  });

  it('não aplica dano negativo nem perde o resto acumulado', () => {
    const r = accumulateStormDamage(0.9, 0.05, 6);
    expect(r.damage).toBe(1);
    expect(r.accumulator).toBeCloseTo(0.2, 6);
    expect(accumulateStormDamage(0, 0, 6)).toEqual({ damage: 0, accumulator: 0 });
  });
});
