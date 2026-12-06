import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../world/backroomsGen.js';
import { computeRaidEfficiency, solveKnapsack01, type KnapsackItem } from './knapsack.js';

const makeItem = (id: string, weight: number, value: number): KnapsackItem => ({
  id,
  name: id,
  weight,
  value,
  category: 'relic',
  rarity: 'common',
});

/** Ótimo por força bruta: testa os 2^n subconjuntos (só para n pequeno). */
function bruteForceOptimum(items: KnapsackItem[], capacity: number): number {
  let best = 0;
  const n = items.length;
  for (let mask = 0; mask < 1 << n; mask++) {
    let w = 0;
    let v = 0;
    for (let i = 0; i < n; i++) {
      if (mask & (1 << i)) {
        w += items[i].weight;
        v += items[i].value;
      }
    }
    if (w <= capacity && v > best) best = v;
  }
  return best;
}

function randomInstance(rng: () => number, maxN: number, maxW: number) {
  const n = Math.floor(rng() * (maxN + 1));
  const capacity = Math.floor(rng() * (maxW + 1));
  const items = Array.from({ length: n }, (_, i) =>
    makeItem(`it_${i}`, 1 + Math.floor(rng() * 12), Math.floor(rng() * 400)),
  );
  return { items, capacity };
}

describe('solveKnapsack01: corretude contra força bruta', () => {
  it('bate com a força bruta em 500 instâncias aleatórias (n ≤ 12, W ≤ 30)', () => {
    const rng = mulberry32(20262);
    for (let t = 0; t < 500; t++) {
      const { items, capacity } = randomInstance(rng, 12, 30);
      const res = solveKnapsack01(items, capacity);
      expect(res.maxValue, `instância ${t}`).toBe(bruteForceOptimum(items, capacity));
    }
  });

  it('a solução reconstruída é viável e soma exatamente dp[n][W]', () => {
    const rng = mulberry32(7);
    for (let t = 0; t < 200; t++) {
      const { items, capacity } = randomInstance(rng, 15, 40);
      const res = solveKnapsack01(items, capacity);
      const sumW = res.selectedItems.reduce((a, i) => a + i.weight, 0);
      const sumV = res.selectedItems.reduce((a, i) => a + i.value, 0);
      expect(sumW).toBeLessThanOrEqual(capacity);
      expect(sumW).toBe(res.totalWeight);
      expect(sumV).toBe(res.maxValue);
      expect(res.dpTable[items.length][capacity]).toBe(res.maxValue);
    }
  });
});

describe('solveKnapsack01: estrutura da tabela DP', () => {
  const items = [
    makeItem('a', 3, 85),
    makeItem('b', 4, 140),
    makeItem('c', 5, 155),
    makeItem('d', 2, 50),
  ];
  const W = 9;
  const res = solveKnapsack01(items, W);

  it('tem dimensões (n+1) × (W+1)', () => {
    expect(res.dpTable).toHaveLength(items.length + 1);
    for (const row of res.dpTable) expect(row).toHaveLength(W + 1);
  });

  it('caso base: linha 0 e coluna 0 são zero', () => {
    expect(res.dpTable[0].every((v) => v === 0)).toBe(true);
    expect(res.dpTable.every((row) => row[0] === 0)).toBe(true);
  });

  it('é monotônica não-decrescente em i e em w', () => {
    for (let i = 0; i <= items.length; i++) {
      for (let w = 0; w <= W; w++) {
        if (w > 0) expect(res.dpTable[i][w]).toBeGreaterThanOrEqual(res.dpTable[i][w - 1]);
        if (i > 0) expect(res.dpTable[i][w]).toBeGreaterThanOrEqual(res.dpTable[i - 1][w]);
      }
    }
  });

  it('cada célula satisfaz a recorrência', () => {
    for (let i = 1; i <= items.length; i++) {
      const { weight, value } = items[i - 1];
      for (let w = 0; w <= W; w++) {
        const skip = res.dpTable[i - 1][w];
        const take = weight <= w ? res.dpTable[i - 1][w - weight] + value : -Infinity;
        expect(res.dpTable[i][w]).toBe(Math.max(skip, take));
      }
    }
  });

  it('o caminho de backtracking começa em (n, W) e desconta o peso de cada item levado', () => {
    const path = [...res.backtrackPath].sort((a, b) => b.itemIndex - a.itemIndex);
    expect(path[0]).toMatchObject({ itemIndex: items.length, capacity: W });
    let cap = W;
    for (const step of path) {
      expect(step.capacity).toBe(cap);
      if (step.taken) cap -= items[step.itemIndex - 1].weight;
    }
    expect(cap).toBe(W - res.totalWeight);
  });

  it('escolhidos e descartados particionam a entrada, sem perder nem repetir itens', () => {
    const ids = [...res.selectedItems, ...res.rejectedItems].map((i) => i.id).sort();
    expect(ids).toEqual(items.map((i) => i.id).sort());
  });
});

