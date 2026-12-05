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
