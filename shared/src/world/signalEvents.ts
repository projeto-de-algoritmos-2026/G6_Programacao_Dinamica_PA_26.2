import { solveWeightedIntervalScheduling, type WisResult } from '../algorithms/weightedInterval.js';
import { LOOT_CATALOG } from '../items/catalog.js';
import { GAME_CONSTANTS, type BackroomsZone, type SignalEventDTO } from '../types/game.js';
import { gridToWorld, mulberry32, type BackroomsMap } from './backroomsGen.js';

const SIGNAL_NAMES = [
  'Transmissão VHS',
  'Eco de Rádio',
  'Frequência Fantasma',
  'Estática Viva',
  'Chamado do Elevador',
  'Fita Perdida',
  'Pulso Fluorescente',
  'Sussurro em AM',
  'Ruído Branco',
  'Canal 37',
  'Sinal de Socorro',
  'Interferência',
];

/** Itens que cada zona pode render como recompensa (temáticos de cada nível). */
export const SIGNAL_REWARD_POOL: Record<BackroomsZone, string[]> = {
  0: ['almond_water', 'office_keycard', 'vhs_tape', 'sprite_air'],
  1: ['old_polaroid', 'vhs_tape', 'fluorescent_bulb', 'sprite_water'],
  2: ['pipe_valve', 'rusty_toolbox', 'industrial_battery', 'sprite_pipe'],
  3: ['pool_tile_relic', 'liminal_cube', 'sprite_water', 'sprite_light'],
  4: ['party_mask', 'liminal_cube', 'sprite_party', 'vhs_tape'],
  5: ['hospital_dossier', 'sprite_hazmat', 'sprite_liminal_gold', 'liminal_cube'],
  6: ['wheat_talisman', 'old_polaroid', 'sprite_scarecrow'],
  7: ['crt_capacitor', 'industrial_battery', 'sprite_neru'],
  8: ['courtyard_key', 'liminal_cube', 'sprite_liminal_gold'],
};

/**
 * Gera, de forma determinística a partir da seed, os Sinais Liminais da raid:
 * janelas de tempo [start, end) em pontos do mapa. Como o jogador só consegue
 * sintonizar um sinal por vez, escolher quais perseguir é exatamente o
 * problema de Weighted Interval Scheduling.
 */
export function generateSignalEvents(
  map: BackroomsMap,
  count: number = GAME_CONSTANTS.SIGNAL_COUNT,
  raidDurationSec: number = GAME_CONSTANTS.RAID_DURATION_SEC,
): SignalEventDTO[] {
  // Fluxo de números aleatórios próprio, para não alterar o mapa já gerado.
  const rng = mulberry32((map.seed ^ 0x51a7e) >>> 0);

  // Sinais só na região central: com o mapa inteiro, dois sinais seguidos da
  // rota ótima podiam ficar longe demais para chegar a tempo.
  const center = (map.size * map.cellSize) / 2;
  const maxDist = center * GAME_CONSTANTS.SIGNAL_AREA_RATIO;
  const openCells: Array<{ gx: number; gz: number; zone: BackroomsZone }> = [];
  for (let gz = 2; gz < map.size - 2; gz++) {
    for (let gx = 2; gx < map.size - 2; gx++) {
      const idx = gz * map.size + gx;
      if (map.walls[idx] !== 0) continue;
      const pos = gridToWorld(gx, gz, map.cellSize);
      if (Math.hypot(pos.x - center, pos.z - center) > maxDist) continue;
      openCells.push({ gx, gz, zone: map.zones[idx] as BackroomsZone });
    }
  }
  if (openCells.length === 0) return [];

  const events: SignalEventDTO[] = [];
  const minStart = 15;
  const maxEnd = raidDurationSec - 10;

  for (let i = 0; i < count; i++) {
    const duration = 25 + Math.floor(rng() * 36); // 25..60 s
    const start = minStart + Math.floor(rng() * Math.max(1, maxEnd - duration - minStart));
    const end = start + duration;

    const cell = openCells[Math.floor(rng() * openCells.length)];
    const pos = gridToWorld(cell.gx, cell.gz, map.cellSize);

    const pool = SIGNAL_REWARD_POOL[cell.zone];
    const rewardCount = 1 + Math.floor(rng() * 3); // 1..3 itens
    const rewardCatalogIds = Array.from(
      { length: rewardCount },
      () => pool[Math.floor(rng() * pool.length)],
    );
    const value = rewardCatalogIds.reduce((acc, id) => acc + (LOOT_CATALOG[id]?.value ?? 0), 0);

    events.push({
      id: `sig_${i + 1}`,
      name: `${SIGNAL_NAMES[Math.floor(rng() * SIGNAL_NAMES.length)]} #${i + 1}`,
      start,
      end,
      value,
      x: pos.x,
      z: pos.z,
      zone: cell.zone,
      rewardCatalogIds,
    });
  }

  return events.sort((a, b) => a.start - b.start);
}

export interface SignalWithStatus extends SignalEventDTO {
  status: 'scheduled' | 'active' | 'done';
}

/**
 * Rota ótima a partir de agora: só entram sinais que ainda podem ser
 * capturados. Se o jogador já está sintonizado em X, a rota começa por X e
 * só considera sinais que abrem depois de X terminar.
 */
export function planRemainingSignalRoute(
  events: readonly SignalWithStatus[],
  elapsedSec: number,
  tunedSignalId = '',
): WisResult<SignalWithStatus> {
  const tuned = events.find((e) => e.id === tunedSignalId && e.status !== 'done');
  const candidates = tuned
    ? [tuned, ...events.filter((e) => e.status === 'scheduled' && e.id !== tuned.id && e.start >= tuned.end)]
    : events.filter((e) => e.status === 'scheduled' && e.start > elapsedSec);
  return solveWeightedIntervalScheduling(candidates);
}
