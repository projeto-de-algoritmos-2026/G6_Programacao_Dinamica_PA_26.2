import {
  GAME_CONSTANTS,
  type BackroomsZone,
  type EntityKind,
  type Rarity,
  type WeaponId,
} from '../types/game.js';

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
  /** 9 níveis liminares distintos das Backrooms (0..8) */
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
 * Mapeia 9 zonas liminares enormes (mapa 112x112 = 448m x 448m, >3x área anterior!):
 * - Núcleo central (dist <= 0.26 * R): Zone 5 — Level ! ("Run For Your Life")
 * - Anel intermediário (0.26*R < dist <= 0.725*R) dividido em 7 macro-setores temáticos:
 *     0 -> Zone 1 (Level 1 — The Dead Mall: shopping liminal abandonado)
 *     1 -> Zone 2 (Level 2 — Pipe Dreams: corredores estreitos de manutenção)
 *     2 -> Zone 3 (Level 37 — Poolrooms: salões aquáticos amplos e claros)
 *     3 -> Zone 4 (Level Fun =)): salões festivos & labirinto de divisórias
 *     4 -> Zone 6 (Level 94 — Motion: campo de trigo aberto a céu aberto)
 *     5 -> Zone 7 (Level 6 — Lights Out / Boiled Broadcast: bunker escuro CRT)
 *     6 -> Zone 8 (Level 188 — The Courtyard: pátio brutalista colossal a céu aberto)
 * - Anel externo (dist > 0.725 * R): Zone 0 — Level 0 (The Lobby: corredores infinitos amarelos)
 */
const RING_ZONES: readonly BackroomsZone[] = [1, 2, 3, 4, 6, 7, 8];

export function getZoneAtGrid(
  gx: number,
  gz: number,
  size: number = GAME_CONSTANTS.GRID_SIZE,
): BackroomsZone {
  const half = size / 2;
  const dx = gx + 0.5 - half;
  const dz = gz + 0.5 - half;
  const dist = Math.hypot(dx, dz);

  if (dist <= half * 0.26) return 5; // Level ! (Run For Your Life — ~116m de diâmetro)
  if (dist <= half * 0.725) {
    let angle = Math.atan2(dz, dx);
    if (angle < 0) angle += Math.PI * 2;
    const sectorIdx = Math.floor((angle / (Math.PI * 2)) * RING_ZONES.length) % RING_ZONES.length;
    return RING_ZONES[sectorIdx];
  }
  return 0; // Level 0 — The Lobby
}

