import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, computeStormRadius, getStormCenter } from '@spritebreach/shared';
import { PlayerSchema, RaidState, WorldItemSchema } from '../schema/RaidState.js';
import { RaidRoom } from './RaidRoom.js';

/** Monta uma RaidRoom sem passar pelo Colyseus (sem rede, sem simulação). */
function makeRoom() {
  const room = Object.create(RaidRoom.prototype) as any;
  room.state = new RaidState();
  room.playerRuntime = new Map();
  room.itemSeq = 0;
  room.raidStartTime = Date.now();
  room.clients = [];
  room.entityManager = { update: () => {} };
  room.botTimers = new Map();
  return room;
}

function addPlayer(room: any, id: string, x = 20, z = 20): PlayerSchema {
  const player = new PlayerSchema();
  player.id = id;
  player.x = x;
  player.z = z;
  room.state.players.set(id, player);
  room.playerRuntime.set(id, {
    lastDamageAt: 0,
    lastShotAt: 0,
    lastNoiseAt: 0,
    slideUntil: 0,
    slideCooldownUntil: 0,
    slideDirX: 0,
    slideDirZ: 0,
    vx: 0,
    vz: 0,
    isSprinting: false,
    sprintExhausted: false,
    flashlightOn: true,
    discoveredItems: new Map(),
    startedAt: Date.now(),
    stormDamageAcc: 0,
  });
  return player;
}

function runSeconds(room: any, seconds: number) {
  for (let i = 0; i < GAME_CONSTANTS.TICK_RATE_HZ * seconds; i++) {
    room.updateLoop(1000 / GAME_CONSTANTS.TICK_RATE_HZ);
  }
}

function fakeClient(sessionId: string) {
  return { sessionId, send: () => {} } as any;
}

describe('RaidRoom: regressões', () => {
  it('soltar e pegar de novo o mesmo item não duplica o "ótimo teórico" do relatório', () => {
    const room = makeRoom();
    const player = addPlayer(room, 'p1');
    const client = fakeClient('p1');

    const w = new WorldItemSchema();
    w.id = 'witem_1';
    w.kind = 'loot';
    w.catalogId = 'liminal_cube'; // w=8, v=310
    w.x = 20;
    w.z = 20;
    room.state.worldItems.set(w.id, w);

    // pega, solta, pega de novo, solta, pega de novo
    room.handlePickup(client, { worldItemId: 'witem_1' });
    for (let i = 0; i < 2; i++) {
      const instanceId = player.backpack[0]!.instanceId;
      room.handleDropItem(client, { instanceId });
      const droppedId = Array.from(room.state.worldItems.keys())[0] as string;
      room.handlePickup(client, { worldItemId: droppedId });
    }

    const discovered = room.playerRuntime.get('p1').discoveredItems;
    expect(discovered.size).toBe(1);

    const report = room.buildRaidReport(player, true, 'extracted');
    // Antes da correção o ótimo contava 3 cubos com só 1 cubo físico na raid.
    expect(report.optimalValue).toBe(310);
    expect(report.extractedValue).toBe(310);
    expect(report.efficiencyPct).toBe(100);
  });

  it('antes do Apagão, ninguém toma dano da Tempestade, nem no canto do mapa', () => {
    const room = makeRoom();
    room.state.timeRemaining = GAME_CONSTANTS.RAID_DURATION_SEC;
    const center = getStormCenter();
    const corner = (GAME_CONSTANTS.GRID_SIZE - 2) * GAME_CONSTANTS.CELL_SIZE;
    const player = addPlayer(room, 'p1', corner, corner);
    expect(Math.hypot(corner - center.x, corner - center.z)).toBeLessThan(
      computeStormRadius(GAME_CONSTANTS.RAID_DURATION_SEC),
    );

    runSeconds(room, 5);
    expect(player.shield).toBe(GAME_CONSTANTS.MAX_SHIELD);
    expect(player.hp).toBe(GAME_CONSTANTS.MAX_HP);
  });

  it('a Tempestade causa STORM_DAMAGE_PER_SEC (e não 20 HP/s) a quem está fora da zona', () => {
    const room = makeRoom();
    // fim do Apagão: raio mínimo
    room.state.timeRemaining = 10;
    const player = addPlayer(room, 'p1', 8, 8);
    player.shield = 0;
    // acabou de tomar dano: o escudo não regenera durante o teste
    room.playerRuntime.get('p1').lastDamageAt = Date.now();

    runSeconds(room, 5);
    expect(GAME_CONSTANTS.MAX_HP - player.hp).toBe(GAME_CONSTANTS.STORM_DAMAGE_PER_SEC * 5);
  });
});
