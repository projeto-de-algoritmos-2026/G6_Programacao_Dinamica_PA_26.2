import { describe, expect, it } from 'vitest';
import { explainKnapsackCell, solveKnapsack01, type KnapsackItem } from './knapsack.js';

const item = (id: string, weight: number, value: number): KnapsackItem => ({
  id,
  name: id,
  weight,
  value,
  category: 'relic',
  rarity: 'common',
});

describe('explainKnapsackCell', () => {
  const items = [item('a', 3, 85), item('b', 4, 140), item('c', 5, 155)];
  const { dpTable } = solveKnapsack01(items, 9);

  it('linha 0 é caso base', () => {
    const e = explainKnapsackCell(dpTable, items, 0, 5);
    expect(e).toMatchObject({ value: 0, take: null, takesItem: false });
  });

  it('item que não cabe: só existe a opção pular', () => {
    const e = explainKnapsackCell(dpTable, items, 3, 4); // c pesa 5 > 4
    expect(e.take).toBeNull();
    expect(e.takeFrom).toBeNull();
    expect(e.value).toBe(e.skip);
  });

  it('o valor da célula é sempre o máximo entre as duas opções', () => {
    for (let i = 1; i <= items.length; i++) {
      for (let w = 0; w <= 9; w++) {
        const e = explainKnapsackCell(dpTable, items, i, w);
        expect(e.value).toBe(Math.max(e.skip, e.take ?? -Infinity));
        expect(e.takesItem).toBe(e.take !== null && e.take > e.skip);
        if (e.takeFrom) expect(e.takeFrom).toEqual({ i: i - 1, w: w - items[i - 1].weight });
      }
    }
  });

  it('dp[3][9]: levar c (155 + dp[2][4] = 295) vence pular (dp[2][9] = 225)', () => {
    const e = explainKnapsackCell(dpTable, items, 3, 9);
    expect(e.skip).toBe(225); // a + b
    expect(e.take).toBe(155 + dpTable[2][4]); // 155 + 140 = 295
    expect(e.takesItem).toBe(true);
    expect(e.value).toBe(295);
  });
});
