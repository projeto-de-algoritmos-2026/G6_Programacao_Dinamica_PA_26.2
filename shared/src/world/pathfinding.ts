import type { BackroomsMap, GridPoint, WorldPoint } from './backroomsGen.js';
import { castRayGrid, isWallAtCell } from './collision.js';

/**
 * A* no grid das Backrooms (vizinhança 4, custo 1 por passo, heurística de
 * Manhattan, que é admissível, então o caminho é mínimo).
 *
 * Retorna as células do caminho, da origem ao destino (inclusive), ou null se
 * o destino for inalcançável.
 */
export function findGridPath(map: BackroomsMap, from: GridPoint, to: GridPoint): GridPoint[] | null {
  const size = map.size;
  if (isWallAtCell(map, from.gx, from.gz) || isWallAtCell(map, to.gx, to.gz)) return null;

  const idx = (gx: number, gz: number) => gz * size + gx;
  const start = idx(from.gx, from.gz);
  const goal = idx(to.gx, to.gz);
  if (start === goal) return [{ ...from }];

  const g = new Float64Array(size * size).fill(Infinity);
  const cameFrom = new Int32Array(size * size).fill(-1);
  const closed = new Uint8Array(size * size);
  const h = (c: number) => Math.abs((c % size) - to.gx) + Math.abs(Math.floor(c / size) - to.gz);

  // Heap binário de mínimo por f = g + h
  const heap: Array<{ c: number; f: number }> = [];
  const push = (c: number, f: number) => {
    heap.push({ c, f });
    let i = heap.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (heap[parent].f <= heap[i].f) break;
      [heap[parent], heap[i]] = [heap[i], heap[parent]];
      i = parent;
    }
  };
  const pop = () => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length > 0) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  g[start] = 0;
  push(start, h(start));

  while (heap.length > 0) {
    const { c } = pop();
    if (closed[c]) continue;
    if (c === goal) break;
    closed[c] = 1;
    const cx = c % size;
    const cz = Math.floor(c / size);
    for (const [dx, dz] of NEIGHBORS) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (isWallAtCell(map, nx, nz)) continue;
      const n = idx(nx, nz);
      if (closed[n]) continue;
      const tentative = g[c] + 1;
      if (tentative < g[n]) {
        g[n] = tentative;
        cameFrom[n] = c;
        push(n, tentative + h(n));
      }
    }
  }

  if (cameFrom[goal] === -1) return null;
  const path: GridPoint[] = [];
  for (let c = goal; c !== -1; c = cameFrom[c]) path.push({ gx: c % size, gz: Math.floor(c / size) });
  return path.reverse();
}

const NEIGHBORS: ReadonlyArray<readonly [number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Converte um caminho de células em waypoints no mundo e remove os
 * intermediários desnecessários (string pulling): mantém só os pontos em que
 * a linha de visão, com folga para o raio do corpo, se perde.
 */
export function smoothPath(map: BackroomsMap, cells: GridPoint[], clearance = 0.5): WorldPoint[] {
  const pts = cells.map((c) => ({ x: (c.gx + 0.5) * map.cellSize, z: (c.gz + 0.5) * map.cellSize }));
  if (pts.length <= 2) return pts;

  const out: WorldPoint[] = [pts[0]];
  let anchor = 0;
  for (let i = 2; i < pts.length; i++) {
    if (!hasClearLine(map, pts[anchor], pts[i], clearance)) {
      out.push(pts[i - 1]);
      anchor = i - 1;
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

/** Linha de visão entre dois pontos, testando também duas linhas paralelas afastadas por `clearance`. */
export function hasClearLine(map: BackroomsMap, a: WorldPoint, b: WorldPoint, clearance = 0): boolean {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 1e-6) return true;
  const ux = dx / dist;
  const uz = dz / dist;
  const offsets = clearance > 0 ? [0, clearance, -clearance] : [0];
  for (const off of offsets) {
    const ox = a.x - uz * off;
    const oz = a.z + ux * off;
    if (castRayGrid(map, ox, oz, ux, uz, dist, 0.25).hit) return false;
  }
  return true;
}

/** Caminho no mundo de `from` até `to`, já suavizado. null se inalcançável. */
export function findWorldPath(map: BackroomsMap, from: WorldPoint, to: WorldPoint): WorldPoint[] | null {
  const cell = (p: WorldPoint): GridPoint => ({
    gx: Math.floor(p.x / map.cellSize),
    gz: Math.floor(p.z / map.cellSize),
  });
  const cells = findGridPath(map, cell(from), cell(to));
  if (!cells) return null;
  const pts = smoothPath(map, cells);
  // usa as posições exatas nas pontas
  pts[0] = { ...from };
  pts[pts.length - 1] = { ...to };
  return pts;
}
