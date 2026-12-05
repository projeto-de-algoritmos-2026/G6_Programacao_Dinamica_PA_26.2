import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, LOOT_CATALOG, solveKnapsack01 } from '@spritebreach/shared';
import { BackpackItemSchema, PlayerSchema, RaidState, WorldItemSchema } from '../schema/RaidState.js';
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
});
