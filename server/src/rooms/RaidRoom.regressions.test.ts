import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS } from '@spritebreach/shared';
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
    signalPresence: new Map(),
    capturedSignals: new Set(),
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
    expect(report.optimalValue).toBe(310);
    expect(report.extractedValue).toBe(310);
    expect(report.efficiencyPct).toBe(100);
  });

  it('não aplica dano ambiental nos cantos do mapa durante o Apagão', () => {
    const room = makeRoom();
    room.state.timeRemaining = 10;
    const corner = (GAME_CONSTANTS.GRID_SIZE - 2) * GAME_CONSTANTS.CELL_SIZE;
    const player = addPlayer(room, 'p1', corner, corner);
    player.shield = 0;
    room.playerRuntime.get('p1').lastDamageAt = Date.now();

    runSeconds(room, 5);
    expect(player.hp).toBe(GAME_CONSTANTS.MAX_HP);
  });
});
