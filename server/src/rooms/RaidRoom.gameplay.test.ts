import { describe, expect, it } from 'vitest';
import { GAME_CONSTANTS, LOOT_CATALOG, WEAPONS, getWeaponDamage } from '@spritebreach/shared';
import { EntitySchema, ExtractionSchema } from '../schema/RaidState.js';
import {
  MAP_CENTER,
  addPlayer,
  addWorldLoot,
  giveItem,
  makeClient,
  makeRoom,
  tick,
} from '../test/roomHarness.js';

describe('onJoin', () => {
  it('corta nicknames longos e rejeita cores de traje inválidas', () => {
    const room = makeRoom();
    const client = makeClient('c1');
    room.onJoin(client, { nickname: 'X'.repeat(40), suitColor: 'red; drop table' });
    const p = room.state.players.get('c1');
    expect(p.nickname).toHaveLength(18);
    expect(p.suitColor).toBe('#eab308');

    room.onJoin(makeClient('c2'), { suitColor: '#12abEF' });
    expect(room.state.players.get('c2').suitColor).toBe('#12abEF');
  });

  it('começa com vida, escudo e stamina cheios e mochila vazia', () => {
    const room = makeRoom();
    const { player } = addPlayer(room, 'p1');
    expect(player.hp).toBe(GAME_CONSTANTS.MAX_HP);
    expect(player.shield).toBe(GAME_CONSTANTS.MAX_SHIELD);
    expect(player.stamina).toBe(GAME_CONSTANTS.MAX_STAMINA);
    expect(player.backpack.length).toBe(0);
    expect(player.backpackCapacity).toBe(GAME_CONSTANTS.BACKPACK_CAPACITY);
  });
});

describe('dano, escudo e morte', () => {
  it('o overshield absorve o dano antes da vida', () => {
    const room = makeRoom();
    const { player } = addPlayer(room, 'p1');
    room.applyDamageToPlayer(player, 30);
    expect(player.shield).toBe(GAME_CONSTANTS.MAX_SHIELD - 30);
    expect(player.hp).toBe(GAME_CONSTANTS.MAX_HP);

    room.applyDamageToPlayer(player, 35); // 20 no escudo + 15 na vida
    expect(player.shield).toBe(0);
    expect(player.hp).toBe(GAME_CONSTANTS.MAX_HP - 15);
  });

  it('ao morrer: alive=false, abate creditado, mochila no chão e relatório enviado', () => {
    const room = makeRoom();
    const { player: victim, client } = addPlayer(room, 'vitima');
    const { player: killer } = addPlayer(room, 'atirador');
    giveItem(victim, 'bp_1', { catalogId: 'vhs_tape', weight: 3, value: 85, category: 'relic' });
    giveItem(victim, 'bp_2', { catalogId: 'sprite_air', weight: 3, value: 120, category: 'sprite', spriteType: 'air' });

    room.applyDamageToPlayer(victim, 999, killer);

    expect(victim.alive).toBe(false);
    expect(victim.hp).toBe(0);
    expect(killer.kills).toBe(1);
    expect(victim.backpack.length).toBe(0);
    expect(victim.carriedSpriteType).toBe('');
    const dropped = Array.from(room.state.worldItems.values()) as any[];
    expect(dropped.map((w) => w.catalogId).sort()).toEqual(['sprite_air', 'vhs_tape']);
    expect(dropped.every((w) => w.ownerDrop)).toBe(true);

    const report = client.sent.find((m) => m.type === 'raid_report')?.payload;
    expect(report).toMatchObject({ extracted: false, reason: 'eliminated', extractedValue: 0 });
  });

  it('um jogador morto não morre de novo nem dá abate duas vezes', () => {
    const room = makeRoom();
    const { player: victim, client } = addPlayer(room, 'vitima');
    const { player: killer } = addPlayer(room, 'atirador');
    room.applyDamageToPlayer(victim, 999, killer);
    room.applyDamageToPlayer(victim, 999, killer);
    expect(killer.kills).toBe(1);
    expect(client.sent.filter((m) => m.type === 'raid_report')).toHaveLength(1);
  });

  it('o escudo regenera só depois de SHIELD_REGEN_DELAY_MS sem tomar dano', () => {
    const room = makeRoom();
    const { player } = addPlayer(room, 'p1');
    player.shield = 0;
    room.playerRuntime.get('p1').lastDamageAt = Date.now();
    tick(room, 20);
    expect(player.shield).toBe(0);

    room.playerRuntime.get('p1').lastDamageAt = Date.now() - GAME_CONSTANTS.SHIELD_REGEN_DELAY_MS;
    tick(room, GAME_CONSTANTS.TICK_RATE_HZ); // 1 s
    expect(player.shield).toBeCloseTo(GAME_CONSTANTS.SHIELD_REGEN_PER_SEC, 0);
  });
});

