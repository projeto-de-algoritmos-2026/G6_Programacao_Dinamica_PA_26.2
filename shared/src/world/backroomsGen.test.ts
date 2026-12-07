import { describe, expect, it } from 'vitest';
import { ALL_ZONES, generateBackroomsMap, worldToGrid } from './backroomsGen.js';
import { isWallAtWorld, resolveCircleGridCollision } from './collision.js';

describe('generateBackroomsMap', () => {
  it('é determinístico para a mesma seed e gera layout 100% diferente para seeds distintas', () => {
    const a = generateBackroomsMap(1337);
    const b = generateBackroomsMap(1337);
    const c = generateBackroomsMap(98765);

    expect(Array.from(a.walls)).toEqual(Array.from(b.walls));
    expect(Array.from(a.zones)).toEqual(Array.from(b.zones));
    expect(a.playerSpawns).toEqual(b.playerSpawns);
    expect(a.extractions).toEqual(b.extractions);
    expect(a.lootSpawns).toEqual(b.lootSpawns);

    expect(Array.from(a.zones)).not.toEqual(Array.from(c.zones));
    expect(Array.from(a.walls)).not.toEqual(Array.from(c.walls));
  });

  it('garante conectividade entre todas as 17 zonas, 17 Sprites exclusivos e 4 monstros por zona bem espaçados', () => {
    const map = generateBackroomsMap(4242);
    const size = map.size;
    const idx = (gx: number, gz: number) => gz * size + gx;

    expect(size).toBe(164);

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

    const presentZones = new Set<number>();
    for (let i = 0; i < map.walls.length; i++) {
      if (map.walls[i] === 0 && visited[i] === 1) {
        presentZones.add(map.zones[i]);
      }
    }
    expect(Array.from(presentZones).sort((a, b) => a - b)).toEqual([...ALL_ZONES]);

    const spriteSpawns = map.lootSpawns.filter((l) => l.catalogId.startsWith('sprite_'));
    expect(spriteSpawns.length).toBe(ALL_ZONES.length);
    expect(new Set(spriteSpawns.map((s) => s.catalogId)).size).toBe(ALL_ZONES.length);
    expect(new Set(spriteSpawns.map((s) => s.zone)).size).toBe(ALL_ZONES.length);

    expect(map.entitySpawns.length).toBe(ALL_ZONES.length * 4);
    for (const z of ALL_ZONES) {
      const countInZone = map.entitySpawns.filter((e) => e.zone === z).length;
      expect(countInZone).toBe(4);
    }

    for (let i = 0; i < map.entitySpawns.length; i++) {
      for (let j = i + 1; j < map.entitySpawns.length; j++) {
        const d = Math.hypot(
          map.entitySpawns[i].x - map.entitySpawns[j].x,
          map.entitySpawns[i].z - map.entitySpawns[j].z,
        );
        expect(d).toBeGreaterThanOrEqual(18);
      }
    }
  });

  it('resolveCircleGridCollision nunca empurra para fora do mapa e resgata posições dentro de paredes', () => {
    const map = generateBackroomsMap(4242);
    const maxWorld = map.size * map.cellSize;
    for (const [x, z] of [
      [0, 0],
      [-5, -5],
      [maxWorld + 10, maxWorld + 10],
      [2, 2],
    ]) {
      const res = resolveCircleGridCollision(map, x, z, 0.45);
      expect(res.x).toBeGreaterThan(0);
      expect(res.z).toBeGreaterThan(0);
      expect(res.x).toBeLessThan(maxWorld);
      expect(res.z).toBeLessThan(maxWorld);
      expect(isWallAtWorld(map, res.x, res.z)).toBe(false);
    }
  });
});
