import { describe, expect, it } from 'vitest';
import { LOOT_CATALOG } from '../items/catalog.js';
import { GAME_CONSTANTS } from '../types/game.js';
import { generateBackroomsMap, worldToGrid } from './backroomsGen.js';
import {
  SIGNAL_REWARD_POOL,
  generateSignalEvents,
  planRemainingSignalRoute,
  type SignalWithStatus,
} from './signalEvents.js';
import { solveWeightedIntervalScheduling } from '../algorithms/weightedInterval.js';

describe('generateSignalEvents', () => {
  const map = generateBackroomsMap(1337);

  it('é determinístico para a mesma seed', () => {
    expect(generateSignalEvents(map)).toEqual(generateSignalEvents(generateBackroomsMap(1337)));
  });

  it('não altera a geração do mapa (usa um fluxo aleatório separado)', () => {
    const before = Array.from(generateBackroomsMap(1337).walls);
    generateSignalEvents(map);
    expect(Array.from(generateBackroomsMap(1337).walls)).toEqual(before);
  });

  it('gera janelas válidas dentro da raid, em células de piso', () => {
    for (const seed of [1, 99, 4242, 777777]) {
      const m = generateBackroomsMap(seed);
      const events = generateSignalEvents(m);
      expect(events).toHaveLength(GAME_CONSTANTS.SIGNAL_COUNT);
      for (const ev of events) {
        expect(ev.start).toBeGreaterThanOrEqual(0);
        expect(ev.end).toBeGreaterThan(ev.start);
        expect(ev.end).toBeLessThanOrEqual(GAME_CONSTANTS.RAID_DURATION_SEC);
        const g = worldToGrid(ev.x, ev.z, m.cellSize);
        expect(m.walls[g.gz * m.size + g.gx]).toBe(0);
      }
    }
  });

  it('os sinais ficam na região central do mapa', () => {
    for (const seed of [1, 42, 1337, 98765]) {
      const m = generateBackroomsMap(seed);
      const center = (m.size * m.cellSize) / 2;
      const maxDist = center * GAME_CONSTANTS.SIGNAL_AREA_RATIO + m.cellSize;
      for (const ev of generateSignalEvents(m)) {
        expect(Math.hypot(ev.x - center, ev.z - center)).toBeLessThanOrEqual(maxDist);
      }
    }
  });

  it('toda zona tem recompensas, e todas existem no catálogo', () => {
    for (let zone = 0; zone <= 8; zone++) {
      const pool = SIGNAL_REWARD_POOL[zone as keyof typeof SIGNAL_REWARD_POOL];
      expect(pool.length).toBeGreaterThan(0);
      for (const id of pool) expect(LOOT_CATALOG[id], id).toBeDefined();
    }
  });

  it('o valor de cada sinal é a soma das recompensas que ele solta', () => {
    for (const ev of generateSignalEvents(map)) {
      const sum = ev.rewardCatalogIds.reduce((acc, id) => acc + LOOT_CATALOG[id].value, 0);
      expect(ev.value).toBe(sum);
      expect(ev.rewardCatalogIds.length).toBeGreaterThan(0);
    }
  });

  it('em geral existem conflitos: o ótimo da PD não consegue levar todos os sinais', () => {
    let seedsWithConflict = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const events = generateSignalEvents(generateBackroomsMap(seed));
      const res = solveWeightedIntervalScheduling(events);
      const total = events.reduce((acc, e) => acc + e.value, 0);
      if (res.maxValue < total) seedsWithConflict++;
    }
    expect(seedsWithConflict).toBeGreaterThan(25);
  });
});

describe('planRemainingSignalRoute', () => {
  const sig = (id: string, start: number, end: number, value: number, status: SignalWithStatus['status'] = 'scheduled'): SignalWithStatus => ({
    id, name: id, start, end, value, x: 0, z: 0, zone: 0, rewardCatalogIds: [], status,
  });

  it('ignora sinais encerrados, ativos e que já abriram', () => {
    const events = [sig('velho', 0, 20, 999, 'done'), sig('agora', 30, 60, 999, 'active'), sig('futuro', 80, 100, 10)];
    const plan = planRemainingSignalRoute(events, 40);
    expect(plan.selected.map((s) => s.id)).toEqual(['futuro']);
  });

  it('sintonizado em X, a rota começa por X e só considera o que abre depois de X', () => {
    const events = [
      sig('X', 50, 80, 10),
      sig('conflita', 70, 120, 500),
      sig('depois', 80, 110, 20),
    ];
    const plan = planRemainingSignalRoute(events, 40, 'X');
    expect(plan.selected.map((s) => s.id)).toEqual(['X', 'depois']);
    expect(plan.maxValue).toBe(30);
  });
});
