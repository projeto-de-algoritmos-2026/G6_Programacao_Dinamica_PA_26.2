import { describe, expect, it } from 'vitest';
import {
  GAME_CONSTANTS,
  generateBackroomsMap,
  isWallAtWorld,
  mulberry32,
  type BackroomsMap,
} from '@spritebreach/shared';
import { EntitySchema, PlayerSchema, RaidState, WorldItemSchema } from '../schema/RaidState.js';
import { BOT_TUNING, BotBrain, type BotContext } from './BotBrain.js';

const DT = 1 / GAME_CONSTANTS.TICK_RATE_HZ;
const SIZE = GAME_CONSTANTS.GRID_SIZE;
const CS = GAME_CONSTANTS.CELL_SIZE;
const CENTER = (SIZE * CS) / 2;

function openMap(): BackroomsMap {
  const walls = new Uint8Array(SIZE * SIZE);
  for (let i = 0; i < SIZE; i++) {
    walls[i] = walls[(SIZE - 1) * SIZE + i] = walls[i * SIZE] = walls[i * SIZE + SIZE - 1] = 1;
  }
  return { seed: 1, size: SIZE, cellSize: CS, walls, zones: new Uint8Array(SIZE * SIZE), playerSpawns: [], extractions: [], lootSpawns: [], weaponSpawns: [], entitySpawns: [] };
}

function player(id: string, x: number, z: number, isBot = false): PlayerSchema {
  const p = new PlayerSchema();
  p.id = id;
  p.x = x;
  p.z = z;
  p.isBot = isBot;
  p.weaponId = 'smg';
  return p;
}

function setup(map = openMap()) {
  const state = new RaidState();
  const shots: Array<{ dx: number; dz: number }> = [];
  const pickups: string[] = [];
  let now = 1_000_000;
  const ctx = (): BotContext => ({
    state,
    map,
    now,
    stormRadius: 999,
    stormCenter: { x: CENTER, z: CENTER },
    fire: (_b, dx, dz) => shots.push({ dx, dz }),
    pickup: (_b, id) => pickups.push(id),
    random: mulberry32(1),
  });
  const brain = new BotBrain();
  const runTicks = (bot: PlayerSchema, ticks: number, override?: Partial<BotContext>) => {
    for (let i = 0; i < ticks; i++) {
      brain.update(bot, { ...ctx(), ...override }, DT);
      now += DT * 1000;
    }
  };
  return { state, shots, pickups, brain, runTicks, map };
}

