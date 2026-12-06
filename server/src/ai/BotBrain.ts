import {
  GAME_CONSTANTS,
  LOOT_CATALOG,
  WEAPONS,
  findWorldPath,
  hasClearLine,
  isWallAtCell,
  resolveCircleGridCollision,
  type BackroomsMap,
  type WeaponId,
  type WorldPoint,
} from '@spritebreach/shared';
import type { PlayerSchema, RaidState } from '../schema/RaidState.js';

export type BotMode = 'fight' | 'storm' | 'loot' | 'roam';

export interface BotContext {
  state: RaidState;
  map: BackroomsMap;
  now: number;
  stormRadius: number;
  stormCenter: WorldPoint;
  /** Dispara a arma do bot na direção (dirX, dirZ), com as mesmas regras dos jogadores. */
  fire: (bot: PlayerSchema, dirX: number, dirZ: number) => void;
  /** Tenta pegar um item do chão (mesmas regras de raio e capacidade dos jogadores). */
  pickup: (bot: PlayerSchema, worldItemId: string) => void;
  /** Gerador aleatório (injetável nos testes). */
  random?: () => number;
}

interface BotMemory {
  mode: BotMode;
  path: WorldPoint[];
  pathIdx: number;
  goalKey: string;
  repathAt: number;
  spottedTargetId: string;
  spottedAt: number;
  lastShotAt: number;
  strafeDir: 1 | -1;
  strafeSwapAt: number;
  stuckCheckAt: number;
  stuckRefX: number;
  stuckRefZ: number;
}

export const BOT_TUNING = {
  WALK_SPEED: 4.2,
  STRAFE_SPEED: 2.6,
  /** Distância máxima para enxergar e atacar um jogador. */
  SIGHT_RANGE: 24,
  /** Entidades em perseguição a essa distância viram alvo. */
  ENTITY_THREAT_RANGE: 12,
  /** Tempo de reação depois de avistar um alvo, antes do primeiro tiro. */
  REACTION_MS: 650,
  /** Bots atiram mais devagar que a cadência máxima da arma. */
  FIRE_INTERVAL_MULT: 2.2,
  LOOT_SEARCH_RANGE: 32,
  REPATH_MS: 2500,
} as const;

/**
 * IA dos bots do modo solo: uma máquina de estados simples, com prioridades:
 *   1. fight: tem alvo visível (jogador humano ou entidade perseguindo por perto)
 *   2. storm: está fora (ou na borda) da zona segura e corre para o centro
 *   3. loot:  vai até o item mais próximo que cabe na mochila
 *   4. roam:  anda até um ponto aleatório dentro da zona segura
 * A movimentação usa A* no grid (findWorldPath) e não atravessa paredes.
 */
export class BotBrain {
  private memory = new Map<string, BotMemory>();

  getMode(botId: string): BotMode | undefined {
    return this.memory.get(botId)?.mode;
  }

  forget(botId: string): void {
    this.memory.delete(botId);
  }

  update(bot: PlayerSchema, ctx: BotContext, dtSec: number): void {
    const rand = ctx.random ?? Math.random;
    const mem = this.getMemory(bot.id, ctx.now);

    const target = this.findTarget(bot, ctx);
    if (target) {
      mem.mode = 'fight';
      this.fight(bot, mem, target, ctx, dtSec, rand);
      return;
    }
    mem.spottedTargetId = '';

    const distCenter = Math.hypot(bot.x - ctx.stormCenter.x, bot.z - ctx.stormCenter.z);
    let goal: WorldPoint | null = null;
    let goalKey = '';

    if (distCenter > ctx.stormRadius - 6) {
      mem.mode = 'storm';
      goal = ctx.stormCenter;
      goalKey = 'storm';
    } else {
      const loot = this.findLoot(bot, ctx);
      if (loot) {
        mem.mode = 'loot';
        goal = { x: loot.x, z: loot.z };
        goalKey = `loot:${loot.id}`;
        if (Math.hypot(loot.x - bot.x, loot.z - bot.z) <= 1.4) {
          ctx.pickup(bot, loot.id);
          mem.goalKey = '';
          return;
        }
      } else {
        mem.mode = 'roam';
        if (mem.goalKey.startsWith('roam:') && mem.pathIdx < mem.path.length) {
          goalKey = mem.goalKey;
        } else {
          goal = this.randomSafePoint(ctx, rand);
          goalKey = goal ? `roam:${goal.x.toFixed(1)},${goal.z.toFixed(1)}` : '';
        }
      }
    }

    if (goal && (goalKey !== mem.goalKey || ctx.now >= mem.repathAt)) {
      mem.path = findWorldPath(ctx.map, { x: bot.x, z: bot.z }, goal) ?? [];
      mem.pathIdx = mem.path.length > 1 ? 1 : 0;
      mem.goalKey = goalKey;
      mem.repathAt = ctx.now + BOT_TUNING.REPATH_MS;
    }

    this.followPath(bot, mem, ctx, dtSec);
  }

