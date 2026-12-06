import type { Rarity, SpriteType } from '../types/game.js';

export interface KnapsackItem {
  id: string;
  catalogId?: string;
  name: string;
  weight: number;
  value: number;
  category: 'sprite' | 'relic' | 'consumable';
  rarity: Rarity;
  spriteType?: SpriteType;
}

export interface BacktrackStep {
  itemIndex: number; // 1..n
  capacity: number; // 0..W
  taken: boolean;
}

export interface KnapsackResult {
  maxValue: number;
  totalWeight: number;
  capacity: number;
  selectedItems: KnapsackItem[];
  rejectedItems: KnapsackItem[];
  dpTable: number[][];
  backtrackPath: BacktrackStep[];
}

/**
 * Resolve o problema da Mochila 0/1 (Knapsack 0/1) via Programação Dinâmica.
 * Complexidade: Tempo O(n * W) e Espaço O(n * W).
 * Mantém a matriz completa dp[i][w] e o caminho de reconstrução para o Inspector DP.
 */
export function solveKnapsack01(items: KnapsackItem[], capacity: number): KnapsackResult {
  const W = Math.max(0, Math.floor(capacity));
  const normalized = items.map((item) => ({
    ...item,
    weight: Math.max(1, Math.floor(item.weight)),
    value: Math.max(0, Math.floor(item.value)),
  }));
  const n = normalized.length;

  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(W + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    const { weight, value } = normalized[i - 1];
    for (let w = 0; w <= W; w++) {
      if (weight > w) {
        dp[i][w] = dp[i - 1][w];
      } else {
        dp[i][w] = Math.max(dp[i - 1][w], dp[i - 1][w - weight] + value);
      }
    }
  }

  // Reconstrução (backtracking) do subconjunto ótimo
  const selectedItems: KnapsackItem[] = [];
  const rejectedItems: KnapsackItem[] = [];
  const backtrackPath: BacktrackStep[] = [];
  let w = W;

  for (let i = n; i >= 1; i--) {
    const item = normalized[i - 1];
    const taken = w >= item.weight && dp[i][w] !== dp[i - 1][w];
    backtrackPath.push({ itemIndex: i, capacity: w, taken });
    if (taken) {
      selectedItems.push(item);
      w -= item.weight;
    } else {
      rejectedItems.push(item);
    }
  }

  selectedItems.reverse();
  rejectedItems.reverse();
  backtrackPath.reverse();

  return {
    maxValue: dp[n][W],
    totalWeight: selectedItems.reduce((acc, it) => acc + it.weight, 0),
    capacity: W,
    selectedItems,
    rejectedItems,
    dpTable: dp,
    backtrackPath,
  };
}

export interface RaidEfficiencySummary {
  extractedValue: number;
  optimalValue: number;
  efficiencyPct: number;
  optimalResult: KnapsackResult;
}

/**
 * Compara o valor extraído pelo jogador com o máximo teórico calculado por PD
 * considerando todos os itens descobertos durante a raid.
 */
export function computeRaidEfficiency(
  extractedValue: number,
  discoveredItems: KnapsackItem[],
  capacity: number,
): RaidEfficiencySummary {
  const optimalResult = solveKnapsack01(discoveredItems, capacity);
  const optimalValue = optimalResult.maxValue;
  const efficiencyPct =
    optimalValue <= 0 ? 100 : Math.min(100, Math.round((extractedValue / optimalValue) * 100));

  return {
    extractedValue,
    optimalValue,
    efficiencyPct,
    optimalResult,
  };
}

export interface KnapsackCellExplanation {
  i: number;
  w: number;
  value: number;
  /** dp[i-1][w]: não levar o item i. */
  skip: number;
  /** dp[i-1][w - w_i] + v_i, ou null se o item não cabe em w. */
  take: number | null;
  /** Coordenada da célula usada na opção "levar" (dp[i-1][w - w_i]), se houver. */
  takeFrom: { i: number; w: number } | null;
  /** true se levar o item i é estritamente melhor em (i, w). */
  takesItem: boolean;
  itemWeight: number;
  itemValue: number;
}

/**
 * Explica de onde veio o valor de dp[i][w] (para o Inspector passo a passo).
 * Linha 0 e coluna 0 são o caso base.
 */
export function explainKnapsackCell(
  dpTable: number[][],
  items: Array<Pick<KnapsackItem, 'weight' | 'value'>>,
  i: number,
  w: number,
): KnapsackCellExplanation {
  const value = dpTable[i]?.[w] ?? 0;
  if (i === 0) {
    return { i, w, value, skip: 0, take: null, takeFrom: null, takesItem: false, itemWeight: 0, itemValue: 0 };
  }
  const itemWeight = Math.max(1, Math.floor(items[i - 1].weight));
  const itemValue = Math.max(0, Math.floor(items[i - 1].value));
  const skip = dpTable[i - 1][w];
  const fits = itemWeight <= w;
  const take = fits ? dpTable[i - 1][w - itemWeight] + itemValue : null;
  return {
    i,
    w,
    value,
    skip,
    take,
    takeFrom: fits ? { i: i - 1, w: w - itemWeight } : null,
    takesItem: take !== null && take > skip,
    itemWeight,
    itemValue,
  };
}
