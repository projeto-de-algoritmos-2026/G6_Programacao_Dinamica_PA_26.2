import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../world/backroomsGen.js';
import {
  computeP,
  intervalsCompatible,
  solveWeightedIntervalScheduling,
  type WeightedInterval,
} from './weightedInterval.js';

const iv = (id: string, start: number, end: number, value: number): WeightedInterval => ({
  id,
  start,
  end,
  value,
});

function bruteForce(items: WeightedInterval[]): number {
  let best = 0;
  const n = items.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    const chosen = items.filter((_, i) => mask & (1 << i));
    let ok = true;
    for (let a = 0; a < chosen.length && ok; a++) {
      for (let b = a + 1; b < chosen.length && ok; b++) {
        if (!intervalsCompatible(chosen[a], chosen[b])) ok = false;
      }
    }
    if (ok) best = Math.max(best, chosen.reduce((acc, it) => acc + it.value, 0));
  }
  return best;
}

describe('solveWeightedIntervalScheduling', () => {
  it('resolve o exemplo clássico do Kleinberg & Tardos (fig. 6.2)', () => {
    // valores 2, 4, 4, 7, 2, 1 → ótimo 8 (intervalos 1, 3 e 5)
    const items = [
      iv('1', 0, 3, 2),
      iv('2', 1, 5, 4),
      iv('3', 4, 6, 4),
      iv('4', 2, 9, 7),
      iv('5', 7, 10, 2),
      iv('6', 8, 11, 1),
    ];
    const res = solveWeightedIntervalScheduling(items);
    expect(res.p).toEqual([0, 0, 0, 1, 0, 3, 3]);
    expect(res.M).toEqual([0, 2, 4, 6, 7, 8, 8]);
    expect(res.maxValue).toBe(8);
    expect(res.selected.map((s) => s.id)).toEqual(['1', '3', '5']);
  });

  it('o guloso por término mais cedo ou por maior valor não é ótimo, mas a PD é', () => {
    // guloso por valor pega [0,10) v=10; guloso por término pega [0,2) e [2,4)... = 3
    // ótimo: [0,5) v=6 + [5,10) v=6 = 12
    const items = [iv('longo', 0, 10, 10), iv('a', 0, 5, 6), iv('b', 5, 10, 6), iv('c', 0, 2, 1), iv('d', 2, 4, 2)];
    const res = solveWeightedIntervalScheduling(items);
    expect(res.maxValue).toBe(12);
    expect(res.selected.map((s) => s.id).sort()).toEqual(['a', 'b']);
  });

  it('intervalos que só encostam (f_i = s_j) são compatíveis', () => {
    const res = solveWeightedIntervalScheduling([iv('a', 0, 5, 3), iv('b', 5, 9, 4)]);
    expect(res.maxValue).toBe(7);
    expect(res.selected).toHaveLength(2);
  });

  it('lida com lista vazia, intervalos degenerados e valores negativos', () => {
    expect(solveWeightedIntervalScheduling([]).maxValue).toBe(0);
    const res = solveWeightedIntervalScheduling([
      iv('zero', 3, 3, 100), // duração zero: ignorado
      iv('invertido', 5, 2, 100), // fim antes do início: ignorado
      iv('neg', 0, 4, -50), // valor negativo vira 0 e não é escolhido
      iv('ok', 1, 2, 7),
    ]);
    expect(res.maxValue).toBe(7);
    expect(res.selected.map((s) => s.id)).toEqual(['ok']);
    expect(res.sorted.map((s) => s.id).sort()).toEqual(['neg', 'ok']);
  });

  it('bate com a força bruta em 400 instâncias aleatórias (n ≤ 12)', () => {
    const rng = mulberry32(6201);
    for (let t = 0; t < 400; t++) {
      const n = Math.floor(rng() * 13);
      const items = Array.from({ length: n }, (_, i) => {
        const s = Math.floor(rng() * 40);
        return iv(`i${i}`, s, s + 1 + Math.floor(rng() * 15), Math.floor(rng() * 50));
      });
      const res = solveWeightedIntervalScheduling(items);
      expect(res.maxValue, `instância ${t}`).toBe(bruteForce(items));
    }
  });

  it('a solução reconstruída é compatível dois a dois e soma M[n]', () => {
    const rng = mulberry32(42);
    for (let t = 0; t < 200; t++) {
      const items = Array.from({ length: 30 }, (_, i) => {
        const s = rng() * 300;
        return iv(`i${i}`, s, s + 5 + rng() * 60, Math.floor(rng() * 400));
      });
      const res = solveWeightedIntervalScheduling(items);
      for (let a = 0; a < res.selected.length; a++) {
        for (let b = a + 1; b < res.selected.length; b++) {
          expect(intervalsCompatible(res.selected[a], res.selected[b])).toBe(true);
        }
      }
      expect(res.selected.reduce((acc, s) => acc + s.value, 0)).toBe(res.maxValue);
      expect(res.selected.length + res.rejected.length).toBe(res.sorted.length);
    }
  });

  it('M é não-decrescente e cada M[j] satisfaz a recorrência', () => {
    const rng = mulberry32(3);
    const items = Array.from({ length: 25 }, (_, i) => {
      const s = Math.floor(rng() * 100);
      return iv(`i${i}`, s, s + 1 + Math.floor(rng() * 30), Math.floor(rng() * 90));
    });
    const { sorted, p, M } = solveWeightedIntervalScheduling(items);
    expect(M[0]).toBe(0);
    for (let j = 1; j <= sorted.length; j++) {
      expect(M[j]).toBeGreaterThanOrEqual(M[j - 1]);
      expect(M[j]).toBe(Math.max(sorted[j - 1].value + M[p[j]], M[j - 1]));
    }
  });

  it('p(j) por busca binária coincide com a busca linear', () => {
    const rng = mulberry32(11);
    for (let t = 0; t < 100; t++) {
      const items = Array.from({ length: 1 + Math.floor(rng() * 40) }, (_, i) => {
        const s = Math.floor(rng() * 60);
        return iv(`i${i}`, s, s + 1 + Math.floor(rng() * 20), 1);
      }).sort((a, b) => a.end - b.end);
      const p = computeP(items);
      for (let j = 1; j <= items.length; j++) {
        let expected = 0;
        for (let i = j - 1; i >= 1; i--) {
          if (items[i - 1].end <= items[j - 1].start) {
            expected = i;
            break;
          }
        }
        expect(p[j]).toBe(expected);
      }
    }
  });

  it('escala para n = 10 000 em poucos milissegundos (O(n log n))', () => {
    const rng = mulberry32(77);
    const items = Array.from({ length: 10_000 }, (_, i) => {
      const s = rng() * 1e6;
      return iv(`i${i}`, s, s + 1 + rng() * 5000, Math.floor(rng() * 1000));
    });
    const t0 = performance.now();
    const res = solveWeightedIntervalScheduling(items);
    expect(performance.now() - t0).toBeLessThan(200);
    expect(res.maxValue).toBeGreaterThan(0);
  });

  it('não altera a entrada', () => {
    const items = [iv('b', 3, 6, 2), iv('a', 0, 4, 5)];
    const snapshot = JSON.parse(JSON.stringify(items));
    solveWeightedIntervalScheduling(items);
    expect(items).toEqual(snapshot);
  });
});
