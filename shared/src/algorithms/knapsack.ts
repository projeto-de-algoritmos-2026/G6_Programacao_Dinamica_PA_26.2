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
 * Resolve o problema da Mochila 0/1 (Knapsack 0/1) via Programação Dinâmica,
 * respeitando a restrição de no máximo 1 Sprite equipado por vez (Multiple-Choice 0/1).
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

  // dp0[i][w]: melhor valor sem nenhum Sprite; dp1[i][w]: melhor valor com no máximo 1 Sprite
  const dp0: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(W + 1).fill(0));
  const dp1: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(W + 1).fill(0));

  for (let i = 1; i <= n; i++) {
    const { weight, value, category } = normalized[i - 1];
    const isSprite = category === 'sprite';
    for (let w = 0; w <= W; w++) {
      if (isSprite) {
        dp0[i][w] = dp0[i - 1][w];
        dp1[i][w] =
          weight > w ? dp1[i - 1][w] : Math.max(dp1[i - 1][w], dp0[i - 1][w - weight] + value);
      } else if (weight > w) {
        dp0[i][w] = dp0[i - 1][w];
        dp1[i][w] = dp1[i - 1][w];
      } else {
        dp0[i][w] = Math.max(dp0[i - 1][w], dp0[i - 1][w - weight] + value);
        dp1[i][w] = Math.max(dp1[i - 1][w], dp1[i - 1][w - weight] + value);
      }
    }
  }

  // Reconstrução (backtracking) do subconjunto ótimo garantindo no máximo 1 Sprite
  const selectedItems: KnapsackItem[] = [];
  const rejectedItems: KnapsackItem[] = [];
  const backtrackPath: BacktrackStep[] = [];
  let w = W;
  let canUseSprite = true;

  for (let i = n; i >= 1; i--) {
    const item = normalized[i - 1];
    const isSprite = item.category === 'sprite';
    let taken = false;

    if (isSprite) {
      if (
        canUseSprite &&
        w >= item.weight &&
        dp1[i][w] === dp0[i - 1][w - item.weight] + item.value &&
        dp1[i][w] !== dp1[i - 1][w]
      ) {
        taken = true;
        canUseSprite = false;
      }
    } else {
      const table = canUseSprite ? dp1 : dp0;
      if (w >= item.weight && table[i][w] !== table[i - 1][w]) {
        taken = true;
      }
    }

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
    maxValue: dp1[n][W],
    totalWeight: selectedItems.reduce((acc, it) => acc + it.weight, 0),
    capacity: W,
    selectedItems,
    rejectedItems,
    dpTable: dp1,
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
