import { describe, expect, it } from 'vitest';
import {
  computeRaidEfficiency,
  solveKnapsack01,
  type KnapsackItem,
} from './knapsack.js';

const makeItem = (id: string, weight: number, value: number): KnapsackItem => ({
  id,
  name: id,
  weight,
  value,
  category: 'relic',
  rarity: 'rare',
});

describe('solveKnapsack01', () => {
  it('lida com lista vazia e capacidade zero', () => {
    const emptyRes = solveKnapsack01([], 20);
    expect(emptyRes.maxValue).toBe(0);
    expect(emptyRes.selectedItems).toHaveLength(0);

    const zeroCap = solveKnapsack01([makeItem('a', 3, 100)], 0);
    expect(zeroCap.maxValue).toBe(0);
    expect(zeroCap.selectedItems).toHaveLength(0);
  });

  it('supera estratégia gulosa (razão valor/peso e maior valor) em instância clássica', () => {
    // Capacidade W = 10
    // Guloso por razão v/w pega Bateria (w=6, v=190, razão=31.67) e não cabe mais Lâmpada (w=5) -> 190
    // PD pega 2x Lâmpada (w=5, v=155 -> w=10, v=310)
    const items: KnapsackItem[] = [
      makeItem('bateria_industrial', 6, 190),
      makeItem('lampada_1', 5, 155),
      makeItem('lampada_2', 5, 155),
      makeItem('agua_amendoa', 2, 50),
    ];

    const res = solveKnapsack01(items, 10);
    expect(res.maxValue).toBe(310);
    expect(res.totalWeight).toBe(10);
    expect(res.selectedItems.map((i) => i.id)).toEqual(['lampada_1', 'lampada_2']);
    expect(res.dpTable[items.length][10]).toBe(310);
  });

  it('mantém consistência entre backtracking, itens selecionados e dpTable', () => {
    const items: KnapsackItem[] = [
      makeItem('sprite_water', 4, 140),
      makeItem('sprite_air', 3, 120),
      makeItem('sprite_light', 4, 165),
      makeItem('cubo_liminal', 8, 310),
      makeItem('sprite_liminal_gold', 7, 350),
      makeItem('vhs', 3, 85),
    ];

    const res = solveKnapsack01(items, 15);
    const sumVal = res.selectedItems.reduce((acc, i) => acc + i.value, 0);
    const sumWeight = res.selectedItems.reduce((acc, i) => acc + i.weight, 0);

    expect(sumVal).toBe(res.maxValue);
    expect(sumWeight).toBe(res.totalWeight);
    expect(sumWeight).toBeLessThanOrEqual(15);
    expect(res.backtrackPath).toHaveLength(items.length);

    const takenCount = res.backtrackPath.filter((step) => step.taken).length;
    expect(takenCount).toBe(res.selectedItems.length);
  });

  it('executa rapidamente para n=50, W=100 (< 15ms)', () => {
    const items: KnapsackItem[] = Array.from({ length: 50 }, (_, idx) =>
      makeItem(`item_${idx}`, (idx % 9) + 1, (idx * 17) % 300 + 20),
    );
    const start = performance.now();
    const res = solveKnapsack01(items, 100);
    const elapsed = performance.now() - start;

    expect(res.maxValue).toBeGreaterThan(0);
    expect(elapsed).toBeLessThan(15);
  });

  it('calcula eficiência pós-raid corretamente', () => {
    const discovered = [
      makeItem('a', 4, 140),
      makeItem('b', 6, 190),
      makeItem('c', 5, 155),
    ];
    const summary = computeRaidEfficiency(190, discovered, 10);
    expect(summary.optimalValue).toBe(330); // a + b = 330 (w=4+6=10)
    expect(summary.efficiencyPct).toBe(58);
  });
});
