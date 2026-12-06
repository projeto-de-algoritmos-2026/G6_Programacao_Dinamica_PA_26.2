/**
 * Weighted Interval Scheduling (Agendamento de Intervalos com Pesos) via
 * Programação Dinâmica (Kleinberg & Tardos, cap. 6.1).
 *
 * Dados n intervalos [s_j, f_j) com valor v_j, escolher um subconjunto de
 * intervalos dois a dois compatíveis (sem sobreposição) com soma de valores
 * máxima. Dois intervalos são compatíveis quando um termina antes, ou
 * exatamente quando, o outro começa (f_i <= s_j).
 *
 * Com os intervalos ordenados por término (f_1 <= f_2 <= ... <= f_n):
 *   p(j) = maior índice i < j compatível com j (0 se não houver)
 *   M[0] = 0
 *   M[j] = max(v_j + M[p(j)], M[j-1])
 *
 * Complexidade: O(n log n) para ordenar e calcular p(j) por busca binária,
 * O(n) para preencher M e O(n) para reconstruir a solução.
 */

export interface WeightedInterval {
  id: string;
  name?: string;
  start: number;
  end: number;
  value: number;
}

export interface WisBacktrackStep {
  /** Índice j (1..n) na ordem por término. */
  j: number;
  /** Valor de levar j: v_j + M[p(j)]. */
  takeValue: number;
  /** Valor de pular j: M[j-1]. */
  skipValue: number;
  taken: boolean;
}

export interface WisResult<T extends WeightedInterval = WeightedInterval> {
  /** Intervalos ordenados por término, sorted[0] = intervalo 1 da recorrência. */
  sorted: T[];
  /** p[j] para j = 0..n (p[0] = 0 por convenção). */
  p: number[];
  /** Tabela da PD: M[j] para j = 0..n. */
  M: number[];
  maxValue: number;
  selected: T[];
  rejected: T[];
  /** Passos da reconstrução, de j = n até j = 1 (na ordem em que foram visitados). */
  backtrackPath: WisBacktrackStep[];
}

/** Dois intervalos são compatíveis se não se sobrepõem (encostar é permitido). */
export function intervalsCompatible(a: WeightedInterval, b: WeightedInterval): boolean {
  return a.end <= b.start || b.end <= a.start;
}

/**
 * Para cada j (1..n), o maior i < j com sorted[i-1].end <= sorted[j-1].start.
 * Como os términos estão ordenados, isso é uma busca binária.
 */
export function computeP(sorted: WeightedInterval[]): number[] {
  const n = sorted.length;
  const p = new Array<number>(n + 1).fill(0);
  for (let j = 1; j <= n; j++) {
    const start = sorted[j - 1].start;
    let lo = 0;
    let hi = j - 1; // busca em sorted[0 .. j-2], ou seja, índices 1..j-1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (sorted[mid - 1].end <= start) lo = mid;
      else hi = mid - 1;
    }
    p[j] = lo;
  }
  return p;
}

export function solveWeightedIntervalScheduling<T extends WeightedInterval>(
  intervals: readonly T[],
): WisResult<T> {
  const valid = intervals
    .filter((it) => Number.isFinite(it.start) && Number.isFinite(it.end) && it.end > it.start)
    .map((it) => ({ ...it, value: Math.max(0, it.value) }));

  // Ordena por término; empates por início e depois por id, para ser determinístico.
  const sorted = [...valid].sort(
    (a, b) => a.end - b.end || a.start - b.start || a.id.localeCompare(b.id),
  );
  const n = sorted.length;
  const p = computeP(sorted);

  const M = new Array<number>(n + 1).fill(0);
  for (let j = 1; j <= n; j++) {
    M[j] = Math.max(sorted[j - 1].value + M[p[j]], M[j - 1]);
  }

  // Reconstrução iterativa (evita recursão profunda)
  const selected: T[] = [];
  const backtrackPath: WisBacktrackStep[] = [];
  const takenSet = new Set<number>();
  let j = n;
  while (j > 0) {
    const takeValue = sorted[j - 1].value + M[p[j]];
    const skipValue = M[j - 1];
    // Prefere levar em caso de empate; qualquer escolha dá uma solução ótima.
    const taken = takeValue >= skipValue && sorted[j - 1].value > 0;
    backtrackPath.push({ j, takeValue, skipValue, taken });
    if (taken) {
      selected.push(sorted[j - 1]);
      takenSet.add(j);
      j = p[j];
    } else {
      j -= 1;
    }
  }
  selected.reverse();

  const rejected = sorted.filter((_, idx) => !takenSet.has(idx + 1));

  return { sorted, p, M, maxValue: M[n], selected, rejected, backtrackPath };
}
