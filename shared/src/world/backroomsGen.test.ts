import { describe, expect, it } from 'vitest';
import { generateBackroomsMap, worldToGrid } from './backroomsGen.js';

describe('generateBackroomsMap', () => {
  it('é determinístico para a mesma seed', () => {
    const a = generateBackroomsMap(1337);
    const b = generateBackroomsMap(1337);

    expect(Array.from(a.walls)).toEqual(Array.from(b.walls));
    expect(a.playerSpawns).toEqual(b.playerSpawns);
    expect(a.extractions).toEqual(b.extractions);
    expect(a.lootSpawns).toEqual(b.lootSpawns);
  });

  it('garante conectividade entre todos os spawns, extrações e centro Poolrooms', () => {
    const map = generateBackroomsMap(4242);
    const size = map.size;
    const idx = (gx: number, gz: number) => gz * size + gx;

    const center = Math.floor(size / 2);
    const visited = new Uint8Array(size * size);
    const queue: number[] = [idx(center, center)];
    visited[idx(center, center)] = 1;

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const gx = curr % size;
      const gz = Math.floor(curr / size);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
        const nIdx = idx(nx, nz);
        if (map.walls[nIdx] === 0 && visited[nIdx] === 0) {
          visited[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }

    expect(map.playerSpawns.length).toBeGreaterThanOrEqual(4);
    for (const spawn of map.playerSpawns) {
      const g = worldToGrid(spawn.x, spawn.z, map.cellSize);
      expect(map.walls[idx(g.gx, g.gz)]).toBe(0);
      expect(visited[idx(g.gx, g.gz)]).toBe(1);
    }

    expect(map.extractions.length).toBe(4);
    for (const ext of map.extractions) {
      const g = worldToGrid(ext.x, ext.z, map.cellSize);
      expect(map.walls[idx(g.gx, g.gz)]).toBe(0);
      expect(visited[idx(g.gx, g.gz)]).toBe(1);
    }

    // Verifica presença de todas as 6 zonas das Backrooms (Levels 0, 1, 2, 37, Fun e !)
    const presentZones = new Set<number>();
    for (let i = 0; i < map.walls.length; i++) {
      if (map.walls[i] === 0 && visited[i] === 1) {
        presentZones.add(map.zones[i]);
      }
    }
    expect(Array.from(presentZones).sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });
});