  private getMemory(id: string, now: number): BotMemory {
    let mem = this.memory.get(id);
    if (!mem) {
      mem = {
        mode: 'roam',
        path: [],
        pathIdx: 0,
        goalKey: '',
        repathAt: 0,
        spottedTargetId: '',
        spottedAt: 0,
        lastShotAt: 0,
        strafeDir: 1,
        strafeSwapAt: now,
        stuckCheckAt: now + 1000,
        stuckRefX: 0,
        stuckRefZ: 0,
      };
      this.memory.set(id, mem);
    }
    return mem;
  }

  private findTarget(bot: PlayerSchema, ctx: BotContext): { id: string; x: number; z: number } | null {
    let best: { id: string; x: number; z: number } | null = null;
    let bestDist = Infinity;
    const from = { x: bot.x, z: bot.z };

    ctx.state.players.forEach((p) => {
      if (p.id === bot.id || p.isBot || !p.alive || p.extracted) return;
      const d = Math.hypot(p.x - bot.x, p.z - bot.z);
      if (d <= BOT_TUNING.SIGHT_RANGE && d < bestDist && hasClearLine(ctx.map, from, p)) {
        best = { id: p.id, x: p.x, z: p.z };
        bestDist = d;
      }
    });

    ctx.state.entities.forEach((e, id) => {
      if (e.hp <= 0 || e.state !== 'chase') return;
      const d = Math.hypot(e.x - bot.x, e.z - bot.z);
      if (d <= BOT_TUNING.ENTITY_THREAT_RANGE && d < bestDist && hasClearLine(ctx.map, from, e)) {
        best = { id, x: e.x, z: e.z };
        bestDist = d;
      }
    });

    return best;
  }

  private fight(
    bot: PlayerSchema,
    mem: BotMemory,
    target: { id: string; x: number; z: number },
    ctx: BotContext,
    dtSec: number,
    rand: () => number,
  ): void {
    if (mem.spottedTargetId !== target.id) {
      mem.spottedTargetId = target.id;
      mem.spottedAt = ctx.now;
    }

    const dx = target.x - bot.x;
    const dz = target.z - bot.z;
    const dist = Math.hypot(dx, dz) || 1;
    const ux = dx / dist;
    const uz = dz / dist;
    bot.yaw = Math.atan2(-ux, -uz);

    // Strafe lateral para não ficar parado na mira
    if (ctx.now >= mem.strafeSwapAt) {
      mem.strafeDir = rand() < 0.5 ? 1 : -1;
      mem.strafeSwapAt = ctx.now + 1200 + rand() * 900;
    }
    const sx = -uz * mem.strafeDir;
    const sz = ux * mem.strafeDir;
    const next = resolveCircleGridCollision(
      ctx.map,
      bot.x + sx * BOT_TUNING.STRAFE_SPEED * dtSec,
      bot.z + sz * BOT_TUNING.STRAFE_SPEED * dtSec,
      GAME_CONSTANTS.PLAYER_RADIUS,
    );
    if (Math.hypot(next.x - bot.x, next.z - bot.z) < 0.01) mem.strafeDir = mem.strafeDir === 1 ? -1 : 1;
    bot.x = next.x;
    bot.z = next.z;

    const weapon = WEAPONS[(bot.weaponId as WeaponId) || 'smg'];
    const canShoot =
      ctx.now - mem.spottedAt >= BOT_TUNING.REACTION_MS &&
      ctx.now - mem.lastShotAt >= weapon.fireRateMs * BOT_TUNING.FIRE_INTERVAL_MULT;
    if (canShoot) {
      mem.lastShotAt = ctx.now;
      // erro de mira cresce com a distância
      const err = (rand() - 0.5) * 2 * (0.04 + dist * 0.006);
      const cos = Math.cos(err);
      const sin = Math.sin(err);
      ctx.fire(bot, ux * cos - uz * sin, ux * sin + uz * cos);
    }
  }

