import { describe, expect, it } from 'vitest';
import {
  GAME_CONSTANTS,
  generateBackroomsMap,
  generateSignalEvents,
  solveWeightedIntervalScheduling,
  type SignalEventDTO,
} from '@spritebreach/shared';
import { PlayerSchema, RaidState, SignalEventSchema } from '../schema/RaidState.js';
import { RaidRoom } from './RaidRoom.js';

const DT = 1 / GAME_CONSTANTS.TICK_RATE_HZ;

function makeRoom(events: SignalEventDTO[]) {
  const room = Object.create(RaidRoom.prototype) as any;
  room.state = new RaidState();
  room.playerRuntime = new Map();
  room.itemSeq = 0;
  room.raidStartTime = Date.now();
  room.clients = [];
  room.broadcast = () => {};
  for (const ev of events) room.state.signals.push(room.toSignalSchema(ev));
  return room;
}

function addPlayer(room: any, id: string, x: number, z: number): PlayerSchema {
  const p = new PlayerSchema();
  p.id = id;
  p.nickname = id;
  p.x = x;
  p.z = z;
  room.state.players.set(id, p);
  room.playerRuntime.set(id, {
    lastDamageAt: 0,
    lastShotAt: 0,
    slideUntil: 0,
    slideCooldownUntil: 0,
    slideDirX: 0,
    slideDirZ: 0,
    discoveredItems: new Map(),
    startedAt: Date.now(),
    signalPresence: new Map(),
    capturedSignals: new Set(),
  });
  room.clients.push({ sessionId: id, send: () => {} });
  return p;
}

const ev = (id: string, start: number, end: number, x: number, value = 100): SignalEventDTO => ({
  id,
  name: id,
  start,
  end,
  value,
  x,
  z: 50,
  zone: 0,
  rewardCatalogIds: ['vhs_tape'],
});

/** Avança a simulação de t0 até t1 chamando updateSignals a 20 Hz. */
function run(room: any, t0: number, t1: number, eachTick?: (t: number) => void) {
  for (let t = t0; t < t1; t += DT) {
    eachTick?.(t);
    room.updateSignals(t, DT);
  }
}

describe('Sinais Liminais (Weighted Interval Scheduling no servidor)', () => {
  it('só sintoniza estando no raio antes de a janela abrir', () => {
    const room = makeRoom([ev('A', 30, 60, 50)]);
    const p = addPlayer(room, 'p1', 50, 50);
    run(room, 0, 5); // cedo demais (antes de start - lead)
    expect(p.tunedSignalId).toBe('');
    run(room, 5, 30);
    expect(p.tunedSignalId).toBe('A');
  });

  it('chegar depois que a janela abriu não sintoniza mais', () => {
    const room = makeRoom([ev('A', 30, 60, 50)]);
    const p = addPlayer(room, 'p1', 200, 50);
    run(room, 0, 31);
    p.x = 50;
    run(room, 31, 61);
    expect(p.tunedSignalId).toBe('');
    expect(room.playerRuntime.get('p1').capturedSignals.size).toBe(0);
  });

  it('captura com presença ≥ 60% da janela e solta as recompensas no farol', () => {
    const room = makeRoom([ev('A', 30, 60, 50)]);
    const p = addPlayer(room, 'p1', 50, 50);
    // fica no raio até t = 50 (20 de 30 s = 66%), depois sai
    run(room, 10, 61, (t) => {
      if (t >= 50) p.x = 200;
    });
    expect(room.playerRuntime.get('p1').capturedSignals.has('A')).toBe(true);
    expect(room.state.signals[0].status).toBe('done');
    expect(room.state.signals[0].capturedBy).toBe('p1');
    expect(room.state.worldItems.size).toBe(1);
    expect(p.tunedSignalId).toBe('');
  });

  it('não captura com presença abaixo de 60%', () => {
    const room = makeRoom([ev('A', 30, 60, 50)]);
    const p = addPlayer(room, 'p1', 50, 50);
    run(room, 10, 61, (t) => {
      if (t >= 40) p.x = 200; // só 10 de 30 s
    });
    expect(room.playerRuntime.get('p1').capturedSignals.size).toBe(0);
    expect(room.state.worldItems.size).toBe(0);
  });

  it('preso a um sinal, não sintoniza outro que se sobrepõe a ele', () => {
    // A [30,60) e B [50,90) se sobrepõem; C [60,90) só encosta em A
    const room = makeRoom([ev('A', 30, 60, 50), ev('B', 50, 90, 52), ev('C', 60, 90, 54)]);
    const p = addPlayer(room, 'p1', 50, 50);
    run(room, 10, 91);
    const captured = room.playerRuntime.get('p1').capturedSignals;
    expect(captured.has('A')).toBe(true);
    expect(captured.has('B')).toBe(false);
    expect(captured.has('C')).toBe(true);
  });

  it('um jogador que segue o plano da PD captura exatamente o ótimo M[n]', () => {
    for (const seed of [7, 1337, 4242]) {
      const map = generateBackroomsMap(seed);
      const events = generateSignalEvents(map);
      const plan = solveWeightedIntervalScheduling(events);
      const room = makeRoom(events);
      const p = addPlayer(room, 'p1', -1000, -1000);

      // "teletransporta" para o farol do próximo sinal do plano assim que o anterior termina
      const queue = [...plan.selected];
      run(room, 0, GAME_CONSTANTS.RAID_DURATION_SEC, () => {
        const next = queue[0];
        if (!next) return;
        if (p.tunedSignalId === '' && room.state.signals.find((s: any) => s.id === next.id).status !== 'scheduled') {
          queue.shift();
          return;
        }
        p.x = next.x;
        p.z = next.z;
      });

      const report = room.buildRaidReport(p, true, 'extracted');
      expect(report.signals.optimalValue).toBe(plan.maxValue);
      expect(report.signals.capturedValue).toBe(plan.maxValue);
      expect(report.signals.efficiencyPct).toBe(100);
      expect(report.signals.capturedIds.sort()).toEqual(plan.selected.map((s) => s.id).sort());
    }
  });

  it('bots ignoram os sinais', () => {
    const room = makeRoom([ev('A', 30, 60, 50)]);
    const bot = addPlayer(room, 'bot', 50, 50);
    bot.isBot = true;
    run(room, 10, 61);
    expect(bot.tunedSignalId).toBe('');
    expect(room.state.signals[0].capturedBy).toBe('');
  });

  it('o schema guarda as recompensas do sinal', () => {
    const room = makeRoom([ev('A', 30, 60, 50)]);
    const sig = room.state.signals[0] as SignalEventSchema;
    expect(Array.from(sig.rewardCatalogIds)).toEqual(['vhs_tape']);
  });
});
