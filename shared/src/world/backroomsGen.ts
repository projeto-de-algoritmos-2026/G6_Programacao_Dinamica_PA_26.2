import { GAME_CONSTANTS, type BackroomsZone, type EntityKind, type Rarity, type WeaponId } from '../types/game.js';

export interface GridPoint {
  gx: number;
  gz: number;
}

export interface WorldPoint {
  x: number;
  z: number;
}

export interface ExtractionSpawn extends WorldPoint {
  id: string;
  zone: BackroomsZone;
}

export interface LootSpawn extends WorldPoint {
  catalogId: string;
  zone: BackroomsZone;
}

export interface WeaponSpawn extends WorldPoint {
  weaponId: WeaponId;
  rarity: Rarity;
  zone: BackroomsZone;
}

export interface EntitySpawn extends WorldPoint {
  kind: EntityKind;
  zone: BackroomsZone;
}

export interface BackroomsMap {
  seed: number;
  size: number;
  cellSize: number;
  /** 1 = parede sólida, 0 = piso navegável */
  walls: Uint8Array;
  /** 6 níveis distintos das Backrooms (0..5) */
  zones: Uint8Array;
  playerSpawns: WorldPoint[];
  extractions: ExtractionSpawn[];
  lootSpawns: LootSpawn[];
  weaponSpawns: WeaponSpawn[];
  entitySpawns: EntitySpawn[];
}

export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function gridToWorld(
  gx: number,
  gz: number,
  cellSize: number = GAME_CONSTANTS.CELL_SIZE,
): WorldPoint {
  return {
    x: (gx + 0.5) * cellSize,
    z: (gz + 0.5) * cellSize,
  };
}

export function worldToGrid(
  x: number,
  z: number,
  cellSize: number = GAME_CONSTANTS.CELL_SIZE,
): GridPoint {
  return {
    gx: Math.floor(x / cellSize),
    gz: Math.floor(z / cellSize),
  };
}

/**
 * Mapeia 6 zonas distintas das Backrooms:
 * - Núcleo central (dist <= 7.5): Zone 5 — Level ! ("Run For Your Life")
 * - Anel médio dividido em 4 setores temáticos (7.5 < dist <= 19.5):
 *     NW -> Zone 1 (Level 1 — Habitable Zone)
 *     NE -> Zone 2 (Level 2 — Pipe Dreams)
 *     SW -> Zone 3 (Level 37 — Poolrooms)
 *     SE -> Zone 4 (Level Fun =))
 * - Anel externo (dist > 19.5): Zone 0 — Level 0 (The Lobby)
 */
export function getZoneAtGrid(
  gx: number,
  gz: number,
  size: number = GAME_CONSTANTS.GRID_SIZE,
): BackroomsZone {
  const cx = size / 2;
  const cz = size / 2;
  const dx = gx + 0.5 - cx;
  const dz = gz + 0.5 - cz;
  const dist = Math.hypot(dx, dz);

  if (dist <= 7.5) return 5; // Level ! (Run For Your Life)
  if (dist <= 19.5) {
    if (dx < 0 && dz < 0) return 1; // Level 1 — Habitable Zone
    if (dx >= 0 && dz < 0) return 2; // Level 2 — Pipe Dreams
    if (dx < 0 && dz >= 0) return 3; // Level 37 — Poolrooms
    return 4; // Level Fun (=))
  }
  return 0; // Level 0 — The Lobby
}