describe('solveKnapsack01: casos-limite', () => {
  it('nunca escolhe item mais pesado que a capacidade', () => {
    const res = solveKnapsack01([makeItem('pesado', 25, 9999), makeItem('leve', 3, 10)], 20);
    expect(res.selectedItems.map((i) => i.id)).toEqual(['leve']);
    expect(res.maxValue).toBe(10);
  });

  it('quando nenhum item cabe, a mochila fica vazia', () => {
    const res = solveKnapsack01([makeItem('a', 8, 100), makeItem('b', 9, 200)], 7);
    expect(res.maxValue).toBe(0);
    expect(res.selectedItems).toHaveLength(0);
    expect(res.rejectedItems).toHaveLength(2);
  });

  it('quando tudo cabe, leva tudo', () => {
    const items = [makeItem('a', 2, 10), makeItem('b', 3, 20), makeItem('c', 4, 30)];
    const res = solveKnapsack01(items, 9);
    expect(res.maxValue).toBe(60);
    expect(res.totalWeight).toBe(9);
    expect(res.rejectedItems).toHaveLength(0);
  });

  it('item de valor zero não muda o ótimo', () => {
    const base = [makeItem('a', 4, 140), makeItem('b', 6, 190)];
    const withZero = [...base, makeItem('lixo', 1, 0)];
    expect(solveKnapsack01(withZero, 10).maxValue).toBe(solveKnapsack01(base, 10).maxValue);
  });

  it('normaliza entradas inválidas: peso fracionário/zero, valor negativo e capacidade fracionária', () => {
    const res = solveKnapsack01(
      [makeItem('frac', 2.9, 50.7), makeItem('zero', 0, 30), makeItem('neg', 1, -100)],
      3.8,
    );
    expect(res.capacity).toBe(3);
    // frac → w=2, v=50; zero → w=1 (mínimo), v=30; neg → v=0
    expect(res.maxValue).toBe(80);
    expect(res.selectedItems.every((i) => Number.isInteger(i.weight) && i.weight >= 1)).toBe(true);
  });

  it('capacidade negativa é tratada como zero', () => {
    const res = solveKnapsack01([makeItem('a', 1, 10)], -5);
    expect(res.capacity).toBe(0);
    expect(res.maxValue).toBe(0);
  });

  it('não altera o array nem os objetos de entrada', () => {
    const items = [makeItem('a', 2.5, 10), makeItem('b', 3, 20)];
    const snapshot = JSON.parse(JSON.stringify(items));
    solveKnapsack01(items, 5);
    expect(items).toEqual(snapshot);
  });

  it('é determinística: mesma entrada, mesma escolha (inclusive em empates)', () => {
    const items = [makeItem('x', 5, 100), makeItem('y', 5, 100), makeItem('z', 5, 100)];
    const a = solveKnapsack01(items, 10).selectedItems.map((i) => i.id);
    const b = solveKnapsack01(items, 10).selectedItems.map((i) => i.id);
    expect(a).toEqual(b);
    expect(a).toHaveLength(2);
  });

  it('escala para a mochila real do jogo com muitos itens (n=200, W=20) rapidamente', () => {
    const rng = mulberry32(99);
    const items = Array.from({ length: 200 }, (_, i) =>
      makeItem(`i${i}`, 1 + Math.floor(rng() * 8), 20 + Math.floor(rng() * 330)),
    );
    const t0 = performance.now();
    const res = solveKnapsack01(items, 20);
    expect(performance.now() - t0).toBeLessThan(50);
    expect(res.totalWeight).toBeLessThanOrEqual(20);
  });
});

describe('computeRaidEfficiency: casos-limite', () => {
  it('sem nada descoberto (ótimo 0), a eficiência é 100%', () => {
    const s = computeRaidEfficiency(0, [], 20);
    expect(s.optimalValue).toBe(0);
    expect(s.efficiencyPct).toBe(100);
  });

  it('extraiu exatamente o ótimo: 100%', () => {
    const s = computeRaidEfficiency(330, [makeItem('a', 4, 140), makeItem('b', 6, 190)], 10);
    expect(s.efficiencyPct).toBe(100);
  });

  it('nunca passa de 100%, mesmo com valor extraído acima do ótimo', () => {
    const s = computeRaidEfficiency(9999, [makeItem('a', 4, 140)], 10);
    expect(s.efficiencyPct).toBe(100);
  });

  it('extraiu zero com ótimo positivo: 0%', () => {
    const s = computeRaidEfficiency(0, [makeItem('a', 4, 140)], 10);
    expect(s.efficiencyPct).toBe(0);
  });
});
