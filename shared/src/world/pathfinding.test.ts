import { describe, expect, it } from 'vitest';
import { generateBackroomsMap, gridToWorld, mulberry32, type BackroomsMap, type GridPoint } from './backroomsGen.js';
import { isWallAtCell } from './collision.js';
import { findGridPath, findWorldPath, hasClearLine } from './pathfinding.js';

function bfsDistance(map: BackroomsMap, a: GridPoint, b: GridPoint): number {
  const size = map.size;
  const dist = new Int32Array(size * size).fill(-1);
  const q = [a.gz * size + a.gx];
  dist[q[0]] = 0;
  for (let h = 0; h < q.length; h++) {
    const c = q[h];
    const cx = c % size;
    const cz = Math.floor(c / size);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (isWallAtCell(map, nx, nz)) continue;
      const n = nz * size + nx;
      if (dist[n] !== -1) continue;
      dist[n] = dist[c] + 1;
      q.push(n);
    }
  }
  return dist[b.gz * size + b.gx];
}

function openCells(map: BackroomsMap): GridPoint[] {
  const cells: GridPoint[] = [];
  for (let gz = 0; gz < map.size; gz++)
    for (let gx = 0; gx < map.size; gx++) if (!isWallAtCell(map, gx, gz)) cells.push({ gx, gz });
  return cells;
}

describe('findGridPath (A*)', () => {
  const map = generateBackroomsMap(1337);
  const cells = openCells(map);

  it('encontra caminho mínimo (igual ao BFS) entre 150 pares aleatórios', () => {
    const rng = mulberry32(5);
    for (let t = 0; t < 150; t++) {
      const a = cells[Math.floor(rng() * cells.length)];
      const b = cells[Math.floor(rng() * cells.length)];
      const path = findGridPath(map, a, b);
      const expected = bfsDistance(map, a, b);
      if (expected === -1) {
        expect(path).toBeNull();
        continue;
      }
      expect(path).not.toBeNull();
      expect(path!.length - 1).toBe(expected);
    }
  });

  it('o caminho é contínuo (passos de 1 célula) e nunca entra em parede', () => {
    const a = cells[0];
    const b = cells[cells.length - 1];
    const path = findGridPath(map, a, b)!;
    expect(path[0]).toEqual(a);
    expect(path[path.length - 1]).toEqual(b);
    for (let i = 0; i < path.length; i++) {
      expect(isWallAtCell(map, path[i].gx, path[i].gz)).toBe(false);
      if (i > 0) {
        const step = Math.abs(path[i].gx - path[i - 1].gx) + Math.abs(path[i].gz - path[i - 1].gz);
        expect(step).toBe(1);
      }
    }
  });

  it('retorna null para destino dentro de parede ou isolado', () => {
    const wall = { gx: 0, gz: 0 };
    expect(findGridPath(map, cells[0], wall)).toBeNull();

    const size = 8;
    const walls = new Uint8Array(size * size).fill(1);
    walls[1 * size + 1] = 0;
    walls[5 * size + 5] = 0; // ilha separada
    const tiny = { ...map, size, walls } as BackroomsMap;
    expect(findGridPath(tiny, { gx: 1, gz: 1 }, { gx: 5, gz: 5 })).toBeNull();
  });

  it('origem = destino devolve só a própria célula', () => {
    expect(findGridPath(map, cells[10], cells[10])).toEqual([cells[10]]);
  });
});

describe('findWorldPath', () => {
  const map = generateBackroomsMap(4242);
  const cells = openCells(map);

  it('cada trecho do caminho suavizado tem linha de visão livre', () => {
    const rng = mulberry32(9);
    for (let t = 0; t < 40; t++) {
      const ca = cells[Math.floor(rng() * cells.length)];
      const cb = cells[Math.floor(rng() * cells.length)];
      const from = gridToWorld(ca.gx, ca.gz, map.cellSize);
      const to = gridToWorld(cb.gx, cb.gz, map.cellSize);
      const path = findWorldPath(map, from, to);
      if (!path) continue;
      for (let i = 1; i < path.length; i++) {
        expect(hasClearLine(map, path[i - 1], path[i])).toBe(true);
      }
    }
  });

  it('suavização reduz bastante o número de pontos em relação às células', () => {
    const a = cells[0];
    const b = cells[cells.length - 1];
    const raw = findGridPath(map, a, b)!;
    const smooth = findWorldPath(map, gridToWorld(a.gx, a.gz, map.cellSize), gridToWorld(b.gx, b.gz, map.cellSize))!;
    expect(smooth.length).toBeLessThan(raw.length / 2);
  });
});
