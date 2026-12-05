import type { BackroomsMap } from './backroomsGen.js';

export function isWallAtCell(map: BackroomsMap, gx: number, gz: number): boolean {
  if (gx < 0 || gz < 0 || gx >= map.size || gz >= map.size) return true;
  return map.walls[gz * map.size + gx] === 1;
}

export function isWallAtWorld(map: BackroomsMap, x: number, z: number): boolean {
  const gx = Math.floor(x / map.cellSize);
  const gz = Math.floor(z / map.cellSize);
  return isWallAtCell(map, gx, gz);
}

/**
 * Resolve colisão círculo vs. paredes do grid em O(1) com deslizamento suave.
 */
export function resolveCircleGridCollision(
  map: BackroomsMap,
  x: number,
  z: number,
  radius: number,
): { x: number; z: number } {
  let outX = x;
  let outZ = z;
  const cs = map.cellSize;
  const minGx = Math.floor((outX - radius) / cs) - 1;
  const maxGx = Math.floor((outX + radius) / cs) + 1;
  const minGz = Math.floor((outZ - radius) / cs) - 1;
  const maxGz = Math.floor((outZ + radius) / cs) + 1;

  for (let gz = minGz; gz <= maxGz; gz++) {
    for (let gx = minGx; gx <= maxGx; gx++) {
      if (!isWallAtCell(map, gx, gz)) continue;

      const rx0 = gx * cs;
      const rx1 = rx0 + cs;
      const rz0 = gz * cs;
      const rz1 = rz0 + cs;

      const closestX = Math.max(rx0, Math.min(outX, rx1));
      const closestZ = Math.max(rz0, Math.min(outZ, rz1));

      const dx = outX - closestX;
      const dz = outZ - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const overlap = radius - dist;
          outX += (dx / dist) * overlap;
          outZ += (dz / dist) * overlap;
        } else {
          // Centro dentro da célula sólida: empurra para a borda mais próxima
          const left = outX - rx0;
          const right = rx1 - outX;
          const top = outZ - rz0;
          const bottom = rz1 - outZ;
          const minPen = Math.min(left, right, top, bottom);
          if (minPen === left) outX = rx0 - radius;
          else if (minPen === right) outX = rx1 + radius;
          else if (minPen === top) outZ = rz0 - radius;
          else outZ = rz1 + radius;
        }
      }
    }
  }

  return { x: outX, z: outZ };
}

/**
 * Raycast 2D/3D rápido no grid (step DDA simples) para linha de visão, tiros e câmera.
 * Retorna a distância até a primeira parede (ou maxDist se livre).
 */
export function castRayGrid(
  map: BackroomsMap,
  ox: number,
  oz: number,
  dx: number,
  dz: number,
  maxDist: number,
  stepSize = 0.2,
): { hit: boolean; distance: number; hitX: number; hitZ: number } {
  const len2d = Math.hypot(dx, dz);
  if (len2d < 1e-6) {
    return { hit: false, distance: maxDist, hitX: ox, hitZ: oz };
  }

  let d = stepSize;
  while (d <= maxDist) {
    const px = ox + dx * d;
    const pz = oz + dz * d;
    if (isWallAtWorld(map, px, pz)) {
      return { hit: true, distance: d, hitX: px, hitZ: pz };
    }
    d += stepSize;
  }

  return {
    hit: false,
    distance: maxDist,
    hitX: ox + dx * maxDist,
    hitZ: oz + dz * maxDist,
  };
}