describe('tiros', () => {
  it('acerta um jogador na linha de tiro e aplica o dano da arma', () => {
    const room = makeRoom();
    const { player: shooter, client } = addPlayer(room, 'atirador', MAP_CENTER, MAP_CENTER);
    const { player: target } = addPlayer(room, 'alvo', MAP_CENTER + 6, MAP_CENTER);
    shooter.weaponId = 'rifle';
    shooter.weaponRarity = 'epic';

    room.handleShoot(client, { dirX: 1, dirY: 0, dirZ: 0 });

    const dmg = getWeaponDamage('rifle', 'epic');
    expect(target.shield + target.hp).toBe(GAME_CONSTANTS.MAX_SHIELD + GAME_CONSTANTS.MAX_HP - dmg);
    expect(client.sent.some((m) => m.type === 'hit_feedback' && m.payload.targetType === 'player')).toBe(true);
  });

  it('parede bloqueia o tiro', () => {
    const room = makeRoom();
    const map = room.map;
    // z no centro de uma célula: com z na borda, o spread aleatório podia
    // fazer o raio passar pela célula vizinha (teste instável)
    const z = MAP_CENTER + map.cellSize / 2;
    const { player: shooter, client } = addPlayer(room, 'atirador', MAP_CENTER, z);
    const { player: target } = addPlayer(room, 'alvo', MAP_CENTER + 10, z);
    // parede numa célula entre os dois
    const gx = Math.floor((MAP_CENTER + 5) / map.cellSize);
    const gz = Math.floor(z / map.cellSize);
    map.walls[gz * map.size + gx] = 1;

    room.handleShoot(client, { dirX: 1, dirY: 0, dirZ: 0 });
    expect(target.hp).toBe(GAME_CONSTANTS.MAX_HP);
    expect(target.shield).toBe(GAME_CONSTANTS.MAX_SHIELD);
    void shooter;
  });

  it('respeita a cadência da arma (não dá para atirar mais rápido que fireRateMs)', () => {
    const room = makeRoom();
    const { client } = addPlayer(room, 'atirador', MAP_CENTER, MAP_CENTER);
    const { player: target } = addPlayer(room, 'alvo', MAP_CENTER + 6, MAP_CENTER);
    for (let i = 0; i < 5; i++) room.handleShoot(client, { dirX: 1, dirY: 0, dirZ: 0 });
    const dmg = getWeaponDamage('pistol', 'common');
    expect(target.shield).toBe(GAME_CONSTANTS.MAX_SHIELD - dmg);
    expect(WEAPONS.pistol.fireRateMs).toBeGreaterThan(0);
  });

  it('matar uma entidade remove ela, avisa os clientes da morte e não deixa loot', () => {
    const room = makeRoom();
    const { player: shooter, client } = addPlayer(room, 'atirador', MAP_CENTER, MAP_CENTER);
    shooter.weaponId = 'rifle';
    shooter.weaponRarity = 'legendary';
    const ent = new EntitySchema();
    ent.id = 'ent_1';
    ent.kind = 'bacteria';
    ent.x = MAP_CENTER + 5;
    ent.z = MAP_CENTER;
    ent.hp = 1;
    room.state.entities.set(ent.id, ent);

    room.handleShoot(client, { dirX: 1, dirY: 0, dirZ: 0 });
    expect(room.state.entities.has('ent_1')).toBe(false);
    const hit = room.broadcasts.find((m: any) => m.type === 'entity_hit');
    expect(hit?.payload).toMatchObject({ entityId: 'ent_1', fatal: true });
    // entidades não dropam loot: a animação de morte acontece só no cliente
    expect(room.state.worldItems.size).toBe(0);
  });
});

