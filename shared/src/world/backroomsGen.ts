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
  /** 14 níveis liminares distintos das Backrooms (0..13) */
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

const INNER_RING_COUNT = 5;
const OUTER_RING_COUNT = 10;
const ALL_MID_ZONES: readonly BackroomsZone[] = [1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];
export const ALL_ZONES: readonly BackroomsZone[] = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

interface ZoneAnchor {
  zone: BackroomsZone;
  gx: number;
  gz: number;
  angle: number;
  tier: 'core' | 'inner' | 'mid' | 'outer';
}

/**
 * Fallback determinístico de zona sem mapa em mãos (útil para utilitários legados).
 * Para o layout procedural real de cada run, use `map.zones[gz * map.size + gx]`.
 */
export function getZoneAtGrid(
  gx: number,
  gz: number,
  size: number = GAME_CONSTANTS.GRID_SIZE,
): BackroomsZone {
  const half = size / 2;
  const dx = gx + 0.5 - half;
  const dz = gz + 0.5 - half;
  const dist = Math.hypot(dx, dz);

  if (dist <= half * 0.2) return 5;
  if (dist > half * 0.77) return 0;

  let angle = Math.atan2(dz, dx);
  if (angle < 0) angle += Math.PI * 2;
  if (dist <= half * 0.45) {
    const idx4 = Math.floor((angle / (Math.PI * 2)) * INNER_RING_COUNT) % INNER_RING_COUNT;
    return ALL_MID_ZONES[idx4];
  }
  const idx8 = Math.floor((angle / (Math.PI * 2)) * OUTER_RING_COUNT) % OUTER_RING_COUNT;
  return ALL_MID_ZONES[INNER_RING_COUNT + idx8];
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

  // =========================================================================
  // 1. LAYOUT DE ZONAS 100% PROCEDURAL POR RUN (VORONOI ORGÂNICO EM 2 CAMADAS)
  // =========================================================================
  const shuffledMid = [...ALL_MID_ZONES];
  for (let i = shuffledMid.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledMid[i], shuffledMid[j]] = [shuffledMid[j], shuffledMid[i]];
  }

  const innerRot = rng() * Math.PI * 2;
  const outerRot = rng() * Math.PI * 2;
  const warpPhaseA = rng() * Math.PI * 2;
  const warpPhaseB = rng() * Math.PI * 2;
  const warpPhaseC = rng() * Math.PI * 2;

  const zoneAnchors = new Map<BackroomsZone, ZoneAnchor>();
  zoneAnchors.set(5, { zone: 5, gx: center, gz: center, angle: 0, tier: 'core' });
  zoneAnchors.set(0, { zone: 0, gx: center, gz: Math.round(half * 0.86), angle: Math.PI / 2, tier: 'outer' });

  const midAnchors: ZoneAnchor[] = [];
  for (let i = 0; i < INNER_RING_COUNT; i++) {
    const z = shuffledMid[i];
    const angle = innerRot + ((i + 0.5 + (rng() - 0.5) * 0.24) / INNER_RING_COUNT) * Math.PI * 2;
    const radius = half * (0.31 + (rng() - 0.5) * 0.04);
    const gx = Math.max(8, Math.min(size - 9, Math.round(center + Math.cos(angle) * radius)));
    const gz = Math.max(8, Math.min(size - 9, Math.round(center + Math.sin(angle) * radius)));
    const anchor: ZoneAnchor = { zone: z, gx, gz, angle, tier: 'inner' };
    midAnchors.push(anchor);
    zoneAnchors.set(z, anchor);
  }
  for (let i = 0; i < OUTER_RING_COUNT; i++) {
    const z = shuffledMid[INNER_RING_COUNT + i];
    const angle = outerRot + ((i + 0.5 + (rng() - 0.5) * 0.24) / OUTER_RING_COUNT) * Math.PI * 2;
    const radius = half * (0.58 + (rng() - 0.5) * 0.05);
    const gx = Math.max(8, Math.min(size - 9, Math.round(center + Math.cos(angle) * radius)));
    const gz = Math.max(8, Math.min(size - 9, Math.round(center + Math.sin(angle) * radius)));
    const anchor: ZoneAnchor = { zone: z, gx, gz, angle, tier: 'mid' };
    midAnchors.push(anchor);
    zoneAnchors.set(z, anchor);
  }

  for (let gz = 0; gz < size; gz++) {
    for (let gx = 0; gx < size; gx++) {
      const dx = gx + 0.5 - half;
      const dz = gz + 0.5 - half;
      const dist = Math.hypot(dx, dz);
      const warpR =
        Math.sin(gx * 0.09 + warpPhaseA) * 3.0 + Math.cos(gz * 0.09 + warpPhaseB) * 3.0;

      if (dist + warpR * 0.65 <= half * 0.19) {
        zones[idx(gx, gz)] = 5;
      } else if (dist + warpR * 0.75 > half * 0.77) {
        zones[idx(gx, gz)] = 0;
      } else {
        const wx = gx + Math.sin(gz * 0.11 + warpPhaseA) * 4.2 + Math.cos(gx * 0.07 + warpPhaseC) * 2.2;
        const wz = gz + Math.cos(gx * 0.11 + warpPhaseB) * 4.2 + Math.sin(gz * 0.07 + warpPhaseC) * 2.2;
        let bestZone: BackroomsZone = 1;
        let bestD2 = Infinity;
        for (let k = 0; k < midAnchors.length; k++) {
          const a = midAnchors[k];
          const adx = wx - a.gx;
          const adz = wz - a.gz;
          // Dá leve peso extra às 4 regiões internas para manter todas as 12 zonas com área parecida!
          const weight = a.tier === 'inner' ? 0.92 : 1.0;
          const d2 = (adx * adx + adz * adz) * weight;
          if (d2 < bestD2) {
            bestD2 = d2;
            bestZone = a.zone;
          }
        }
        zones[idx(gx, gz)] = bestZone;
      }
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

  // Coleta bounding box de cada zona para parametrização procedural local
  const zoneCellsRaw: Record<BackroomsZone, GridPoint[]> = {
    0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [],
    7: [], 8: [], 9: [], 10: [], 11: [], 12: [], 13: [],
    14: [], 15: [], 16: [],
  };
  for (let gz = 2; gz < size - 2; gz++) {
    for (let gx = 2; gx < size - 2; gx++) {
      zoneCellsRaw[zones[idx(gx, gz)] as BackroomsZone].push({ gx, gz });
    }
  }

  // Parâmetros aleatórios por run para cada geografia!
  const mallAxisAngle = (zoneAnchors.get(1)?.angle ?? 0) + (rng() - 0.5) * 0.7;
  const mallBayWidth = 5 + Math.floor(rng() * 3);
  const pipeStepX = 5 + Math.floor(rng() * 3);
  const pipeStepZ = 4 + Math.floor(rng() * 3);
  const pipeShiftX = Math.floor(rng() * 4);
  const pipeShiftZ = Math.floor(rng() * 4);
  const poolColStep = 4 + Math.floor(rng() * 3);
  const poolWallStep = 11 + Math.floor(rng() * 5);
  const funDivX = 5 + Math.floor(rng() * 3);
  const funDivZ = 5 + Math.floor(rng() * 3);
  const runAngleOffset = rng() * (Math.PI / 2);
  const cityBlockW = 6 + Math.floor(rng() * 3);
  const cityBlockH = 6 + Math.floor(rng() * 3);
  const cityShiftX = Math.floor(rng() * 5);
  const cityShiftZ = Math.floor(rng() * 5);
  const catNaveAngle = (zoneAnchors.get(13)?.angle ?? 0) + (rng() - 0.5) * 0.6;

  // =========================================================================
  // 2. GEOGRAFIA ESPECÍFICA E PROCEDURAL DE CADA UMA DAS 14 ZONAS
  // =========================================================================

  // --- ZONE 5 (LEVEL ! — RUN FOR YOUR LIFE): Corredores hospitalares rotacionados + Trauma Hub ---
  {
    const hubR = 4 + Math.floor(rng() * 2);
    carveRect(center - hubR, center - hubR, hubR * 2 + 1, hubR * 2 + 1, 5);
    for (const ox of [-2, 2]) {
      for (const oz of [-2, 2]) {
        if (rng() < 0.75) setCell(center + ox, center + oz, 1);
      }
    }
    const cosR = Math.cos(runAngleOffset);
    const sinR = Math.sin(runAngleOffset);
    const runReach = Math.floor(half * 0.19);
    for (const p of zoneCellsRaw[5]) {
      const rx = p.gx - center;
      const rz = p.gz - center;
      const u = rx * cosR + rz * sinR;
      const v = -rx * sinR + rz * cosR;
      const d = Math.hypot(rx, rz);
      const onArmU = Math.abs(v) <= 1.6;
      const onArmV = Math.abs(u) <= 1.6;
      const onRing = d >= runReach * 0.72 && d <= runReach * 0.92;
      if (onArmU || onArmV || onRing) {
        walls[idx(p.gx, p.gz)] = 0;
      }
    }
    // Salas de triagem aleatórias ao longo do núcleo
    for (let i = 0; i < 16; i++) {
      const pt = zoneCellsRaw[5][Math.floor(rng() * zoneCellsRaw[5].length)];
      if (pt) carveRect(pt.gx - 1, pt.gz - 1, 3, 3, 5);
    }
  }

  // --- ZONE 1 (NÍVEL 1 — ZONA HABITÁVEL): Grande armazém de concreto com pilares e bases M.E.G. ---
  {
    const anc = zoneAnchors.get(1)!;
    const colStep = 5 + Math.floor(rng() * 3);
    for (const p of zoneCellsRaw[1]) {
      const isPillar = (p.gx + pipeShiftX) % colStep === 0 && (p.gz + pipeShiftZ) % colStep === 0;
      // Baias de depósito/base M.E.G. nas bordas
      const isDepotWall =
        (p.gx + pipeShiftX) % 14 === 0 && p.gz % 6 > 1;
      walls[idx(p.gx, p.gz)] = isPillar || isDepotWall ? 1 : 0;
    }
    carveRect(anc.gx - 3, anc.gz - 3, 7, 7, 1);
  }

  // --- ZONE 2 (NÍVEL 974 — A CASA DO KITTY): Casa pastel infinita com quartos e corredores fofos ---
  {
    const anc = zoneAnchors.get(2)!;
    carveRect(anc.gx - 3, anc.gz - 3, 7, 7, 2);
    const rooms: GridPoint[] = [{ gx: anc.gx, gz: anc.gz }];
    for (let i = 0; i < 24 && zoneCellsRaw[2].length > 0; i++) {
      const pt = zoneCellsRaw[2][Math.floor(rng() * zoneCellsRaw[2].length)];
      const rw = 3 + Math.floor(rng() * 4);
      const rh = 3 + Math.floor(rng() * 4);
      carveRect(pt.gx - 1, pt.gz - 1, rw, rh, 2);
      rooms.push(pt);
    }
    for (let i = 1; i < rooms.length; i++) {
      carveCorridor(rooms[i - 1].gx, rooms[i - 1].gz, rooms[i].gx, rooms[i].gz, 2);
    }
  }

  // --- ZONE 3 (LEVEL 37 — POOLROOMS): Salões aquáticos vastos com colunatas e piscinas ---
  {
    for (const p of zoneCellsRaw[3]) {
      const isCol = (p.gx + pipeShiftX) % poolColStep === 0 && (p.gz + pipeShiftZ) % poolColStep === 0;
      const isWallX = (p.gx + 2) % poolWallStep === 0 && p.gz % 5 > 1;
      const isWallZ = (p.gz + 2) % poolWallStep === 0 && p.gx % 5 > 1;
      walls[idx(p.gx, p.gz)] = isCol || isWallX || isWallZ ? 1 : 0;
    }
    // Câmaras extras amplas
    for (let i = 0; i < 8 && zoneCellsRaw[3].length > 0; i++) {
      const pt = zoneCellsRaw[3][Math.floor(rng() * zoneCellsRaw[3].length)];
      carveRect(pt.gx - 3, pt.gz - 3, 6, 6, 3);
    }
  }

  // --- ZONE 4 (LEVEL FUN =)): Salão de festas + labirinto colorido de divisórias ---
  {
    const anc = zoneAnchors.get(4)!;
    for (const p of zoneCellsRaw[4]) {
      const d = Math.hypot(p.gx - anc.gx, p.gz - anc.gz);
      if (d <= 5.5) {
        const pillar = Math.abs(p.gx - anc.gx) === 3 && Math.abs(p.gz - anc.gz) === 3;
        walls[idx(p.gx, p.gz)] = pillar ? 1 : 0;
      } else {
        const divX = (p.gx + pipeShiftX) % funDivX === 0 && (p.gz % 4 < 2);
        const divZ = (p.gz + pipeShiftZ) % funDivZ === 0 && (p.gx % 4 < 2);
        walls[idx(p.gx, p.gz)] = divX || divZ ? 1 : 0;
      }
    }
  }

  // --- ZONE 6 (LEVEL 94 — MOTION): Campo imenso de trigo a céu aberto + casas brancas aleatórias ---
  {
    for (const p of zoneCellsRaw[6]) {
      walls[idx(p.gx, p.gz)] = 0;
    }
    const houseCount = 5 + Math.floor(rng() * 4);
    for (let i = 0; i < houseCount && zoneCellsRaw[6].length > 0; i++) {
      const pt = zoneCellsRaw[6][Math.floor(rng() * zoneCellsRaw[6].length)];
      const hw = 2 + Math.floor(rng() * 2);
      const hh = 2 + Math.floor(rng() * 2);
      // Evita bloquear a âncora principal
      const anc = zoneAnchors.get(6)!;
      if (Math.hypot(pt.gx - anc.gx, pt.gz - anc.gz) > 4) {
        fillRect(pt.gx, pt.gz, hw, hh, 6);
      }
    }
  }

  // --- ZONE 7 (NÍVEL 3999 — O VERDADEIRO FIM): Fliperama infinito com galerias de vidro pro espaço ---
  {
    const anc = zoneAnchors.get(7)!;
    for (const p of zoneCellsRaw[7]) {
      // Grandes salões de fliperama separados por ilhas de cabines/vidraças espaciais
      const isSpaceWindowWall =
        (p.gx + pipeShiftX) % 9 === 0 && (p.gz + pipeShiftZ) % 7 > 2;
      const isPillar =
        (p.gx + pipeShiftX) % 7 === 3 && (p.gz + pipeShiftZ) % 7 === 3;
      walls[idx(p.gx, p.gz)] = isSpaceWindowWall || isPillar ? 1 : 0;
    }
    carveRect(anc.gx - 4, anc.gz - 4, 9, 9, 7);
  }

  // --- ZONE 8 (LEVEL 188 — THE COURTYARD): Grande pátio aberto com fonte & claustro ---
  {
    const anc = zoneAnchors.get(8)!;
    const fountainR = 1 + Math.floor(rng() * 2);
    const pillarStep = 4 + Math.floor(rng() * 2);
    for (const p of zoneCellsRaw[8]) {
      const adx = Math.abs(p.gx - anc.gx);
      const adz = Math.abs(p.gz - anc.gz);
      const isFountain = adx <= fountainR && adz <= fountainR && (adx + adz > 0 || fountainR === 1);
      const isOuterCloister =
        Math.hypot(adx, adz) > 8 && p.gx % pillarStep === 0 && p.gz % pillarStep === 0;
      walls[idx(p.gx, p.gz)] = isFountain || isOuterCloister ? 1 : 0;
    }
    carveRect(anc.gx - 2, anc.gz - 2, 5, 5, 8);
  }

  // --- ZONE 9 (LEVEL 4 — ABANDONED OFFICE): Escritórios cinza com baias & salas de reunião ---
  {
    const anc = zoneAnchors.get(9)!;
    for (const p of zoneCellsRaw[9]) {
      walls[idx(p.gx, p.gz)] = 0;
    }
    // Baias regulares espaçadas + salas executivas
    for (const p of zoneCellsRaw[9]) {
      const cx = (p.gx + pipeShiftX) % 6;
      const cz = (p.gz + pipeShiftZ) % 6;
      if ((cx === 2 || cx === 3) && cz === 2) {
        walls[idx(p.gx, p.gz)] = 1;
      }
    }
    for (let i = 0; i < 8 && zoneCellsRaw[9].length > 0; i++) {
      const pt = zoneCellsRaw[9][Math.floor(rng() * zoneCellsRaw[9].length)];
      fillRect(pt.gx - 2, pt.gz - 2, 5, 5, 9);
      carveRect(pt.gx - 1, pt.gz - 1, 3, 3, 9);
      setCell(pt.gx, pt.gz - 2, 0);
      setCell(pt.gx + 2, pt.gz, 0);
    }
    carveRect(anc.gx - 3, anc.gz - 3, 7, 7, 9);
  }

  // --- ZONE 10 (LEVEL 5 — TERROR HOTEL): Saguão elegante + corredores longos com suítes ---
  {
    const anc = zoneAnchors.get(10)!;
    carveRect(anc.gx - 4, anc.gz - 4, 9, 9, 10);
    // Corredores principais ortogonais + suítes retangulares laterais
    for (const p of zoneCellsRaw[10]) {
      const isHallX = Math.abs(p.gz - anc.gz) <= 1;
      const isHallZ = Math.abs(p.gx - anc.gx) <= 1;
      const isSideHall = (p.gx + pipeShiftX) % 8 === 0 || (p.gz + pipeShiftZ) % 8 === 0;
      if (isHallX || isHallZ || isSideHall) {
        walls[idx(p.gx, p.gz)] = 0;
      }
    }
    for (let i = 0; i < 24 && zoneCellsRaw[10].length > 0; i++) {
      const pt = zoneCellsRaw[10][Math.floor(rng() * zoneCellsRaw[10].length)];
      carveRect(pt.gx - 1, pt.gz - 1, 3 + Math.floor(rng() * 2), 3 + Math.floor(rng() * 2), 10);
    }
  }

  // --- ZONE 11 (LEVEL 11 — ENDLESS CITY): Avenidas largas & quarteirões urbanos a céu aberto ---
  {
    const anc = zoneAnchors.get(11)!;
    for (const p of zoneCellsRaw[11]) {
      const mx = ((p.gx + cityShiftX) % cityBlockW + cityBlockW) % cityBlockW;
      const mz = ((p.gz + cityShiftZ) % cityBlockH + cityBlockH) % cityBlockH;
      // Ruas de 3 células de largura (12m!) entre quarteirões sólidos de prédios
      const isStreet = mx < 3 || mz < 3;
      walls[idx(p.gx, p.gz)] = isStreet ? 0 : 1;
    }
    // Praça central urbana
    carveRect(anc.gx - 4, anc.gz - 4, 9, 9, 11);
  }

  // --- ZONE 12 (NÍVEL 7 — TALASSOFOBIA): Oceano infinito escuro com raras rochas/ilhotas ---
  {
    const anc = zoneAnchors.get(12)!;
    for (const p of zoneCellsRaw[12]) {
      walls[idx(p.gx, p.gz)] = 0;
    }
    // Pequenos rochedos/pilares submersos espalhados no oceano aberto
    for (let i = 0; i < 10 && zoneCellsRaw[12].length > 0; i++) {
      const pt = zoneCellsRaw[12][Math.floor(rng() * zoneCellsRaw[12].length)];
      if (Math.hypot(pt.gx - anc.gx, pt.gz - anc.gz) > 4) {
        fillRect(pt.gx, pt.gz, 1 + Math.floor(rng() * 2), 1 + Math.floor(rng() * 2), 12);
      }
    }
    carveRect(anc.gx - 3, anc.gz - 3, 7, 7, 12);
  }

  // --- ZONE 13 (THE END — "O FIM"): Biblioteca moderna com corredores de estantes & sala de computadores ---
  {
    const anc = zoneAnchors.get(13)!;
    const cosC = Math.cos(catNaveAngle);
    const sinC = Math.sin(catNaveAngle);
    for (const p of zoneCellsRaw[13]) {
      const rx = p.gx - anc.gx;
      const rz = p.gz - anc.gz;
      const along = rx * cosC + rz * sinC;
      const across = -rx * sinC + rz * cosC;
      // Corredores paralelos de estantes da biblioteca cortados por passagens transversais
      const aisleWall =
        Math.abs(((across % 3.4) + 3.4) % 3.4 - 1.7) < 0.55 &&
        Math.abs(((along % 7) + 7) % 7 - 3.5) < 2.2;
      walls[idx(p.gx, p.gz)] = aisleWall ? 1 : 0;
    }
    // Saguão central dos computadores ("You Escaped")
    carveRect(anc.gx - 4, anc.gz - 4, 9, 9, 13);
  }

  // --- ZONE 14 (NÍVEL 9 — OS SUBÚRBIOS NOTURNOS): Ruas escuras + quarteirões de casas com vielas ---
  {
    const anc = zoneAnchors.get(14)!;
    const subStepX = 6 + Math.floor(rng() * 2);
    const subStepZ = 6 + Math.floor(rng() * 2);
    for (const p of zoneCellsRaw[14]) {
      const mx = ((p.gx + cityShiftX) % subStepX + subStepX) % subStepX;
      const mz = ((p.gz + cityShiftZ) % subStepZ + subStepZ) % subStepZ;
      // Casas suburbanas retangulares (2x2 / 3x2) cercadas por ruas largas e vielas estreitas
      const isHouse = mx >= 3 && mx <= 4 && mz >= 3 && mz <= 4;
      walls[idx(p.gx, p.gz)] = isHouse ? 1 : 0;
    }
    // Rotatória / cul-de-sac central sob os postes
    carveRect(anc.gx - 4, anc.gz - 4, 9, 9, 14);
  }

  // --- ZONE 15 (NÍVEL 33 — O SHOPPING INFINITO): Galerias em cruz + átrio central + vitrines recuadas ---
  {
    const anc = zoneAnchors.get(15)!;
    for (const p of zoneCellsRaw[15]) {
      const isConcourseX = Math.abs(p.gz - anc.gz) <= 2;
      const isConcourseZ = Math.abs(p.gx - anc.gx) <= 2;
      const isStoreBay =
        (p.gx + pipeShiftX) % 7 === 0 && (p.gz + pipeShiftZ) % 5 > 1;
      const isAtriumPillar =
        (p.gx + pipeShiftX) % 6 === 3 && (p.gz + pipeShiftZ) % 6 === 3;
      walls[idx(p.gx, p.gz)] = !isConcourseX && !isConcourseZ && (isStoreBay || isAtriumPillar) ? 1 : 0;
    }
    carveRect(anc.gx - 5, anc.gz - 5, 11, 11, 15);
  }

  // --- ZONE 16 (NÍVEL 150 — A ESTUFA SOLAR): Jardim de vidro aberto + pavilhões e canteiros simétricos ---
  {
    const anc = zoneAnchors.get(16)!;
    for (const p of zoneCellsRaw[16]) {
      const mx = ((p.gx + pipeShiftX) % 8 + 8) % 8;
      const mz = ((p.gz + pipeShiftZ) % 8 + 8) % 8;
      // Pilares de estufa e pequenos muros de canteiro deixando amplos passeios ensolarados
      const isGlassDivider = (mx === 4 && (mz === 2 || mz === 5)) || (mz === 4 && (mx === 2 || mx === 5));
      walls[idx(p.gx, p.gz)] = isGlassDivider ? 1 : 0;
    }
    // Rotunda central do sol
    carveRect(anc.gx - 4, anc.gz - 4, 9, 9, 16);
  }

  // =========================================================================
  // 3. ZONE 0 (LEVEL 0 — THE LOBBY): Labirinto vasto orgânico no anel externo
  // =========================================================================
  const lobbyCenters: GridPoint[] = [];
  for (const p of zoneCellsRaw[0]) {
    const dist = Math.hypot(p.gx + 0.5 - half, p.gz + 0.5 - half);
    if (Math.abs(dist - half * 0.85) < 1.2) {
      walls[idx(p.gx, p.gz)] = 0;
    }
  }

  for (let i = 0; i < 360; i++) {
    const rx = 3 + Math.floor(rng() * (size - 10));
    const rz = 3 + Math.floor(rng() * (size - 10));
    const zHere = zones[idx(Math.min(size - 3, rx + 2), Math.min(size - 3, rz + 2))];
    if (zHere !== 0) continue;

    const rw = 3 + Math.floor(rng() * 7);
    const rh = 3 + Math.floor(rng() * 7);
    carveRect(rx, rz, rw, rh, 0);
    const rcx = rx + Math.floor(rw / 2);
    const rcz = rz + Math.floor(rh / 2);

    if (rw >= 6 && rh >= 5 && rng() < 0.65) {
      setCell(rcx, rcz, 1);
      if (rng() < 0.45) setCell(rcx + 1, rcz, 1);
    }
    lobbyCenters.push({ gx: rcx, gz: rcz });
  }

  for (let i = 1; i < lobbyCenters.length; i++) {
    const prev = lobbyCenters[i - 1];
    const curr = lobbyCenters[i];
    if (Math.hypot(curr.gx - prev.gx, curr.gz - prev.gz) <= 30) {
      carveCorridor(prev.gx, prev.gz, curr.gx, curr.gz, rng() < 0.6 ? 2 : 1);
    }
  }

  // =========================================================================
  // 4. CONEXÕES ENTRE TODAS AS ZONAS + GARANTIA DE CONECTIVIDADE VIA BFS
  // =========================================================================
  for (let i = 0; i < midAnchors.length; i++) {
    const sa = midAnchors[i];
    const nextSa = midAnchors[(i + 1) % midAnchors.length];
    carveRect(sa.gx - 2, sa.gz - 2, 5, 5);
    carveCorridor(sa.gx, sa.gz, center, center, 2);
    const midX = Math.round((sa.gx + nextSa.gx) / 2);
    const midZ = Math.round((sa.gz + nextSa.gz) / 2);
    carveCorridor(sa.gx, sa.gz, midX, midZ, 2);
    carveCorridor(midX, midZ, nextSa.gx, nextSa.gz, 2);

    // Conecta setor do anel intermediário ao anel externo do Level 0
    if (sa.tier === 'mid') {
      const outerX = Math.max(4, Math.min(size - 5, Math.round(center + Math.cos(sa.angle) * (half * 0.85))));
      const outerZ = Math.max(4, Math.min(size - 5, Math.round(center + Math.sin(sa.angle) * (half * 0.85))));
      carveCorridor(sa.gx, sa.gz, outerX, outerZ, 2);
    }
  }

  // 4 grandes artérias cardinais ligando Level 0 <-> Setores <-> Level !
  carveCorridor(5, center, size - 6, center, 2);
  carveCorridor(center, 5, center, size - 6, 2);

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

  // Elimina quinas diagonais em xadrez (# . / . #) que parecem passagem mas prendem o raio do jogador
  for (let pass = 0; pass < 2; pass++) {
    for (let gz = 2; gz < size - 3; gz++) {
      for (let gx = 2; gx < size - 3; gx++) {
        const a = walls[idx(gx, gz)];
        const b = walls[idx(gx + 1, gz)];
        const c = walls[idx(gx, gz + 1)];
        const d = walls[idx(gx + 1, gz + 1)];
        if (a === 1 && d === 1 && b === 0 && c === 0) {
          walls[idx(gx, gz)] = 0;
        } else if (a === 0 && d === 0 && b === 1 && c === 1) {
          walls[idx(gx + 1, gz)] = 0;
        }
      }
    }
  }

  // Coleta células caminháveis finais por zona
  const zoneCells: Record<BackroomsZone, GridPoint[]> = {
    0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [],
    7: [], 8: [], 9: [], 10: [], 11: [], 12: [], 13: [],
    14: [], 15: [], 16: [],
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
    const maxTries = Math.max(500, pool.length * 4);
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

  const outerCells = zoneCells[0].filter(
    (c) =>
      c.gx >= 3 &&
      c.gx <= size - 4 &&
      c.gz >= 3 &&
      c.gz <= size - 4 &&
      Math.hypot(c.gx - center, c.gz - center) >= half * 0.78,
  );
  const openOuterCells = outerCells.filter((c) => {
    const openNeighbors =
      (walls[idx(c.gx - 1, c.gz)] === 0 ? 1 : 0) +
      (walls[idx(c.gx + 1, c.gz)] === 0 ? 1 : 0) +
      (walls[idx(c.gx, c.gz - 1)] === 0 ? 1 : 0) +
      (walls[idx(c.gx, c.gz + 1)] === 0 ? 1 : 0);
    return openNeighbors >= 2;
  });
  const spawnPool =
    openOuterCells.length >= 8
      ? openOuterCells
      : outerCells.length >= 8
        ? outerCells
        : zoneCells[0];
  const playerSpawnGrids = pickDistinct(spawnPool, 8, 16);
  for (const p of playerSpawnGrids) {
    carveRect(p.gx - 1, p.gz - 1, 3, 3);
  }
  const playerSpawns = playerSpawnGrids.map((p) => gridToWorld(p.gx, p.gz, cellSize));

  // =========================================================================
  // 6. 4 PONTOS DE EXTRAÇÃO DISTRIBUÍDOS PELOS QUADRANTES DO MAPA
  // =========================================================================
  const extOff = Math.round(size * 0.22);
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
      zone: zones[idx(anchor.gx, anchor.gz)] as BackroomsZone,
    };
  });

  // =========================================================================
  // 7. LOOT TEMÁTICO ESCASSO, 1 SPRITE EXCLUSIVO POR ZONA & 6 RÁDIOS UNCANNY
  // =========================================================================
  const lootSpawns: LootSpawn[] = [];
  const lootByZone: Record<
    BackroomsZone,
    { count: number; minDist: number; items: string[]; guaranteedSprite: string }
  > = {
    0: {
      count: 6,
      minDist: 14,
      guaranteedSprite: 'sprite_lobby',
      items: ['almond_water', 'office_keycard', 'vhs_tape', 'fluorescent_bulb'],
    },
    1: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_warehouse',
      items: ['rusty_toolbox', 'industrial_battery', 'almond_water', 'vhs_tape'],
    },
    2: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_kitty',
      items: ['pipe_valve', 'industrial_battery', 'fluorescent_bulb', 'almond_water'],
    },
    3: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_pool',
      items: ['pool_tile_relic', 'almond_water'],
    },
    4: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_fun',
      items: ['party_mask', 'vhs_tape', 'almond_water'],
    },
    5: {
      count: 3,
      minDist: 8,
      guaranteedSprite: 'sprite_run',
      items: ['hospital_dossier', 'liminal_cube'],
    },
    6: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_motion',
      items: ['old_polaroid', 'wheat_talisman', 'almond_water'],
    },
    7: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_arcade',
      items: ['crt_capacitor', 'industrial_battery', 'liminal_cube'],
    },
    8: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_window',
      items: ['courtyard_key', 'vhs_tape', 'liminal_cube'],
    },
    9: {
      count: 4,
      minDist: 10,
      guaranteedSprite: 'sprite_office',
      items: ['almond_water', 'office_monitor', 'office_keycard', 'fluorescent_bulb'],
    },
    10: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_hotel',
      items: ['hotel_ledger', 'vhs_tape', 'liminal_cube', 'almond_water'],
    },
    11: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_metro',
      items: ['city_metro_token', 'industrial_battery', 'vhs_tape', 'almond_water'],
    },
    12: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_abyss',
      items: ['thalasso_compass', 'pool_tile_relic', 'liminal_cube', 'almond_water'],
    },
    13: {
      count: 3,
      minDist: 11,
      guaranteedSprite: 'sprite_end',
      items: ['crimson_censer', 'crt_capacitor', 'liminal_cube', 'almond_water'],
    },
    14: {
      count: 3,
      minDist: 10,
      guaranteedSprite: 'sprite_suburb',
      items: ['porch_lantern', 'vhs_tape', 'liminal_cube', 'almond_water'],
    },
    15: {
      count: 3,
      minDist: 10,
      guaranteedSprite: 'sprite_mall',
      items: ['faded_receipt', 'old_polaroid', 'liminal_cube', 'almond_water'],
    },
    16: {
      count: 3,
      minDist: 10,
      guaranteedSprite: 'sprite_sunroom',
      items: ['gilded_sundial', 'wheat_talisman', 'almond_water', 'fluorescent_bulb'],
    },
  };

  ALL_ZONES.forEach((z) => {
    const cfg = lootByZone[z];
    const spots = pickDistinct(zoneCells[z], cfg.count, cfg.minDist);
    spots.forEach((p, idxSpot) => {
      const w = gridToWorld(p.gx, p.gz, cellSize);
      lootSpawns.push({
        ...w,
        zone: z,
        catalogId: idxSpot === 0 ? cfg.guaranteedSprite : cfg.items[Math.floor(rng() * cfg.items.length)],
      });
    });
  });

  // 17 Rádios — 1 rádio temático para cada uma das 17 zonas (sorteia 7 raros por partida!)
  const radioCatalogPool: Array<{ catalogId: string; zone: BackroomsZone }> = [
    { catalogId: 'radio_new_normal', zone: 0 },
    { catalogId: 'radio_forgotten', zone: 1 },
    { catalogId: 'radio_distorted_trumpets', zone: 2 },
    { catalogId: 'radio_shattered_dream', zone: 3 },
    { catalogId: 'radio_sayonara', zone: 4 },
    { catalogId: 'radio_lobotomy', zone: 5 },
    { catalogId: 'radio_still_life', zone: 6 },
    { catalogId: 'radio_night_theme', zone: 7 },
    { catalogId: 'radio_silhouette', zone: 8 },
    { catalogId: 'radio_numbers', zone: 9 },
    { catalogId: 'radio_world_on_fire', zone: 10 },
    { catalogId: 'radio_amazing_grace', zone: 11 },
    { catalogId: 'radio_daisy', zone: 12 },
    { catalogId: 'radio_heretic', zone: 13 },
    { catalogId: 'radio_13_angels', zone: 14 },
    { catalogId: 'radio_burning_memory', zone: 15 },
    { catalogId: 'radio_living_in_sunlight', zone: 16 },
  ];
  const shuffledRadios = [...radioCatalogPool];
  for (let i = shuffledRadios.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledRadios[i], shuffledRadios[j]] = [shuffledRadios[j], shuffledRadios[i]];
  }
  const selectedRadios = shuffledRadios.slice(0, 7);
  const radioGrids: GridPoint[] = [];
  for (const plan of selectedRadios) {
    const pool = zoneCells[plan.zone].length > 0 ? zoneCells[plan.zone] : zoneCells[0];
    let placed: GridPoint | null = null;
    for (let attempt = 0; attempt < 90 && pool.length > 0; attempt++) {
      const cand = pool[Math.floor(rng() * pool.length)];
      const farFromRadios = radioGrids.every((rg) => Math.hypot(rg.gx - cand.gx, rg.gz - cand.gz) >= 18);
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
        zone: plan.zone,
        catalogId: plan.catalogId,
      });
    }
  }

  // =========================================================================
  // 8. SPAWNS DE ARMAS ESCASSOS E DE ALTA RARIDADE (CRESCE DA BORDA AO CENTRO)
  // =========================================================================
  const weaponSpawns: WeaponSpawn[] = [];
  const pushWeapon = (p: GridPoint, zone: BackroomsZone, weaponId: WeaponId, rarity: Rarity) => {
    const w = gridToWorld(p.gx, p.gz, cellSize);
    weaponSpawns.push({ ...w, zone, weaponId, rarity });
  };
  for (const p of pickDistinct(zoneCells[0], 3, 26)) {
    pushWeapon(p, 0, rng() < 0.5 ? 'smg' : 'shotgun', rng() < 0.45 ? 'epic' : 'rare');
  }
  for (const z of ALL_MID_ZONES) {
    if (rng() >= 0.65) continue;
    for (const p of pickDistinct(zoneCells[z], 1, 10)) {
      const wId: WeaponId = rng() < 0.45 ? 'rifle' : rng() < 0.75 ? 'shotgun' : 'smg';
      pushWeapon(p, z, wId, rng() < 0.45 ? 'legendary' : 'epic');
    }
  }
  for (const p of pickDistinct(zoneCells[5], 2, 8)) {
    pushWeapon(p, 5, rng() < 0.65 ? 'rifle' : 'shotgun', rng() < 0.45 ? 'mythic' : 'legendary');
  }

  // =========================================================================
  // 9. EXATAMENTE 4 MONSTROS POR ZONA (14 x 4 = 56 ENTIDADES BEM ESPAÇADAS!)
  // =========================================================================
  const entitySpawns: EntitySpawn[] = [];
  const occupiedEntityGrids: GridPoint[] = [];

  const addSpacedEntities = (
    z: BackroomsZone,
    kind: EntityKind,
    count: number,
    minDistGlobal = 7,
  ) => {
    const pool = zoneCells[z];
    if (pool.length === 0) return;
    let spawned = 0;
    let guard = 0;
    const maxTries = Math.max(900, pool.length * 6);
    while (spawned < count && guard < maxTries) {
      guard++;
      const cand = pool[Math.floor(rng() * pool.length)];
      const farFromPlayers = playerSpawnGrids.every(
        (ps) => Math.hypot(ps.gx - cand.gx, ps.gz - cand.gz) >= 9,
      );
      if (!farFromPlayers) continue;
      const effectiveDist = guard > maxTries * 0.6 ? 5 : minDistGlobal;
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

  // 4 monstros em cada uma das 14 zonas (todas as 42 espécies + 1 caçador icônico extra/zona = 56!):
  // Zone 0: Nível 0 — "O Lobby"
  addSpacedEntities(0, 'bacteria', 2, 12);
  addSpacedEntities(0, 'skin_stealer', 1, 12);
  addSpacedEntities(0, 'clump', 1, 12);
  // Zone 1: Nível 1 — "Zona Habitável"
  addSpacedEntities(1, 'smiler', 2, 7);
  addSpacedEntities(1, 'duller', 1, 7);
  addSpacedEntities(1, 'scp_939', 1, 7);
  // Zone 2: Nível 974 — "A Casa do Kitty"
  addSpacedEntities(2, 'kitty_stalker', 1, 7);
  addSpacedEntities(2, 'porcelain_spider', 2, 7);
  addSpacedEntities(2, 'stitched_plush', 1, 7);
  // Zone 3: Nível 37 — "Poolrooms"
  addSpacedEntities(3, 'inverted_crawler', 1, 7);
  addSpacedEntities(3, 'drowned_husk', 2, 7);
  addSpacedEntities(3, 'false_hydra', 1, 7);
  // Zone 4: Nível Fun (=)) — "Diversão"
  addSpacedEntities(4, 'partygoer', 2, 7);
  addSpacedEntities(4, 'party_host', 1, 7);
  addSpacedEntities(4, 'cartoon_cat', 1, 7);
  // Zone 5: Nível ! — "Corra Pela Sua Vida!"
  addSpacedEntities(5, 'the_locust', 1, 6);
  addSpacedEntities(5, 'wretch', 1, 6);
  addSpacedEntities(5, 'hound', 2, 6);
  // Zone 6: Nível 94 — "Animação"
  addSpacedEntities(6, 'kunekune', 1, 7);
  addSpacedEntities(6, 'animation_head', 2, 7);
  addSpacedEntities(6, 'siren_head', 1, 8);
  // Zone 7: Nível 3999 — "O Verdadeiro Fim"
  addSpacedEntities(7, 'boiled_one', 1, 7);
  addSpacedEntities(7, 'scp_3199', 1, 7);
  addSpacedEntities(7, 'wendigo', 2, 7);
  // Zone 8: Nível 188 — "O Pátio das Janelas"
  addSpacedEntities(8, 'watcher', 2, 7);
  addSpacedEntities(8, 'bridge_worm', 1, 7);
  addSpacedEntities(8, 'vita_mimic', 1, 7);
  // Zone 9: Nível 4 — "Escritório Abandonado"
  addSpacedEntities(9, 'camhead', 2, 7);
  addSpacedEntities(9, 'the_rake', 1, 7);
  addSpacedEntities(9, 'scp_610', 1, 7);
  // Zone 10: Nível 5 — "Hotel do Terror"
  addSpacedEntities(10, 'mannequin', 2, 7);
  addSpacedEntities(10, 'road_stalker', 1, 7);
  addSpacedEntities(10, 'deathmoth_queen', 1, 7);
  // Zone 11: Nível 11 — "A Cidade Infinita"
  addSpacedEntities(11, 'shadow_crowd', 2, 7);
  addSpacedEntities(11, 'hollow_faceling', 1, 7);
  addSpacedEntities(11, 'alternate_stalker', 1, 7);
  // Zone 12: Nível 7 — "Talassofobia"
  addSpacedEntities(12, 'tiny_leviathan', 1, 7);
  addSpacedEntities(12, 'ningen', 1, 7);
  addSpacedEntities(12, 'abyssal_angler', 2, 7);
  // Zone 13: The End — "O Fim"
  addSpacedEntities(13, 'glitch_phantom', 1, 7);
  addSpacedEntities(13, 'malo_entity', 2, 7);
  addSpacedEntities(13, 'teke_teke', 1, 7);
  // Zone 14: Nível 9 — "Os Subúrbios Noturnos" (13 Angels)
  addSpacedEntities(14, 'weeping_angel', 2, 7);
  addSpacedEntities(14, 'sleep_reaper', 1, 7);
  addSpacedEntities(14, 'night_ghoul', 1, 7);
  // Zone 15: Nível 33 — "O Shopping Infinito" (Burning Memory)
  addSpacedEntities(15, 'memory_phantom', 2, 7);
  addSpacedEntities(15, 'mall_skeleton', 1, 7);
  addSpacedEntities(15, 'atrium_mimic', 1, 7);
  // Zone 16: Nível 150 — "A Estufa Solar" (Living in the Sunlight)
  addSpacedEntities(16, 'sun_scarecrow', 2, 7);
  addSpacedEntities(16, 'venus_maw', 1, 7);
  addSpacedEntities(16, 'sun_mantis', 1, 7);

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

export function computeWallsHash(walls: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < walls.length; i++) {
    hash ^= walls[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}
