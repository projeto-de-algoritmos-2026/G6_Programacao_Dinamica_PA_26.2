import { describe, expect, it } from 'vitest';
import {
  castRayGrid,
  GAME_CONSTANTS,
  generateBackroomsMap,
  isWallAtWorld,
  LOOT_CATALOG,
  solveKnapsack01,
} from '@spritebreach/shared';
import { EntityManager } from '../ai/EntityManager.js';
import {
  BackpackItemSchema,
  EntitySchema,
  PlayerSchema,
  RaidState,
  WorldItemSchema,
} from '../schema/RaidState.js';
import { RaidRoom } from './RaidRoom.js';

describe('RaidRoom Knapsack integration', () => {
  it('otimiza mochila + itens próximos respeitando capacidade W e dropando excedentes', () => {
    const room = Object.create(RaidRoom.prototype) as any;

    room.state = new RaidState();
    room.playerRuntime = new Map();
    room.itemSeq = 0;

    const player = new PlayerSchema();
    player.id = 'p1';
    player.x = 20;
    player.z = 20;
    player.backpackCapacity = 10;

    // Mochila atual tem Bateria Industrial (w=6, v=190)
    const bp = new BackpackItemSchema();
    bp.instanceId = 'bp_1';
    bp.catalogId = 'industrial_battery';
    bp.name = LOOT_CATALOG.industrial_battery.name;
    bp.weight = 6;
    bp.value = 190;
    bp.category = 'relic';
    bp.rarity = 'epic';
    player.backpack.push(bp);
    room.state.players.set('p1', player);
    room.playerRuntime.set('p1', {
      lastDamageAt: 0,
      lastShotAt: 0,
      dashUntil: 0,
      dashDirX: 0,
      dashDirZ: 0,
      discoveredItems: new Map(),
      startedAt: Date.now(),
    });

    // No chão perto: 2 Lâmpadas Fluorescentes (w=5, v=155 cada -> soma 310 > 190!)
    for (let i = 1; i <= 2; i++) {
      const w = new WorldItemSchema();
      w.id = `ground_${i}`;
      w.kind = 'loot';
      w.catalogId = 'fluorescent_bulb';
      w.x = 21;
      w.z = 20.5;
      room.state.worldItems.set(w.id, w);
    }

    const result = room.optimizePlayerKnapsack('p1', ['ground_1', 'ground_2']);
    expect(result).not.toBeNull();
    expect(result!.maxValue).toBe(310);
    expect(result!.totalWeight).toBe(10);
    expect(player.backpack.length).toBe(2);
    expect(player.backpack.every((item) => item.catalogId === 'fluorescent_bulb')).toBe(true);
    // Bateria descartada deve ter sido dropada no chão
    expect(room.state.worldItems.size).toBe(1);
    const remaining = Array.from(room.state.worldItems.values())[0] as WorldItemSchema;
    expect(remaining.catalogId).toBe('industrial_battery');
    expect(GAME_CONSTANTS.BACKPACK_CAPACITY).toBe(20);
    expect(solveKnapsack01([], 10).maxValue).toBe(0);
  });

  it('ativa sprite sem gastar, coloca para dormir em cooldown e equipa starter no onJoin', () => {
    const room = Object.create(RaidRoom.prototype) as any;
    room.state = new RaidState();
    room.map = generateBackroomsMap(424242);
    room.playerRuntime = new Map();
    room.worldSpriteRuntime = new Map();
    room.botTimers = new Map();
    room.itemSeq = 0;
    room.clients = [];
    room.broadcast = () => {};
    room.entityManager = {
      stunInRadius: () => 0,
      alertInRadius: () => {},
      update: () => {},
    };

    const toasts: string[] = [];
    const fakeClient = {
      sessionId: 'p_starter',
      send: (type: string, payload: any) => {
        if (type === 'toast') toasts.push(payload.message);
      },
    } as any;
    room.clients.push(fakeClient);

    room.onJoin(fakeClient, {
      nickname: 'LobbyScout',
      suitColor: '#eab308',
      starterSpriteId: 'sprite_lobby',
    });

    const player = room.state.players.get('p_starter') as PlayerSchema;
    expect(player.backpack.length).toBe(1);
    expect(player.carriedSpriteType).toBe('lobby');
    expect(player.carriedSpriteSleeping).toBe(false);

    // Ativar sprite: não pode gastar da mochila, deve dormir e entrar em cooldown
    const lobbyItem = player.backpack[0]!;
    expect(lobbyItem).toBeDefined();
    player.shield = 0;
    room.handleActivateSprite(fakeClient, { instanceId: lobbyItem.instanceId });

    expect(player.backpack.length).toBe(1);
    expect(player.shield).toBe(35);
    expect(lobbyItem.cooldownRemaining).toBe(LOOT_CATALOG.sprite_lobby.cooldownSec);
    expect(player.carriedSpriteSleeping).toBe(true);

    // Enquanto dorme, reativar não deve disparar o efeito
    player.shield = 0;
    room.handleActivateSprite(fakeClient, { instanceId: lobbyItem.instanceId });
    expect(player.shield).toBe(0);
    expect(toasts.some((m) => m.includes('dormindo'))).toBe(true);

    // Após passar o cooldown no updateLoop, acorda automaticamente
    room.updateLoop(27000);
    expect(lobbyItem.cooldownRemaining).toBe(0);
    expect(player.carriedSpriteSleeping).toBe(false);
  });

  it('faz sprites no mundo fugirem ou serem atraidos por entidades quando acordados', () => {
    const room = Object.create(RaidRoom.prototype) as any;
    room.state = new RaidState();
    room.map = generateBackroomsMap(12345);
    room.worldSpriteRuntime = new Map();

    // Encontra uma célula aberta para posicionar entidade e sprites sem parede imediata
    const spawn = room.map.playerSpawns[0];
    const ent = new EntitySchema();
    ent.id = 'ent_test';
    ent.kind = 'bacteria';
    ent.x = spawn.x;
    ent.z = spawn.z;
    ent.hp = 100;
    ent.state = 'patrol';
    room.state.entities.set(ent.id, ent);

    const fleeSprite = new WorldItemSchema();
    fleeSprite.id = 'sp_kitty';
    fleeSprite.kind = 'loot';
    fleeSprite.catalogId = 'sprite_kitty';
    fleeSprite.isSprite = true;
    fleeSprite.spriteType = 'kitty';
    fleeSprite.x = spawn.x + 2.0;
    fleeSprite.z = spawn.z;
    room.state.worldItems.set(fleeSprite.id, fleeSprite);

    const attractSprite = new WorldItemSchema();
    attractSprite.id = 'sp_fun';
    attractSprite.kind = 'loot';
    attractSprite.catalogId = 'sprite_fun';
    attractSprite.isSprite = true;
    attractSprite.spriteType = 'fun';
    attractSprite.x = spawn.x - 4.0;
    attractSprite.z = spawn.z;
    room.state.worldItems.set(attractSprite.id, attractSprite);

    const startFleeDist = Math.hypot(fleeSprite.x - ent.x, fleeSprite.z - ent.z);
    const startAttractDist = Math.hypot(attractSprite.x - ent.x, attractSprite.z - ent.z);

    for (let i = 0; i < 6; i++) {
      room.updateWorldSprites(0.05);
    }

    const endFleeDist = Math.hypot(fleeSprite.x - ent.x, fleeSprite.z - ent.z);
    const endAttractDist = Math.hypot(attractSprite.x - ent.x, attractSprite.z - ent.z);

    expect(fleeSprite.aiState).toBe('flee');
    expect(endFleeDist).toBeGreaterThan(startFleeDist);
    expect(attractSprite.aiState).toBe('attract');
    expect(endAttractDist).toBeLessThan(startAttractDist);
  });

  it('permite apenas 1 Sprite equipado por vez, trocando automaticamente ao pegar um segundo', () => {
    const room = Object.create(RaidRoom.prototype) as any;
    room.state = new RaidState();
    room.map = generateBackroomsMap(98765);
    room.playerRuntime = new Map();
    room.worldSpriteRuntime = new Map();
    room.itemSeq = 0;

    const toasts: string[] = [];
    const fakeClient = {
      sessionId: 'p_swap',
      send: (type: string, payload: any) => {
        if (type === 'toast') toasts.push(payload.message);
      },
    } as any;

    const player = new PlayerSchema();
    player.id = 'p_swap';
    player.x = 20;
    player.z = 20;
    player.backpackCapacity = 20;

    // Jogador começa com Sprite Kitty equipado (em cooldown para verificar preservação ao dropar)
    const oldBp = new BackpackItemSchema();
    oldBp.instanceId = 'bp_kitty';
    oldBp.catalogId = 'sprite_kitty';
    oldBp.name = LOOT_CATALOG.sprite_kitty.name;
    oldBp.weight = LOOT_CATALOG.sprite_kitty.weight;
    oldBp.value = LOOT_CATALOG.sprite_kitty.value;
    oldBp.category = 'sprite';
    oldBp.rarity = LOOT_CATALOG.sprite_kitty.rarity;
    oldBp.spriteType = 'kitty';
    oldBp.cooldownRemaining = 12;
    oldBp.cooldownTotal = 23;
    player.backpack.push(oldBp);
    player.carriedSpriteType = 'kitty';
    player.carriedSpriteSleeping = true;
    room.state.players.set('p_swap', player);
    room.playerRuntime.set('p_swap', {
      lastDamageAt: 0,
      lastShotAt: 0,
      dashUntil: 0,
      dashDirX: 0,
      dashDirZ: 0,
      discoveredItems: new Map(),
      startedAt: Date.now(),
    });

    // Segundo Sprite (Poolrooms) no chão ao alcance
    const groundSprite = new WorldItemSchema();
    groundSprite.id = 'w_pool';
    groundSprite.kind = 'loot';
    groundSprite.catalogId = 'sprite_pool';
    groundSprite.isSprite = true;
    groundSprite.spriteType = 'pool';
    groundSprite.x = 21;
    groundSprite.z = 20;
    room.state.worldItems.set(groundSprite.id, groundSprite);

    room.handlePickup(fakeClient, { worldItemId: 'w_pool' });

    const equippedSprites = player.backpack.filter((i) => i.category === 'sprite');
    expect(equippedSprites).toHaveLength(1);
    expect(equippedSprites[0]!.catalogId).toBe('sprite_pool');
    expect(player.carriedSpriteType).toBe('pool');
    expect(player.carriedSpriteSleeping).toBe(false);
    expect(toasts.some((m) => m.includes('Sprite trocado'))).toBe(true);

    // O Sprite Kitty anterior deve ter sido dropado no chão preservando o cooldown!
    expect(room.state.worldItems.has('w_pool')).toBe(false);
    expect(room.state.worldItems.size).toBe(1);
    const dropped = Array.from(room.state.worldItems.values())[0] as WorldItemSchema;
    expect(dropped.catalogId).toBe('sprite_kitty');
    expect(dropped.cooldownRemaining).toBe(12);
    expect(dropped.aiState).toBe('sleep');

    // Otimização Knapsack com 2 Sprites disponíveis também mantém no máximo 1 Sprite!
    const opt = room.optimizePlayerKnapsack('p_swap', [dropped.id]);
    expect(opt).not.toBeNull();
    const afterOptSprites = player.backpack.filter((i) => i.category === 'sprite');
    expect(afterOptSprites).toHaveLength(1);
  });

  it('respawna inimigos e loot apenas em pontos distantes e fora da linha de visão dos jogadores', () => {
    const room = Object.create(RaidRoom.prototype) as any;
    room.state = new RaidState();
    room.map = generateBackroomsMap(77777);
    room.entityManager = new EntityManager();
    room.pendingEntityRespawns = [];
    room.pendingLootRespawns = [];
    room.zoneWalkableCache = null;
    room.entityRespawnSeq = 0;
    room.itemSeq = 0;

    const spawn = room.map.playerSpawns[0];
    const p = new PlayerSchema();
    p.id = 'p_watch';
    p.x = spawn.x;
    p.z = spawn.z;
    p.alive = true;
    room.state.players.set(p.id, p);

    const now = 100_000;
    room.scheduleEntityRespawn('bacteria', 0, now);
    room.scheduleLootRespawn('loot', 'vhs_tape', 0, now);
    room.scheduleLootRespawn('ammo', 'ammo_box', 0, now);

    // Avança o relógio além dos timers de respawn
    room.processPendingRespawns(now + 120_000);

    expect(room.state.entities.size).toBe(1);
    const respEnt = Array.from(room.state.entities.values())[0] as EntitySchema;
    const entDist = Math.hypot(respEnt.x - p.x, respEnt.z - p.z);
    expect(entDist).toBeGreaterThanOrEqual(24);
    if (entDist < 56) {
      const ray = castRayGrid(
        room.map,
        p.x,
        p.z,
        (respEnt.x - p.x) / entDist,
        (respEnt.z - p.z) / entDist,
        entDist - 0.35,
        0.2,
      );
      expect(ray.hit).toBe(true);
    }

    expect(room.state.worldItems.size).toBe(2);
    for (const item of room.state.worldItems.values() as Iterable<WorldItemSchema>) {
      const d = Math.hypot(item.x - p.x, item.z - p.z);
      expect(d).toBeGreaterThanOrEqual(18);
      if (d < 56) {
        const ray = castRayGrid(
          room.map,
          p.x,
          p.z,
          (item.x - p.x) / d,
          (item.z - p.z) / d,
          d - 0.35,
          0.2,
        );
        expect(ray.hit).toBe(true);
      }
    }
  });

  it('spawna bots e jogadores humanos longe uns dos outros e sempre fora de paredes', () => {
    const room = Object.create(RaidRoom.prototype) as any;
    room.state = new RaidState();
    room.map = generateBackroomsMap(424242);
    room.playerRuntime = new Map();
    room.itemSeq = 0;

    room.spawnBot('bot_alpha', 'Bot_Venture', 1, '#f97316');
    room.spawnBot('bot_beta', 'Bot_Liminal', 2, '#ef4444');
    room.onJoin({ sessionId: 'human_1', send: () => {} } as any, { nickname: 'Jogador' });

    const all = Array.from(room.state.players.values()) as PlayerSchema[];
    expect(all).toHaveLength(3);
    for (const pl of all) {
      expect(isWallAtWorld(room.map, pl.x, pl.z)).toBe(false);
    }
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const d = Math.hypot(all[i].x - all[j].x, all[i].z - all[j].z);
        expect(d).toBeGreaterThanOrEqual(40);
      }
    }
  });
});