export function generateBackroomsMap(seed: number): BackroomsMap {
  const size = GAME_CONSTANTS.GRID_SIZE;
  const cellSize = GAME_CONSTANTS.CELL_SIZE;
  const half = size / 2;
  const center = Math.floor(half);
  const rng = mulberry32(seed);

  const walls = new Uint8Array(size * size).fill(1);
  const zones = new Uint8Array(size * size);
  const idx = (gx: number, gz: number) => gz * size + gx;

  for (let gz = 0; gz < size; gz++) {
    for (let gx = 0; gx < size; gx++) {
      zones[idx(gx, gz)] = getZoneAtGrid(gx, gz, size);
    }
  }

  const inBounds = (x: number, z: number) => x >= 2 && x < size - 2 && z >= 2 && z < size - 2;

  const setCell = (x: number, z: number, val: 0 | 1) => {
    if (inBounds(x, z)) walls[idx(x, z)] = val;
  };

  const carveRect = (x0: number, z0: number, w: number, h: number, onlyZone?: BackroomsZone) => {
    for (let z = Math.max(2, z0); z < Math.min(size - 2, z0 + h); z++) {
      for (let x = Math.max(2, x0); x < Math.min(size - 2, x0 + w); x++) {
        if (onlyZone !== undefined && zones[idx(x, z)] !== onlyZone) continue;
        walls[idx(x, z)] = 0;
      }
    }
  };

  const fillRect = (x0: number, z0: number, w: number, h: number, onlyZone?: BackroomsZone) => {
    for (let z = Math.max(2, z0); z < Math.min(size - 2, z0 + h); z++) {
      for (let x = Math.max(2, x0); x < Math.min(size - 2, x0 + w); x++) {
        if (onlyZone !== undefined && zones[idx(x, z)] !== onlyZone) continue;
        walls[idx(x, z)] = 1;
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

  // Âncoras centrais de cada um dos 7 setores intermediários (raio ~27.5 células = ~110m do centro!)
  const sectorAnchors: Array<{ zone: BackroomsZone; gx: number; gz: number; angle: number }> =
    RING_ZONES.map((z, i) => {
      const angle = ((i + 0.5) / RING_ZONES.length) * Math.PI * 2;
      const radius = half * 0.495;
      return {
        zone: z,
        angle,
        gx: Math.max(6, Math.min(size - 7, Math.round(center + Math.cos(angle) * radius))),
        gz: Math.max(6, Math.min(size - 7, Math.round(center + Math.sin(angle) * radius))),
      };
    });

  // =========================================================================
  // 1. ZONE 5 (LEVEL ! — RUN FOR YOUR LIFE): Corredores hospitalares longos + Trauma Hub
  // =========================================================================
  carveRect(center - 5, center - 5, 11, 11, 5);
  for (const ox of [-3, 3]) {
    for (const oz of [-3, 3]) {
      setCell(center + ox, center + oz, 1);
    }
  }
  // 4 corredores hospitalares retos e dramáticos irradiando em cruz (3 células de largura!)
  const runReach = Math.floor(half * 0.25);
  carveRect(center - runReach, center - 1, runReach * 2 + 1, 3, 5);
  carveRect(center - 1, center - runReach, 3, runReach * 2 + 1, 5);
  // Anel hospitalar perimetral + pequenas salas laterais de triagem
  for (let gz = center - runReach; gz <= center + runReach; gz++) {
    for (let gx = center - runReach; gx <= center + runReach; gx++) {
      if (zones[idx(gx, gz)] !== 5) continue;
      const d = Math.hypot(gx + 0.5 - half, gz + 0.5 - half);
      if (d >= half * 0.19 && d <= half * 0.225) {
        walls[idx(gx, gz)] = 0;
      }
      // Alcovas de quartos hospitalares ao longo dos corredores principais
      const nearAxisX = Math.abs(gz - center) >= 3 && Math.abs(gz - center) <= 5;
      const nearAxisZ = Math.abs(gx - center) >= 3 && Math.abs(gx - center) <= 5;
      if ((nearAxisX && gx % 4 === 0) || (nearAxisZ && gz % 4 === 0)) {
        walls[idx(gx, gz)] = 0;
      }
    }
  }

  // =========================================================================
  // 2. GEOGRAFIAS ESPECÍFICAS DOS 7 MACRO-SETORES LIMINARES
  // =========================================================================
  const innerR = half * 0.295;
  const outerR = half * 0.695;

  for (let gz = 2; gz < size - 2; gz++) {
    for (let gx = 2; gx < size - 2; gx++) {
      const z = zones[idx(gx, gz)] as BackroomsZone;
      const dx = gx + 0.5 - half;
      const dz = gz + 0.5 - half;
      const dist = Math.hypot(dx, dz);

      // ---------------------------------------------------------------------
      // ZONE 1 (LEVEL 1 — THE DEAD MALL): Shopping liminal abandonado!
      // Promenade central larga (concourse) + lojas vazias recuadas dos dois lados + átrio central!
      // ---------------------------------------------------------------------
      if (z === 1 && dist >= innerR && dist <= outerR) {
        const mallAnchor = sectorAnchors[0];
        // Coordenadas locais alinhadas ao eixo radial do shopping!
        const cosA = Math.cos(mallAnchor.angle);
        const sinA = Math.sin(mallAnchor.angle);
        const rx = gx - mallAnchor.gx;
        const rz = gz - mallAnchor.gz;
        const along = rx * cosA + rz * sinA; // ao longo da galeria principal
        const across = -rx * sinA + rz * cosA; // transversal (promenade vs lojas)
        const absAcross = Math.abs(across);
        const absAlong = Math.abs(along);

        // Átrio central monumental do shopping (13x13 aberto com 4 ilhas/pilares)
        if (absAlong <= 6.5 && absAcross <= 6.5) {
          const isAtriumPillar =
            (Math.abs(absAlong - 3.5) < 0.7 && Math.abs(absAcross - 3.5) < 0.7);
          walls[idx(gx, gz)] = isAtriumPillar ? 1 : 0;
        } else if (absAcross <= 3.2) {
          // Galeria / Promenade central ampla do shopping (26m de largura!)
          walls[idx(gx, gz)] = 0;
        } else if (absAcross <= 9.2) {
          // Lojas abandonadas enfileiradas de ambos os lados (bays de 5 células separados por paredes!)
          const bayMod = ((Math.floor(along + 100) % 6) + 6) % 6;
          const isDividingWall = bayMod === 0;
          const isFrontWall = absAcross > 3.2 && absAcross < 4.4 && (bayMod === 1 || bayMod === 5);
          walls[idx(gx, gz)] = isDividingWall || isFrontWall ? 1 : 0;
        } else if (absAcross <= 11.2 && Math.abs(((Math.floor(along + 100) % 12) + 12) % 12 - 6) < 1.5) {
          // Corredores de serviço nos fundos das lojas
          walls[idx(gx, gz)] = 0;
        }
      }

      // ---------------------------------------------------------------------
      // ZONE 2 (LEVEL 2 — PIPE DREAMS): Corredores longos e claustrofóbicos de tubulação!
      // Malha ortogonal rígida de túneis estreitos (1–2 células) + pequenas salas de válvulas!
      // ---------------------------------------------------------------------
      if (z === 2 && dist >= innerR && dist <= outerR) {
        const isMainPipeX = gz % 5 === 0 || gz % 5 === 1;
        const isCrossPipeZ = gx % 7 === 0;
        const isBoilerRoom = gx % 14 >= 2 && gx % 14 <= 4 && gz % 10 >= 2 && gz % 10 <= 4;
        if (isMainPipeX || isCrossPipeZ || isBoilerRoom) {
          walls[idx(gx, gz)] = 0;
        }
      }

      // ---------------------------------------------------------------------
      // ZONE 3 (LEVEL 37 — POOLROOMS): Salões aquáticos vastos com colunatas simétricas!
      // ---------------------------------------------------------------------
      if (z === 3 && dist >= innerR && dist <= outerR) {
        const isCol = gx % 5 === 0 && gz % 5 === 0;
        // Paredes divisórias parciais criando grandes câmaras de piscina ligadas por arcos largos
        const isChamberWallX = gx % 15 === 0 && gz % 5 !== 2 && gz % 5 !== 3;
        const isChamberWallZ = gz % 15 === 0 && gx % 5 !== 2 && gx % 5 !== 3;
        walls[idx(gx, gz)] = isCol || isChamberWallX || isChamberWallZ ? 1 : 0;
      }

      // ---------------------------------------------------------------------
      // ZONE 4 (LEVEL FUN =)): Grandes salões festivos + labirinto de divisórias coloridas!
      // ---------------------------------------------------------------------
      if (z === 4 && dist >= innerR && dist <= outerR) {
        const funAnchor = sectorAnchors[3];
        const dAnchor = Math.hypot(gx - funAnchor.gx, gz - funAnchor.gz);
        if (dAnchor <= 6.5) {
          // Salão principal de aniversário amplo
          const isPillar = Math.abs(gx - funAnchor.gx) === 4 && Math.abs(gz - funAnchor.gz) === 4;
          walls[idx(gx, gz)] = isPillar ? 1 : 0;
        } else {
          // Labirinto de divisórias estilo play-place / buffet com vãos largos
          const divX = gx % 6 === 0 && gz % 5 !== 0 && gz % 5 !== 1;
          const divZ = gz % 7 === 0 && gx % 6 !== 2 && gx % 6 !== 3;
          walls[idx(gx, gz)] = divX || divZ ? 1 : 0;
        }
      }

      // ---------------------------------------------------------------------
      // ZONE 6 (LEVEL 94 — MOTION): CAMPO DE TRIGO IMENSO A CÉU ABERTO!
      // Quase 100% aberto para horizontes liminares e encontros tensos com os くねくね!
      // ---------------------------------------------------------------------
      if (z === 6 && dist >= half * 0.285 && dist <= half * 0.705) {
        walls[idx(gx, gz)] = 0;
      }

      // ---------------------------------------------------------------------
      // ZONE 7 (LEVEL 6 — LIGHTS OUT / BOILED BROADCAST): Bunker brutalista escuro!
      // Corredores fechados sinuosos + câmaras cegas + estúdio CRT central
      // ---------------------------------------------------------------------
      if (z === 7 && dist >= innerR && dist <= outerR) {
        const bAnchor = sectorAnchors[5];
        const dAnchor = Math.hypot(gx - bAnchor.gx, gz - bAnchor.gz);
        if (dAnchor <= 4.5) {
          walls[idx(gx, gz)] = 0;
        } else {
          const isBunkerCorr =
            (gx % 6 === 0 && gz % 3 !== 0) ||
            (gz % 6 === 0 && gx % 4 !== 0) ||
            (gx % 9 >= 2 && gx % 9 <= 4 && gz % 9 >= 2 && gz % 9 <= 4);
          if (isBunkerCorr) walls[idx(gx, gz)] = 0;
        }
      }

      // ---------------------------------------------------------------------
      // ZONE 8 (LEVEL 188 — THE COURTYARD): PÁTIO BRUTALISTA COLOSSAL A CÉU ABERTO!
      // Grande praça aberta cercada de fachadas de janelas de 10.4m + colunata periférica!
      // ---------------------------------------------------------------------
      if (z === 8 && dist >= half * 0.305 && dist <= half * 0.685) {
        const cAnchor = sectorAnchors[6];
        const adx = Math.abs(gx - cAnchor.gx);
        const adz = Math.abs(gz - cAnchor.gz);
        // Fonte seca brutalista no centro exato do pátio (2x2 bloco monolítico)
        const isFountain = adx <= 1 && adz <= 1 && (gx >= cAnchor.gx && gz >= cAnchor.gz);
        // Colunata simétrica ao redor da periferia do pátio
        const isOuterCloisterPillar =
          (dist < half * 0.36 || dist > half * 0.62) && gx % 5 === 0 && gz % 5 === 0;
        walls[idx(gx, gz)] = isFountain || isOuterCloisterPillar ? 1 : 0;
      }
    }
  }

  // 2b. 5 Casas brancas surreais isoladas espalhadas pelo imenso campo de trigo (Level 94 — Motion!)
  const z6Anchor = sectorAnchors.find((s) => s.zone === 6);
  if (z6Anchor) {
    const houseOffsets: Array<[number, number, number, number]> = [
      [-8, -5, 3, 3],
      [7, -4, 3, 2],
      [-5, 7, 2, 3],
      [8, 6, 3, 3],
      [0, -1, 2, 2],
    ];
    for (const [ox, oz, hw, hh] of houseOffsets) {
      fillRect(z6Anchor.gx + ox, z6Anchor.gz + oz, hw, hh, 6);
    }
  }

  // 2c. Aberturas de entrada amplas conectando cada um dos 7 setores ao centro e aos vizinhos
  for (let i = 0; i < sectorAnchors.length; i++) {
    const sa = sectorAnchors[i];
    const nextSa = sectorAnchors[(i + 1) % sectorAnchors.length];
    if (sa.zone !== 6 && sa.zone !== 8 && sa.zone !== 1) {
      carveRect(sa.gx - 3, sa.gz - 3, 7, 7);
    }
    // Conecta setor ao núcleo Level ! (corredor de 2 células)
    carveCorridor(sa.gx, sa.gz, center, center, 2);
    // Conecta setor ao setor vizinho no anel intermediário!
    const midX = Math.round((sa.gx + nextSa.gx) / 2);
    const midZ = Math.round((sa.gz + nextSa.gz) / 2);
    carveCorridor(sa.gx, sa.gz, midX, midZ, 2);
    carveCorridor(midX, midZ, nextSa.gx, nextSa.gz, 2);
  }

  // =========================================================================
  // 3. ZONE 0 (LEVEL 0 — THE LOBBY): Labirinto vasto de escritórios e corredores amarelos!
  // =========================================================================
  const lobbyCenters: GridPoint[] = [];
  // Anel de corredores de escritório percorrendo todo o perímetro externo
  for (let gz = 4; gz < size - 4; gz++) {
    for (let gx = 4; gx < size - 4; gx++) {
      if (zones[idx(gx, gz)] !== 0) continue;
      const dist = Math.hypot(gx + 0.5 - half, gz + 0.5 - half);
      // Corredor anelar principal do Level 0 + transversais de escritório
      if (Math.abs(dist - half * 0.82) < 1.15) {
        walls[idx(gx, gz)] = 0;
      }
    }
  }

  // Salas de escritório irregulares + divisórias parciais liminais no Level 0
  for (let i = 0; i < 190; i++) {
    const rx = 3 + Math.floor(rng() * (size - 10));
    const rz = 3 + Math.floor(rng() * (size - 10));
    const zHere = getZoneAtGrid(rx + 2, rz + 2, size);
    if (zHere !== 0) continue;

    const rw = 3 + Math.floor(rng() * 6);
    const rh = 3 + Math.floor(rng() * 6);
    carveRect(rx, rz, rw, rh, 0);
    const rcx = rx + Math.floor(rw / 2);
    const rcz = rz + Math.floor(rh / 2);

    // Divisórias/pilares soltos dentro de salas amplas (assinatura visual do Level 0!)
    if (rw >= 6 && rh >= 5 && rng() < 0.65) {
      setCell(rcx, rcz, 1);
      if (rng() < 0.45) setCell(rcx + 1, rcz, 1);
    }
    lobbyCenters.push({ gx: rcx, gz: rcz });
  }

  // Corredores conectando as salas do Level 0
  for (let i = 1; i < lobbyCenters.length; i++) {
    const prev = lobbyCenters[i - 1];
    const curr = lobbyCenters[i];
    if (Math.hypot(curr.gx - prev.gx, curr.gz - prev.gz) <= 28) {
      carveCorridor(prev.gx, prev.gz, curr.gx, curr.gz, rng() < 0.65 ? 2 : 1);
    }
  }

  // Algumas salas extras em zonas de bunker/canos (Zone 2 e Zone 7) para variedade orgânica
  for (let i = 0; i < 48; i++) {
    const rx = 4 + Math.floor(rng() * (size - 10));
    const rz = 4 + Math.floor(rng() * (size - 10));
    const zHere = getZoneAtGrid(rx + 1, rz + 1, size);
    if (zHere !== 2 && zHere !== 7) continue;
    const rw = zHere === 2 ? 2 : 3 + Math.floor(rng() * 3);
    const rh = zHere === 2 ? 2 : 3 + Math.floor(rng() * 3);
    carveRect(rx, rz, rw, rh, zHere);
  }

  // 4 Grandes artérias cardinais ligando Level 0 <-> Setores <-> Level !
  carveCorridor(5, center, size - 6, center, 2);
  carveCorridor(center, 5, center, size - 6, 2);
  // Entradas extras do Level 0 para cada um dos 7 macro-setores
  for (const sa of sectorAnchors) {
    const outerX = Math.max(4, Math.min(size - 5, Math.round(center + Math.cos(sa.angle) * (half * 0.82))));
    const outerZ = Math.max(4, Math.min(size - 5, Math.round(center + Math.sin(sa.angle) * (half * 0.82))));
    carveCorridor(sa.gx, sa.gz, outerX, outerZ, 2);
  }

  // =========================================================================
  // 4. GARANTIA DE CONECTIVIDADE TOTAL VIA BFS O(N)
  // =========================================================================
  const visited = new Uint8Array(size * size);
  const startCell = idx(center, center);
  walls[startCell] = 0;

  const bfsFrom = (seedIdx: number) => {
    const q: number[] = [seedIdx];
    visited[seedIdx] = 1;
    let head = 0;
    while (head < q.length) {
      const c = q[head++];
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
        if (nx <= 1 || nx >= size - 2 || nz <= 1 || nz >= size - 2) continue;
        const nIdx = idx(nx, nz);
        if (walls[nIdx] === 0 && visited[nIdx] === 0) {
          visited[nIdx] = 1;
          q.push(nIdx);
        }
      }
    }
  };

  bfsFrom(startCell);
  for (let gz = 2; gz < size - 2; gz++) {
    for (let gx = 2; gx < size - 2; gx++) {
      const c = idx(gx, gz);
      if (walls[c] === 0 && visited[c] === 0) {
        carveCorridor(gx, gz, center, center, 1);
        bfsFrom(c);
      }
    }
  }

  // Coleta células caminháveis por zona
  const zoneCells: Record<BackroomsZone, GridPoint[]> = {
    0: [],
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
    8: [],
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
    const maxTries = Math.max(400, pool.length * 4);
    while (picked.length < count && guard < maxTries && pool.length > 0) {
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

  // =========================================================================
  // 5. SPAWNS DE JOGADORES NO LEVEL 0 (BORDA EXTERNA)
  // =========================================================================
  const outerCells = zoneCells[0].filter((c) => Math.hypot(c.gx - center, c.gz - center) >= half * 0.76);
  const playerSpawnGrids = pickDistinct(
    outerCells.length >= 8 ? outerCells : zoneCells[0],
    8,
    12,
  );
  const playerSpawns = playerSpawnGrids.map((p) => gridToWorld(p.gx, p.gz, cellSize));

  // =========================================================================
  // 6. 4 PONTOS DE EXTRAÇÃO DISTRIBUÍDOS PELOS QUADRANTES DO MAPA
  // =========================================================================
  const extOff = Math.round(size * 0.24);
  const extAnchors: GridPoint[] = [
    { gx: extOff, gz: extOff },
    { gx: size - 1 - extOff, gz: extOff },
    { gx: extOff, gz: size - 1 - extOff },
    { gx: size - 1 - extOff, gz: size - 1 - extOff },
  ];
  const extractions: ExtractionSpawn[] = extAnchors.map((anchor, i) => {
    carveRect(anchor.gx - 1, anchor.gz - 1, 3, 3);
    carveCorridor(anchor.gx, anchor.gz, center, center, 2);
    const w = gridToWorld(anchor.gx, anchor.gz, cellSize);
    return {
      id: `ext_${i + 1}`,
      x: w.x,
      z: w.z,
      zone: getZoneAtGrid(anchor.gx, anchor.gz, size),
    };
  });

  // =========================================================================
  // 7. SPAWNS DE LOOT ESCASSO, SPRITES & 5 RÁDIOS UNCANNY RARÍSSIMOS
  // =========================================================================
  const lootSpawns: LootSpawn[] = [];
  const lootByZone: Record<BackroomsZone, { count: number; minDist: number; items: string[]; guaranteedSprite: string }> = {
    0: {
      count: 7,
      minDist: 10,
      guaranteedSprite: 'sprite_hazmat',
      items: ['almond_water', 'office_keycard', 'vhs_tape', 'fluorescent_bulb', 'sprite_hazmat', 'sprite_neru'],
    },
    1: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_neru',
      items: ['rusty_toolbox', 'industrial_battery', 'almond_water', 'vhs_tape', 'sprite_neru'],
    },
    2: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_pipe',
      items: ['pipe_valve', 'industrial_battery', 'fluorescent_bulb', 'sprite_pipe'],
    },
    3: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_water',
      items: ['pool_tile_relic', 'almond_water', 'sprite_water'],
    },
    4: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_party',
      items: ['party_mask', 'vhs_tape', 'sprite_party'],
    },
    5: {
      count: 3,
      minDist: 6,
      guaranteedSprite: 'sprite_air',
      items: ['hospital_dossier', 'liminal_cube', 'sprite_air'],
    },
    6: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_scarecrow',
      items: ['old_polaroid', 'wheat_talisman', 'almond_water', 'sprite_scarecrow'],
    },
    7: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_light',
      items: ['crt_capacitor', 'industrial_battery', 'liminal_cube', 'sprite_light'],
    },
    8: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_liminal_gold',
      items: ['courtyard_key', 'vhs_tape', 'liminal_cube', 'sprite_liminal_gold'],
    },
  };

  ([0, 1, 2, 3, 4, 5, 6, 7, 8] as BackroomsZone[]).forEach((z) => {
    const cfg = lootByZone[z];
    const spots = pickDistinct(zoneCells[z], cfg.count, cfg.minDist);
    spots.forEach((p, idx) => {
      const w = gridToWorld(p.gx, p.gz, cellSize);
      lootSpawns.push({
        ...w,
        zone: z,
        // Garante ao menos 1 Sprite temático exclusivo em cada uma das 9 áreas!
        catalogId: idx === 0 ? cfg.guaranteedSprite : cfg.items[Math.floor(rng() * cfg.items.length)],
      });
    });
  });

  const radioCatalogPool: Array<{ catalogId: string; preferredZones: BackroomsZone[] }> = [
    { catalogId: 'radio_daisy', preferredZones: [6, 7] },
    { catalogId: 'radio_numbers', preferredZones: [2, 1] },
    { catalogId: 'radio_amazing_grace', preferredZones: [0, 6, 8] },
    { catalogId: 'radio_lobotomy', preferredZones: [5, 7, 1] },
    { catalogId: 'radio_sayonara', preferredZones: [0, 4, 5] },
    { catalogId: 'radio_world_on_fire', preferredZones: [1, 2, 7] },
    { catalogId: 'radio_heretic', preferredZones: [7, 5, 2] },
    { catalogId: 'radio_silhouette', preferredZones: [7, 6, 8] },
    { catalogId: 'radio_forgotten', preferredZones: [0, 1, 8] },
    { catalogId: 'radio_distorted_trumpets', preferredZones: [2, 5, 7] },
    { catalogId: 'radio_shattered_dream', preferredZones: [3, 6, 8] },
    { catalogId: 'radio_new_normal', preferredZones: [0, 4, 6] },
    { catalogId: 'radio_night_theme', preferredZones: [5, 7, 8] },
    { catalogId: 'radio_still_life', preferredZones: [1, 6, 8] },
  ];
  const shuffledRadios = [...radioCatalogPool];
  for (let i = shuffledRadios.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledRadios[i], shuffledRadios[j]] = [shuffledRadios[j], shuffledRadios[i]];
  }
  const selectedRadios = shuffledRadios.slice(0, 5);
  const radioGrids: GridPoint[] = [];
  for (const plan of selectedRadios) {
    const chosenZone = plan.preferredZones[Math.floor(rng() * plan.preferredZones.length)];
    const pool = zoneCells[chosenZone].length > 0 ? zoneCells[chosenZone] : zoneCells[0];
    let placed: GridPoint | null = null;
    for (let attempt = 0; attempt < 90 && pool.length > 0; attempt++) {
      const cand = pool[Math.floor(rng() * pool.length)];
      const farFromRadios = radioGrids.every((rg) => Math.hypot(rg.gx - cand.gx, rg.gz - cand.gz) >= 20);
      const farFromPlayerSpawns = playerSpawnGrids.every(
        (ps) => Math.hypot(ps.gx - cand.gx, ps.gz - cand.gz) >= 6,
      );
      if (farFromRadios && farFromPlayerSpawns) {
        placed = cand;
        break;
      }
    }
    if (!placed && pool.length > 0) {
      placed = pool[Math.floor(rng() * pool.length)];
    }
    if (placed) {
      radioGrids.push(placed);
      const w = gridToWorld(placed.gx, placed.gz, cellSize);
      lootSpawns.push({
        ...w,
        zone: chosenZone,
        catalogId: plan.catalogId,
      });
    }
  }

  // =========================================================================
  // 8. SPAWNS DE ARMAS ESCASSOS (RARIDADE CRESCE DA BORDA PARA O CENTRO)
  // =========================================================================
  const weaponSpawns: WeaponSpawn[] = [];
  const pushWeapon = (p: GridPoint, zone: BackroomsZone, weaponId: WeaponId, rarity: Rarity) => {
    const w = gridToWorld(p.gx, p.gz, cellSize);
    weaponSpawns.push({ ...w, zone, weaponId, rarity });
  };
  for (const p of pickDistinct(zoneCells[0], 4, 18)) {
    pushWeapon(p, 0, rng() < 0.5 ? 'smg' : 'shotgun', rng() < 0.45 ? 'uncommon' : 'common');
  }
  for (const z of [1, 2, 3, 4, 6, 7, 8] as BackroomsZone[]) {
    for (const p of pickDistinct(zoneCells[z], 1, 10)) {
      const wId: WeaponId = rng() < 0.45 ? 'rifle' : rng() < 0.75 ? 'shotgun' : 'smg';
      pushWeapon(p, z, wId, rng() < 0.45 ? 'epic' : 'rare');
    }
  }
  for (const p of pickDistinct(zoneCells[5], 2, 8)) {
    pushWeapon(p, 5, rng() < 0.65 ? 'rifle' : 'shotgun', 'legendary');
  }

  // =========================================================================
  // 9. ENTIDADES UNCANNY BEM ESPAÇADAS EM TODO O MUNDO EXPANDIDO (>= 32m entre si)
  // =========================================================================
  const entitySpawns: EntitySpawn[] = [];
  const occupiedEntityGrids: GridPoint[] = [];

  const addSpacedEntities = (
    z: BackroomsZone,
    kind: EntityKind,
    count: number,
    minDistGlobal = 11,
  ) => {
    const pool = zoneCells[z];
    if (pool.length === 0) return;
    let spawned = 0;
    let guard = 0;
    const maxTries = Math.max(600, pool.length * 4);
    while (spawned < count && guard < maxTries) {
      guard++;
      const cand = pool[Math.floor(rng() * pool.length)];
      const farFromPlayers = playerSpawnGrids.every(
        (ps) => Math.hypot(ps.gx - cand.gx, ps.gz - cand.gz) >= 9,
      );
      if (!farFromPlayers) continue;
      const effectiveDist = guard > maxTries * 0.7 ? Math.max(7, minDistGlobal - 3) : minDistGlobal;
      const farFromEntities = occupiedEntityGrids.every(
        (eg) => Math.hypot(eg.gx - cand.gx, eg.gz - cand.gz) >= effectiveDist,
      );
      if (!farFromEntities) continue;

      occupiedEntityGrids.push(cand);
      const w = gridToWorld(cand.gx, cand.gz, cellSize);
      entitySpawns.push({ ...w, kind, zone: z });
      spawned++;
    }
  };

  // Level 0 — The Lobby (corredores amarelos intermináveis)
  addSpacedEntities(0, 'bacteria', 2, 16);
  addSpacedEntities(0, 'mannequin', 2, 16);
  addSpacedEntities(0, 'kunekune', 1, 16);
  // Level 1 — The Dead Mall (shopping liminal abandonado — manequins nas vitrines, câmeras e vultos!)
  addSpacedEntities(1, 'mannequin', 1, 12);
  addSpacedEntities(1, 'camhead', 1, 12);
  addSpacedEntities(1, 'watcher', 1, 12);
  // Level 2 — Pipe Dreams (corredores estreitos — rastreadores invertidos & locust em emboscada!)
  addSpacedEntities(2, 'inverted_crawler', 2, 12);
  addSpacedEntities(2, 'the_locust', 1, 12);
  // Level 37 — Poolrooms (salões aquáticos amplos)
  addSpacedEntities(3, 'smiler', 1, 12);
  addSpacedEntities(3, 'watcher', 2, 12);
  // Level Fun (=)) — Salões festivos macabros
  addSpacedEntities(4, 'partygoer', 3, 12);
  // Level ! — Run For Your Life (corredores hospitalares vermelhos)
  addSpacedEntities(5, 'smiler', 1, 9);
  addSpacedEntities(5, 'glitch_phantom', 2, 9);
  // Level 94 — Motion (vasto campo de trigo aberto — lar dos くねくね!)
  addSpacedEntities(6, 'kunekune', 3, 13);
  addSpacedEntities(6, 'watcher', 1, 12);
  // Level 6 — Lights Out / Boiled Broadcast (bunker CRT no breu)
  addSpacedEntities(7, 'boiled_one', 2, 12);
  addSpacedEntities(7, 'the_locust', 2, 12);
  // Level 188 — The Courtyard (pátio brutalista colossal)
  addSpacedEntities(8, 'mannequin', 1, 12);
  addSpacedEntities(8, 'the_locust', 1, 12);
  addSpacedEntities(8, 'shadow_crowd', 2, 12);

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
