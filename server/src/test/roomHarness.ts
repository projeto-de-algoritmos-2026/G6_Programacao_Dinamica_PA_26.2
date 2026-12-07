import { GAME_CONSTANTS, type BackroomsMap } from '@spritebreach/shared';
import { BotBrain } from '../ai/BotBrain.js';
import { EntityManager } from '../ai/EntityManager.js';
import { BackpackItemSchema, PlayerSchema, RaidState, WorldItemSchema } from '../schema/RaidState.js';
import { RaidRoom } from '../rooms/RaidRoom.js';

/** Centro do mapa: sempre dentro da zona segura da Tempestade. */
export const MAP_CENTER = (GAME_CONSTANTS.GRID_SIZE * GAME_CONSTANTS.CELL_SIZE) / 2;

/** Mapa aberto (sem paredes internas), só com a borda sólida. */
export function makeOpenMap(): BackroomsMap {
  const size = GAME_CONSTANTS.GRID_SIZE;
  const walls = new Uint8Array(size * size);
  for (let i = 0; i < size; i++) {
    walls[i] = 1;
    walls[(size - 1) * size + i] = 1;
    walls[i * size] = 1;
    walls[i * size + size - 1] = 1;
  }
  return {
    seed: 1,
    size,
    cellSize: GAME_CONSTANTS.CELL_SIZE,
    walls,
    zones: new Uint8Array(size * size),
    playerSpawns: [{ x: MAP_CENTER, z: MAP_CENTER }],
    extractions: [],
    lootSpawns: [],
    weaponSpawns: [],
    entitySpawns: [],
  };
}

export interface FakeClient {
  sessionId: string;
  sent: Array<{ type: string; payload: any }>;
  send: (type: string, payload?: any) => void;
}

export function makeClient(sessionId: string): FakeClient {
  const client: FakeClient = {
    sessionId,
    sent: [],
    send: (type, payload) => client.sent.push({ type, payload }),
  };
  return client;
}

/**
 * Cria uma RaidRoom sem o Colyseus por trás (sem rede e sem setSimulationInterval),
 * para testar as regras do jogo chamando os handlers diretamente.
 */
export function makeRoom(map: BackroomsMap = makeOpenMap()) {
  const room = Object.create(RaidRoom.prototype) as any;
  room.state = new RaidState();
  room.map = map;
  room.entityManager = new EntityManager();
  room.playerRuntime = new Map();
  room.botBrain = new BotBrain();
  room.worldSpriteRuntime = new Map();
  room.pendingEntityRespawns = [];
  room.pendingLootRespawns = [];
  room.zoneWalkableCache = null;
  room.entityRespawnSeq = 0;
  room.nextRespawnCheckAt = 0;
  room.itemSeq = 0;
  room.raidStartTime = Date.now();
  room.clients = [] as FakeClient[];
  room.broadcasts = [] as Array<{ type: string; payload: any }>;
  room.broadcast = (type: string, payload: any) => room.broadcasts.push({ type, payload });
  return room;
}

export function addPlayer(room: any, id: string, x = MAP_CENTER, z = MAP_CENTER) {
  const client = makeClient(id);
  room.clients.push(client);
  room.onJoin(client, { nickname: id });
  const player = room.state.players.get(id) as PlayerSchema;
  player.x = x;
  player.z = z;
  return { player, client };
}

export function addWorldLoot(room: any, id: string, catalogId: string, x: number, z: number) {
  const w = new WorldItemSchema();
  w.id = id;
  w.kind = 'loot';
  w.catalogId = catalogId;
  w.x = x;
  w.z = z;
  w.isSprite = catalogId.startsWith('sprite_');
  room.state.worldItems.set(id, w);
  return w;
}

export function giveItem(
  player: PlayerSchema,
  instanceId: string,
  fields: Partial<Pick<BackpackItemSchema, 'catalogId' | 'name' | 'weight' | 'value' | 'category' | 'rarity' | 'spriteType'>>,
) {
  const bp = new BackpackItemSchema();
  bp.instanceId = instanceId;
  Object.assign(bp, fields);
  player.backpack.push(bp);
  return bp;
}

/** Roda N ticks do loop do servidor (20 Hz). */
export function tick(room: any, count = 1) {
  for (let i = 0; i < count; i++) room.updateLoop(1000 / GAME_CONSTANTS.TICK_RATE_HZ);
}