describe('BotBrain', () => {
  it('avista um jogador, espera o tempo de reação e atira na direção dele', () => {
    const { state, shots, brain, runTicks } = setup();
    const bot = player('bot', CENTER, CENTER + 2, true);
    const human = player('humano', CENTER + 10, CENTER + 2);
    state.players.set(bot.id, bot);
    state.players.set(human.id, human);

    runTicks(bot, 1);
    expect(brain.getMode('bot')).toBe('fight');
    expect(shots).toHaveLength(0); // ainda reagindo

    runTicks(bot, Math.ceil((BOT_TUNING.REACTION_MS / 1000) * GAME_CONSTANTS.TICK_RATE_HZ) + 2);
    expect(shots.length).toBeGreaterThan(0);
    const { dx, dz } = shots[0];
    expect(dx).toBeGreaterThan(0.95); // mirando para +x
    expect(Math.abs(dz)).toBeLessThan(0.3);
  });

  it('não enxerga através de parede', () => {
    const map = openMap();
    const z = CENTER + 2;
    const gz = Math.floor(z / CS);
    const gx = Math.floor((CENTER + 5) / CS);
    for (let dz = -2; dz <= 2; dz++) map.walls[(gz + dz) * SIZE + gx] = 1;
    const { state, brain, runTicks } = setup(map);
    const bot = player('bot', CENTER, z, true);
    state.players.set(bot.id, bot);
    state.players.set('humano', player('humano', CENTER + 10, z));
    runTicks(bot, 1);
    expect(brain.getMode('bot')).not.toBe('fight');
  });

  it('ignora outros bots e jogadores mortos ou extraídos', () => {
    const { state, brain, runTicks } = setup();
    const bot = player('bot', CENTER, CENTER, true);
    const otherBot = player('bot2', CENTER + 5, CENTER, true);
    const dead = player('morto', CENTER + 6, CENTER);
    dead.alive = false;
    const gone = player('saiu', CENTER - 6, CENTER);
    gone.extracted = true;
    for (const p of [bot, otherBot, dead, gone]) state.players.set(p.id, p);
    runTicks(bot, 1);
    expect(brain.getMode('bot')).not.toBe('fight');
  });

  it('reage a entidade que o persegue de perto', () => {
    const { state, brain, runTicks } = setup();
    const bot = player('bot', CENTER, CENTER + 2, true);
    state.players.set(bot.id, bot);
    const ent = new EntitySchema();
    ent.id = 'e1';
    ent.x = CENTER + 6;
    ent.z = CENTER + 2;
    ent.state = 'chase';
    state.entities.set(ent.id, ent);
    runTicks(bot, 1);
    expect(brain.getMode('bot')).toBe('fight');
  });

  it('fora da zona segura, corre em direção ao centro', () => {
    const { state, brain, runTicks } = setup();
    const bot = player('bot', 20, 20, true);
    state.players.set(bot.id, bot);
    const before = Math.hypot(bot.x - CENTER, bot.z - CENTER);
    runTicks(bot, GAME_CONSTANTS.TICK_RATE_HZ * 3, { stormRadius: 40 });
    expect(brain.getMode('bot')).toBe('storm');
    expect(Math.hypot(bot.x - CENTER, bot.z - CENTER)).toBeLessThan(before - 8);
  });

  it('vai até o loot mais próximo e tenta pegar', () => {
    const { state, pickups, brain, runTicks } = setup();
    const bot = player('bot', CENTER, CENTER, true);
    state.players.set(bot.id, bot);
    const w = new WorldItemSchema();
    w.id = 'cubo';
    w.kind = 'loot';
    w.catalogId = 'liminal_cube';
    w.x = CENTER + 12;
    w.z = CENTER + 6;
    state.worldItems.set(w.id, w);

    runTicks(bot, GAME_CONSTANTS.TICK_RATE_HZ * 6);
    expect(brain.getMode('bot')).toBe('loot');
    expect(pickups).toContain('cubo');
  });

  it('ignora loot que não cabe na mochila', () => {
    const { state, brain, runTicks } = setup();
    const bot = player('bot', CENTER, CENTER, true);
    bot.backpackCapacity = 5;
    state.players.set(bot.id, bot);
    const w = new WorldItemSchema();
    w.id = 'cubo';
    w.kind = 'loot';
    w.catalogId = 'liminal_cube'; // pesa 8
    w.x = CENTER + 4;
    w.z = CENTER;
    state.worldItems.set(w.id, w);
    runTicks(bot, 1);
    expect(brain.getMode('bot')).toBe('roam');
  });

  it('patrulhando por 60 s num mapa real, nunca fica dentro de parede', () => {
    const map = generateBackroomsMap(1337);
    const { state, runTicks } = setup(map);
    const spawn = map.playerSpawns[0];
    const bot = player('bot', spawn.x, spawn.z, true);
    state.players.set(bot.id, bot);
    const visited = new Set<string>();
    for (let s = 0; s < 60; s++) {
      runTicks(bot, GAME_CONSTANTS.TICK_RATE_HZ, { stormRadius: 160 });
      expect(isWallAtWorld(map, bot.x, bot.z)).toBe(false);
      visited.add(`${Math.floor(bot.x / CS)},${Math.floor(bot.z / CS)}`);
    }
    // e realmente se move pelo mapa (não fica preso)
    expect(visited.size).toBeGreaterThan(15);
  });
});