  private findLoot(bot: PlayerSchema, ctx: BotContext) {
    let used = 0;
    for (const it of bot.backpack) used += it.weight;
    const free = bot.backpackCapacity - used;

    let best: { id: string; x: number; z: number } | null = null;
    let bestDist: number = BOT_TUNING.LOOT_SEARCH_RANGE;
    ctx.state.worldItems.forEach((w, id) => {
      if (w.kind !== 'loot') return;
      const entry = LOOT_CATALOG[w.catalogId];
      if (!entry || entry.weight > free) return;
      const d = Math.hypot(w.x - bot.x, w.z - bot.z);
      if (d < bestDist) {
        best = { id, x: w.x, z: w.z };
        bestDist = d;
      }
    });
    return best as { id: string; x: number; z: number } | null;
  }

  private randomSafePoint(ctx: BotContext, rand: () => number): WorldPoint | null {
    const r = Math.max(8, ctx.stormRadius * 0.7);
    for (let attempt = 0; attempt < 30; attempt++) {
      const a = rand() * Math.PI * 2;
      const d = rand() * r;
      const x = ctx.stormCenter.x + Math.cos(a) * d;
      const z = ctx.stormCenter.z + Math.sin(a) * d;
      const gx = Math.floor(x / ctx.map.cellSize);
      const gz = Math.floor(z / ctx.map.cellSize);
      if (!isWallAtCell(ctx.map, gx, gz)) return { x: (gx + 0.5) * ctx.map.cellSize, z: (gz + 0.5) * ctx.map.cellSize };
    }
    return null;
  }

  private followPath(bot: PlayerSchema, mem: BotMemory, ctx: BotContext, dtSec: number): void {
    if (mem.pathIdx >= mem.path.length) return;

    let wp = mem.path[mem.pathIdx];
    if (Math.hypot(wp.x - bot.x, wp.z - bot.z) < 0.6) {
      mem.pathIdx++;
      if (mem.pathIdx >= mem.path.length) return;
      wp = mem.path[mem.pathIdx];
    }

    const dx = wp.x - bot.x;
    const dz = wp.z - bot.z;
    const dist = Math.hypot(dx, dz) || 1;
    bot.yaw = Math.atan2(-(dx / dist), -(dz / dist));
    const step = Math.min(dist, BOT_TUNING.WALK_SPEED * dtSec);
    const next = resolveCircleGridCollision(
      ctx.map,
      bot.x + (dx / dist) * step,
      bot.z + (dz / dist) * step,
      GAME_CONSTANTS.PLAYER_RADIUS,
    );
    bot.x = next.x;
    bot.z = next.z;

    // Preso numa quina por 1 s? Recalcula o caminho.
    if (ctx.now >= mem.stuckCheckAt) {
      if (Math.hypot(bot.x - mem.stuckRefX, bot.z - mem.stuckRefZ) < 0.3) mem.repathAt = 0;
      mem.stuckRefX = bot.x;
      mem.stuckRefZ = bot.z;
      mem.stuckCheckAt = ctx.now + 1000;
    }
  }
}
