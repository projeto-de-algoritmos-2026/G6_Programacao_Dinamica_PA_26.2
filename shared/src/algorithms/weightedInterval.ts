export interface WeightedInterval {
  id: string;
  name?: string;
  start: number;
  end: number;
  value: number;
}

export interface WisBacktrackStep {
  j: number;
  takeValue: number;
  skipValue: number;
  taken: boolean;
}

export interface WisResult<T extends WeightedInterval = WeightedInterval> {
  sorted: T[];
  p: number[];
  M: number[];
  maxValue: number;
  selected: T[];
  rejected: T[];
  backtrackPath: WisBacktrackStep[];
}

export function intervalsCompatible(a: WeightedInterval, b: WeightedInterval): boolean {
  return a.end <= b.start || b.end <= a.start;
}

export function computeP(sorted: WeightedInterval[]): number[] {
  const n = sorted.length;
  const p = new Array<number>(n + 1).fill(0);
  for (let j = 1; j <= n; j++) {
    const start = sorted[j - 1].start;
    let lo = 0;
    let hi = j - 1;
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

  const sorted = [...valid].sort(
    (a, b) => a.end - b.end || a.start - b.start || a.id.localeCompare(b.id),
  );
  const n = sorted.length;
  const p = computeP(sorted);

  const M = new Array<number>(n + 1).fill(0);
  for (let j = 1; j <= n; j++) {
    M[j] = Math.max(sorted[j - 1].value + M[p[j]], M[j - 1]);
  }

  const selected: T[] = [];
  const backtrackPath: WisBacktrackStep[] = [];
  const takenSet = new Set<number>();
  let j = n;
  while (j > 0) {
    const takeValue = sorted[j - 1].value + M[p[j]];
    const skipValue = M[j - 1];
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