export function generateBackroomsMap(seed: number): BackroomsMap {
  const size = GAME_CONSTANTS.GRID_SIZE;
  const cellSize = GAME_CONSTANTS.CELL_SIZE;
  const rng = mulberry32(seed);

  const walls = new Uint8Array(size * size).fill(1);
  const zones = new Uint8Array(size * size);
  const idx = (gx: number, gz: number) => gz * size + gx;

  for (let gz = 0; gz < size; gz++) {
    for (let gx = 0; gx < size; gx++) {
      zones[idx(gx, gz)] = getZoneAtGrid(gx, gz, size);
    }
  }

  const carveRect = (x0: number, z0: number, w: number, h: number) => {
    for (let z = Math.max(1, z0); z < Math.min(size - 1, z0 + h); z++) {
      for (let x = Math.max(1, x0); x < Math.min(size - 1, x0 + w); x++) {
        walls[idx(x, z)] = 0;
      }
    }
  };

  const carveCorridor = (ax: number, az: number, bx: number, bz: number, width = 1) => {
    let cx = ax;
    let cz = az;
    const stepX = bx >= ax ? 1 : -1;
    const stepZ = bz >= az ? 1 : -1;

    while (cx !== bx) {
      carveRect(cx, cz, width, width);
      cx += stepX;
    }
    while (cz !== bz) {
      carveRect(cx, cz, width, width);
      cz += stepZ;
    }
    carveRect(bx, bz, width, width);
  };

  // 1. Câmara central (Level ! — Run For Your Life) com corredores dramáticos
  const center = Math.floor(size / 2);
  carveRect(center - 5, center - 5, 11, 11);
  for (const ox of [-3, 3]) {
    for (const oz of [-3, 3]) {
      walls[idx(center + ox, center + oz)] = 1;
    }
  }

  // 2. Câmaras icônicas em cada um dos 4 setores intermediários (Levels 1, 2, 37, Fun)
  const sectorAnchors: GridPoint[] = [
    { gx: center - 12, gz: center - 12 }, // Level 1
    { gx: center + 12, gz: center - 12 }, // Level 2
    { gx: center - 12, gz: center + 12 }, // Level 37 Poolrooms
    { gx: center + 12, gz: center + 12 }, // Level Fun
  ];
  for (const sa of sectorAnchors) {
    carveRect(sa.gx - 3, sa.gz - 3, 7, 7);
    walls[idx(sa.gx, sa.gz)] = 1; // pilar central
    carveCorridor(sa.gx, sa.gz - 2, center, center, 2);
  }

  // 3. Salas liminais por todo o labirinto
  const roomCenters: GridPoint[] = [{ gx: center, gz: center }, ...sectorAnchors];
  for (let i = 0; i < 115; i++) {
    const rw = 3 + Math.floor(rng() * 4);
    const rh = 3 + Math.floor(rng() * 4);
    const rx = 2 + Math.floor(rng() * (size - rw - 4));
    const rz = 2 + Math.floor(rng() * (size - rh - 4));

    carveRect(rx, rz, rw, rh);
    const rcx = rx + Math.floor(rw / 2);
    const rcz = rz + Math.floor(rh / 2);
    if (rw >= 5 && rh >= 5 && rng() < 0.55) {
      walls[idx(rcx, rcz)] = 1;
    }
    roomCenters.push({ gx: rcx, gz: rcz });
  }

  for (let i = 1; i < roomCenters.length; i++) {
    const prev = roomCenters[i - 1];
    const curr = roomCenters[i];
    const z = getZoneAtGrid(curr.gx, curr.gz, size);
    const width = z === 2 ? 1 : rng() < 0.55 ? 2 : 1;
    carveCorridor(prev.gx, prev.gz, curr.gx, curr.gz, width);
  }

  // Corredores cardinais principais conectando todas as 6 zonas
  carveCorridor(4, center, size - 5, center, 2);
  carveCorridor(center, 4, center, size - 5, 2);

  // 4. Garantia de conectividade total via BFS
  const visited = new Uint8Array(size * size);
  const startCell = idx(center, center);
  walls[startCell] = 0;

  const bfsFrom = (seedIdx: number) => {
    const q = [seedIdx];
    visited[seedIdx] = 1;
    while (q.length > 0) {
      const c = q.shift()!;
      const gx = c % size;
      const gz = Math.floor(c / size);
      for (const [dx, dz] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = gx + dx;
        const nz = gz + dz;
        if (nx <= 0 || nx >= size - 1 || nz <= 0 || nz >= size - 1) continue;
        const nIdx = idx(nx, nz);
        if (walls[nIdx] === 0 && visited[nIdx] === 0) {
          visited[nIdx] = 1;
          q.push(nIdx);
        }
      }
    }
  };

  bfsFrom(startCell);
  for (let gz = 1; gz < size - 1; gz++) {
    for (let gx = 1; gx < size - 1; gx++) {
      const c = idx(gx, gz);
      if (walls[c] === 0 && visited[c] === 0) {
        carveCorridor(gx, gz, center, center, 1);
        bfsFrom(c);
      }
    }
  }

  const zoneCells: Record<BackroomsZone, GridPoint[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
  };
  for (let gz = 2; gz < size - 2; gz++) {
    for (let gx = 2; gx < size - 2; gx++) {
      const c = idx(gx, gz);
      if (walls[c] === 0) {
        zoneCells[zones[c] as BackroomsZone].push({ gx, gz });
      }
    }
  }

  const pickDistinct = (pool: GridPoint[], count: number, minDistCells: number): GridPoint[] => {
    const picked: GridPoint[] = [];
    let guard = 0;
    while (picked.length < count && guard < pool.length * 4 && pool.length > 0) {
      guard++;
      const candidate = pool[Math.floor(rng() * pool.length)];
      if (
        picked.every(
          (p) => Math.hypot(p.gx - candidate.gx, p.gz - candidate.gz) >= minDistCells,
        )
      ) {
        picked.push(candidate);
      }
    }
    return picked;
  };

  // 5. Spawns de jogadores no Level 0 (borda)
  const outerCells = zoneCells[0].filter((c) => Math.hypot(c.gx - center, c.gz - center) >= 21);
  const playerSpawns = pickDistinct(
    outerCells.length >= 8 ? outerCells : zoneCells[0],
    8,
    7,
  ).map((p) => gridToWorld(p.gx, p.gz, cellSize));

  // 6. 4 Pontos de Extração distribuídos nos 4 setores intermediários
  const extAnchors: GridPoint[] = [
    { gx: 13, gz: 13 },
    { gx: size - 14, gz: 13 },
    { gx: 13, gz: size - 14 },
    { gx: size - 14, gz: size - 14 },
  ];
  const extractions: ExtractionSpawn[] = extAnchors.map((anchor, i) => {
    carveRect(anchor.gx - 1, anchor.gz - 1, 3, 3);
    carveCorridor(anchor.gx, anchor.gz, center, center, 1);
    const w = gridToWorld(anchor.gx, anchor.gz, cellSize);
    return {
      id: `ext_${i + 1}`,
      x: w.x,
      z: w.z,
      zone: getZoneAtGrid(anchor.gx, anchor.gz, size),
    };
  });

  // 7. Spawns de Loot & Sprites nas 6 zonas
  const lootSpawns: LootSpawn[] = [];
  const lootByZone: Record<BackroomsZone, { count: number; items: string[] }> = {
    0: { count: 16, items: ['almond_water', 'vhs_tape', 'fluorescent_bulb', 'sprite_water', 'sprite_air'] },
    1: { count: 8, items: ['vhs_tape', 'industrial_battery', 'sprite_water', 'sprite_light'] },
    2: { count: 8, items: ['industrial_battery', 'fluorescent_bulb', 'liminal_cube', 'sprite_air'] },
    3: { count: 9, items: ['almond_water', 'liminal_cube', 'sprite_water', 'sprite_light'] },
    4: { count: 9, items: ['vhs_tape', 'liminal_cube', 'sprite_air', 'sprite_liminal_gold'] },
    5: { count: 7, items: ['liminal_cube', 'sprite_light', 'sprite_liminal_gold'] },
  };

  ([0, 1, 2, 3, 4, 5] as BackroomsZone[]).forEach((z) => {
    const cfg = lootByZone[z];
    for (const p of pickDistinct(zoneCells[z], cfg.count, 3)) {
      const w = gridToWorld(p.gx, p.gz, cellSize);
      lootSpawns.push({
        ...w,
        zone: z,
        catalogId: cfg.items[Math.floor(rng() * cfg.items.length)],
      });
    }
  });

  // 8. Spawns de Armas (raridade cresce da borda pro centro)
  const weaponSpawns: WeaponSpawn[] = [];
  const pushWeapon = (p: GridPoint, zone: BackroomsZone, weaponId: WeaponId, rarity: Rarity) => {
    const w = gridToWorld(p.gx, p.gz, cellSize);
    weaponSpawns.push({ ...w, zone, weaponId, rarity });
  };
  for (const p of pickDistinct(zoneCells[0], 8, 5)) {
    pushWeapon(p, 0, rng() < 0.5 ? 'smg' : 'shotgun', rng() < 0.4 ? 'uncommon' : 'common');
  }
  for (const z of [1, 2, 3, 4] as BackroomsZone[]) {
    for (const p of pickDistinct(zoneCells[z], 3, 4)) {
      const wId: WeaponId = rng() < 0.45 ? 'rifle' : rng() < 0.75 ? 'shotgun' : 'smg';
      pushWeapon(p, z, wId, rng() < 0.45 ? 'epic' : 'rare');
    }
  }
  for (const p of pickDistinct(zoneCells[5], 3, 3)) {
    pushWeapon(p, 5, rng() < 0.65 ? 'rifle' : 'shotgun', 'legendary');
  }

  // 9. 10 Entidades bizarras de terror analógico distribuídas pelos 6 níveis
  const entitySpawns: EntitySpawn[] = [];
  const addEntities = (z: BackroomsZone, kind: EntityKind, count: number) => {
    for (const p of pickDistinct(zoneCells[z], count, 6)) {
      const w = gridToWorld(p.gx, p.gz, cellSize);
      entitySpawns.push({ ...w, kind, zone: z });
    }
  };
  addEntities(0, 'bacteria', 2);         // Level 0: Kane Pixels Bacteria
  addEntities(0, 'mannequin', 2);        // Level 0: Manequim Sem Rosto (stop-motion)
  addEntities(0, 'whisper_mouth', 2);    // Level 0: A Boca no Escuro (P&B analógico)
  addEntities(1, 'camhead', 2);          // Level 1: Crânio Câmera de Vigilância
  addEntities(1, 'watcher', 2);          // Level 1: The Watcher (só o olho P&B piscando!)
  addEntities(1, 'shadow_crowd', 2);     // Level 1: Os Vultos (3 ecos sombrios)
  addEntities(2, 'camhead', 1);          // Level 2: Crânio Câmera nos canos
  addEntities(2, 'inverted_crawler', 2); // Level 2: O Contorcido Invertido (Exorcista)
  addEntities(2, 'whisper_mouth', 1);    // Level 2: A Boca nos canos
  addEntities(3, 'smiler', 2);           // Level 37 Poolrooms: Smiler
  addEntities(3, 'watcher', 2);          // Level 37 Poolrooms: The Watcher (olho flutuante)
  addEntities(3, 'shadow_crowd', 1);     // Level 37 Poolrooms: Vultos na névoa
  addEntities(4, 'partygoer', 3);        // Level Fun (=)): Partygoer
  addEntities(4, 'mannequin', 1);        // Level Fun: Manequim quebrado
  addEntities(5, 'smiler', 2);           // Level !: Smiler
  addEntities(5, 'glitch_phantom', 2);   // Level !: Anomalia Estática VHS Vermelha
  addEntities(5, 'inverted_crawler', 1); // Level !: Contorcido Invertido no corredor vermelho

  return {
    seed,
    size,
    cellSize,
    walls,
    zones,
    playerSpawns,
    extractions,
    lootSpawns,
    weaponSpawns,
    entitySpawns,
  };
}
