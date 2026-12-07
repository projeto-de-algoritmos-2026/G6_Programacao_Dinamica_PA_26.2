import { castRayGrid, type BackroomsMap } from '@spritebreach/shared';

export interface SpatialPoint {
  x: number;
  z: number;
}

export function isGridWalkable(map: BackroomsMap, gx: number, gz: number): boolean {
  if (gx < 1 || gz < 1 || gx >= map.size - 1 || gz >= map.size - 1) return false;
  return map.walls[gz * map.size + gx] === 0;
}

/**
 * Retorna true se a célula (gx, gz) é uma esquina real de corredor/porta:
 * caminhável, encostada em pelo menos 1 parede, e adjacente a uma quina onde a parede termina.
 */
export function isCorridorCornerCell(map: BackroomsMap, gx: number, gz: number): boolean {
  if (!isGridWalkable(map, gx, gz)) return false;
  const n = isGridWalkable(map, gx, gz - 1);
  const s = isGridWalkable(map, gx, gz + 1);
  const w = isGridWalkable(map, gx - 1, gz);
  const e = isGridWalkable(map, gx + 1, gz);
  const openAdj = (n ? 1 : 0) + (s ? 1 : 0) + (w ? 1 : 0) + (e ? 1 : 0);
  if (openAdj < 2) return false;

  // Quina diagonal: há uma parede na diagonal cercada por dois lados caminháveis (pilar ou esquina de corredor!)
  const nwWall = !isGridWalkable(map, gx - 1, gz - 1) && n && w;
  const neWall = !isGridWalkable(map, gx + 1, gz - 1) && n && e;
  const swWall = !isGridWalkable(map, gx - 1, gz + 1) && s && w;
  const seWall = !isGridWalkable(map, gx + 1, gz + 1) && s && e;
  return nwWall || neWall || swWall || seWall;
}

export function hasClearLos(
  map: BackroomsMap,
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  const dist = Math.hypot(bx - ax, bz - az);
  if (dist < 0.2) return true;
  const ray = castRayGrid(map, ax, az, (bx - ax) / dist, (bz - az) / dist, dist, 0.14);
  return !ray.hit;
}

/**
 * Encontra uma esquina real de corredor à distância [minDist, maxDist] do jogador
 * onde a entidade possa espiar mantendo linha de visão e encostada em cobertura!
 */
export function findCornerPeekSpot(
  map: BackroomsMap,
  playerX: number,
  playerZ: number,
  entityX: number,
  entityZ: number,
  minDist: number,
  maxDist: number,
  preferPlayerDot?: { yaw: number; preferFront: boolean },
): SpatialPoint | null {
  const cs = map.cellSize;
  const pgx = Math.floor(playerX / cs);
  const pgz = Math.floor(playerZ / cs);
  const rCells = Math.ceil(maxDist / cs);

  const pFwdX = preferPlayerDot ? -Math.sin(preferPlayerDot.yaw) : 0;
  const pFwdZ = preferPlayerDot ? -Math.cos(preferPlayerDot.yaw) : 0;

  let bestScore = -Infinity;
  let bestX = 0;
  let bestZ = 0;
  let found = false;

  for (let dz = -rCells; dz <= rCells; dz++) {
    for (let dx = -rCells; dx <= rCells; dx++) {
      const gx = pgx + dx;
      const gz = pgz + dz;
      if (!isCorridorCornerCell(map, gx, gz)) continue;

      const wx = (gx + 0.5) * cs;
      const wz = (gz + 0.5) * cs;
      const distP = Math.hypot(wx - playerX, wz - playerZ);
      if (distP < minDist || distP > maxDist) continue;
      if (!hasClearLos(map, wx, wz, playerX, playerZ)) continue;

      const distE = Math.hypot(wx - entityX, wz - entityZ);
      const idealDist = (minDist + maxDist) * 0.5;
      let score = -Math.abs(distP - idealDist) * 1.1 - distE * 0.32;

      if (preferPlayerDot) {
        const dot = (pFwdX * (wx - playerX) + pFwdZ * (wz - playerZ)) / Math.max(0.1, distP);
        if (preferPlayerDot.preferFront) {
          // Borda periférica/frontal da visão do jogador (assustador ao virar o corredor!)
          score += dot > 0.25 && dot < 0.85 ? 5.5 : dot >= 0.85 ? 2.5 : -2.5;
        } else {
          // Atrás ou nos flancos cegos do jogador
          score += dot < 0.15 ? 5.0 : -3.0;
        }
      }

      if (score > bestScore) {
        bestScore = score;
        bestX = wx;
        bestZ = wz;
        found = true;
      }
    }
  }

  return found ? { x: bestX, z: bestZ } : null;
}

/**
 * Encontra o ponto de cobertura mais próximo da entidade onde a linha de visão com o jogador é QUEBRADA!
 * Usado por stalkers (MalO, Duller, Alternate, Watcher, Rake) para sumir atrás da quina quando flagrados.
 */
export function findCornerHideSpot(
  map: BackroomsMap,
  playerX: number,
  playerZ: number,
  entityX: number,
  entityZ: number,
  searchRadius = 11,
): SpatialPoint | null {
  const cs = map.cellSize;
  const egx = Math.floor(entityX / cs);
  const egz = Math.floor(entityZ / cs);
  const rCells = Math.ceil(searchRadius / cs);

  let bestScore = -Infinity;
  let bestX = 0;
  let bestZ = 0;
  let found = false;

  for (let dz = -rCells; dz <= rCells; dz++) {
    for (let dx = -rCells; dx <= rCells; dx++) {
      const gx = egx + dx;
      const gz = egz + dz;
      if (!isGridWalkable(map, gx, gz)) continue;

      const wx = (gx + 0.5) * cs;
      const wz = (gz + 0.5) * cs;
      const distE = Math.hypot(wx - entityX, wz - entityZ);
      if (distE < 1.2 || distE > searchRadius) continue;

      // Precisa quebrar a linha de visão com o jogador!
      if (hasClearLos(map, wx, wz, playerX, playerZ)) continue;

      const distP = Math.hypot(wx - playerX, wz - playerZ);
      const cornerBonus = isCorridorCornerCell(map, gx, gz) ? 2.5 : 0;
      const score = -distE * 1.4 + Math.min(distP, 18) * 0.35 + cornerBonus;

      if (score > bestScore) {
        bestScore = score;
        bestX = wx;
        bestZ = wz;
        found = true;
      }
    }
  }

  return found ? { x: bestX, z: bestZ } : null;
}