describe('loot e mochila', () => {
  it('coleta item próximo e ignora item fora do raio de interação', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    addWorldLoot(room, 'perto', 'vhs_tape', MAP_CENTER + 1, MAP_CENTER);
    addWorldLoot(room, 'longe', 'vhs_tape', MAP_CENTER + GAME_CONSTANTS.LOOT_INTERACT_RADIUS + 2, MAP_CENTER);

    room.handlePickup(client, { worldItemId: 'longe' });
    expect(player.backpack.length).toBe(0);
    room.handlePickup(client, { worldItemId: 'perto' });
    expect(player.backpack.length).toBe(1);
    expect(room.state.worldItems.has('perto')).toBe(false);
  });

  it('mochila permite sobrepeso com alerta até o limite extremo e recusa além dele sugerindo o Scanner', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    player.backpackCapacity = 10;
    const maxOverload = 10 + GAME_CONSTANTS.BACKPACK_MAX_OVERLOAD_EXTRA;
    giveItem(player, 'bp_1', { catalogId: 'liminal_cube', weight: maxOverload - 1, value: 310 });
    addWorldLoot(room, 'w1', 'vhs_tape', MAP_CENTER, MAP_CENTER); // w=3 → excede limite extremo

    room.handlePickup(client, { worldItemId: 'w1' });
    expect(player.backpack.length).toBe(1);
    expect(room.state.worldItems.has('w1')).toBe(true);
    expect(client.sent.some((m) => m.type === 'toast' && /Scanner/.test(m.payload.message))).toBe(true);
    // mesmo recusado, o item conta como descoberto para o relatório
    expect(room.playerRuntime.get('p1').discoveredItems.has('w1')).toBe(true);
  });

  it('pegar arma troca pela arma atual, que fica no chão', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    addWorldLoot(room, 'gun', '', MAP_CENTER, MAP_CENTER);
    const gun = room.state.worldItems.get('gun');
    gun.kind = 'weapon';
    gun.weaponId = 'shotgun';
    gun.weaponRarity = 'rare';

    room.handlePickup(client, { worldItemId: 'gun' });
    expect(player.weaponId).toBe('shotgun');
    expect(player.weaponRarity).toBe('rare');
    expect(gun.weaponId).toBe('pistol');
    expect(gun.weaponRarity).toBe('common');
  });

  it('soltar item tira da mochila e coloca no chão perto do jogador', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    giveItem(player, 'bp_1', { catalogId: 'sprite_water', weight: 4, value: 140, category: 'sprite', spriteType: 'water' });
    room.syncCarriedSprite(player);
    expect(player.carriedSpriteType).toBe('water');

    room.handleDropItem(client, { instanceId: 'bp_1' });
    expect(player.backpack.length).toBe(0);
    expect(player.carriedSpriteType).toBe('');
    const [w] = Array.from(room.state.worldItems.values()) as any[];
    expect(w.catalogId).toBe('sprite_water');
    expect(Math.hypot(w.x - player.x, w.z - player.z)).toBeLessThan(1);
  });
});

describe('Sprites', () => {
  const setup = (spriteType: string) => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    const entry = LOOT_CATALOG[`sprite_${spriteType}`] ?? LOOT_CATALOG.sprite_lobby;
    giveItem(player, 'sp', {
      catalogId: entry.catalogId,
      weight: entry.weight,
      value: entry.value,
      category: 'sprite',
      spriteType,
    });
    return { room, player, client };
  };

  it('Lobby (Sobrevivência): +40 HP e +35 Shield, colocando Sprite em cooldown sem consumir', () => {
    const { room, player, client } = setup('lobby');
    player.hp = 30;
    player.shield = 0;
    room.handleActivateSprite(client, { instanceId: 'sp' });
    expect(player.hp).toBe(70);
    expect(player.shield).toBe(35);
    expect(player.backpack.length).toBe(1);
    expect(player.backpack[0]!.cooldownRemaining).toBeGreaterThan(0);
  });

  it('Lobby não passa da vida máxima', () => {
    const { room, player, client } = setup('lobby');
    player.hp = 90;
    room.handleActivateSprite(client, { instanceId: 'sp' });
    expect(player.hp).toBe(GAME_CONSTANTS.MAX_HP);
  });

  it('Sirene ! (Sobrevivência): stamina cheia e boost de velocidade', () => {
    const { room, player, client } = setup('run');
    player.stamina = 0;
    room.handleActivateSprite(client, { instanceId: 'sp' });
    expect(player.stamina).toBe(GAME_CONSTANTS.MAX_STAMINA);
    expect(player.speedBoostUntil).toBeGreaterThan(Date.now());
  });

  it('Fliperama Neon (PvE): atordoa entidades no raio', () => {
    const { room, client } = setup('arcade');
    const near = new EntitySchema();
    near.id = 'perto';
    near.x = MAP_CENTER + 5;
    near.z = MAP_CENTER;
    const far = new EntitySchema();
    far.id = 'longe';
    far.x = MAP_CENTER + 40;
    far.z = MAP_CENTER;
    room.state.entities.set(near.id, near);
    room.state.entities.set(far.id, far);
    room.entityManager.spawnFromMap(room.state, { ...room.map, entitySpawns: [] });
    for (const id of ['perto', 'longe']) {
      room.entityManager.runtime.set(id, {
        stunnedUntil: 0,
        alertedUntil: 0,
        targetX: 0,
        targetZ: 0,
        attackCooldownUntil: 0,
        patrolTimer: 0,
      });
    }

    room.handleActivateSprite(client, { instanceId: 'sp' });
    expect(near.state).toBe('stunned');
    expect(far.state).not.toBe('stunned');
    expect(room.broadcasts.some((b: any) => b.type === 'sprite_flash')).toBe(true);
  });

  it('Janela 188 (PvP): aplica flashbang e lentidão em jogador rival no raio', () => {
    const { room, client } = setup('window');
    const { client: rivalClient } = addPlayer(room, 'p2', MAP_CENTER + 6, MAP_CENTER);
    room.handleActivateSprite(client, { instanceId: 'sp' });
    expect(rivalClient.sent.some((m) => m.type === 'pvp_effect' && m.payload.kind === 'flashbang')).toBe(true);
  });

  it('não ativa item que não é Sprite', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    giveItem(player, 'relic', { catalogId: 'vhs_tape', category: 'relic' });
    room.handleActivateSprite(client, { instanceId: 'relic' });
    expect(player.backpack.length).toBe(1);
  });
});

describe('extração e fim de raid', () => {
  const withExtraction = () => {
    const room = makeRoom();
    const ext = new ExtractionSchema();
    ext.id = 'ext_1';
    ext.x = MAP_CENTER;
    ext.z = MAP_CENTER;
    room.state.extractions.push(ext);
    return { room, ext };
  };

  it('só ativa a Fenda de perto', () => {
    const { room, ext } = withExtraction();
    const { client } = addPlayer(room, 'p1', MAP_CENTER + GAME_CONSTANTS.EXTRACTION_RADIUS + 5, MAP_CENTER);
    room.handleStartExtraction(client, { extractionId: 'ext_1' });
    expect(ext.status).toBe('idle');
  });

  it('contagem regressiva: quem está na Fenda no fim extrai com os itens e o relatório', () => {
    const { room, ext } = withExtraction();
    const { player, client } = addPlayer(room, 'p1');
    const { player: away, client: awayClient } = addPlayer(room, 'p2', MAP_CENTER + 30, MAP_CENTER);
    giveItem(player, 'bp_1', { catalogId: 'liminal_cube', name: 'Cubo', weight: 8, value: 310, category: 'relic', rarity: 'epic' });
    room.playerRuntime.get('p1').discoveredItems.set('bp_1', {
      instanceId: 'bp_1', catalogId: 'liminal_cube', name: 'Cubo', weight: 8, value: 310, category: 'relic', rarity: 'epic',
    });

    room.handleStartExtraction(client, { extractionId: 'ext_1' });
    expect(ext.status).toBe('counting');
    expect(ext.triggeredBy).toBe('p1');
    expect(room.broadcasts.some((b: any) => b.type === 'toast' && b.payload.type === 'alert')).toBe(true);

    tick(room, GAME_CONSTANTS.EXTRACTION_COUNTDOWN_SEC * GAME_CONSTANTS.TICK_RATE_HZ + 2);

    expect(player.extracted).toBe(true);
    expect(away.extracted).toBe(false);
    const report = client.sent.find((m) => m.type === 'raid_report')?.payload;
    expect(report).toMatchObject({ extracted: true, reason: 'extracted', extractedValue: 310, efficiencyPct: 100 });
    expect(awayClient.sent.some((m) => m.type === 'raid_report')).toBe(false);
    expect(ext.status).toBe('idle');
  });

  it('não reinicia uma contagem que já está rolando', () => {
    const { room, ext } = withExtraction();
    const { client } = addPlayer(room, 'p1');
    room.handleStartExtraction(client, { extractionId: 'ext_1' });
    tick(room, 40);
    const before = ext.countdown;
    room.handleStartExtraction(client, { extractionId: 'ext_1' });
    expect(ext.countdown).toBe(before);
  });

  it('entra em Apagão nos últimos 120 s e encerra a raid quando o tempo acaba', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    room.state.timeRemaining = 121;
    tick(room, GAME_CONSTANTS.TICK_RATE_HZ * 2);
    expect(room.state.phase).toBe('blackout');

    room.state.timeRemaining = 0.01;
    tick(room, 1);
    expect(room.state.phase).toBe('ended');
    expect(player.alive).toBe(false);
    const report = client.sent.find((m) => m.type === 'raid_report')?.payload;
    expect(report).toMatchObject({ extracted: false, reason: 'blackout' });
  });

  it('sair da sala no meio da raid derruba a mochila no chão', () => {
    const room = makeRoom();
    const { player, client } = addPlayer(room, 'p1');
    giveItem(player, 'bp_1', { catalogId: 'vhs_tape', weight: 3, value: 85 });
    room.onLeave(client);
    expect(room.state.players.has('p1')).toBe(false);
    expect(room.state.worldItems.size).toBe(1);
  });
});
