import { Room, type Client } from '@colyseus/core';

import {
  accumulateStormDamage,
  castRayGrid,
  computeRaidEfficiency,
  computeStormRadius,
  GAME_CONSTANTS,
  generateBackroomsMap,
  generateSignalEvents,
  getStormCenter,
  getWeaponDamage,
  LOOT_CATALOG,
  resolveCircleGridCollision,
  solveKnapsack01,
  solveWeightedIntervalScheduling,
  WEAPONS,
  type ActivateSpriteMessage,
  type BackroomsMap,
  type BackpackItemDTO,
  type DropItemMessage,
  type KnapsackItem,
  type OptimizeKnapsackMessage,
  type PickupItemMessage,
  type PlayerInputMessage,
  type RaidReport,
  type Rarity,
  type ShootMessage,
  type SignalEventDTO,
  type StartExtractionMessage,
  type WeaponId,
} from '@spritebreach/shared';
import { BotBrain } from '../ai/BotBrain.js';
import { EntityManager } from '../ai/EntityManager.js';
import {
  BackpackItemSchema,
  ExtractionSchema,
  PlayerSchema,
  RaidState,
  SignalEventSchema,
  WorldItemSchema,
} from '../schema/RaidState.js';

interface JoinOptions {
  nickname?: string;
  suitColor?: string;
  soloMode?: boolean;
  seed?: number;
}

interface PlayerRuntime {
  lastDamageAt: number;
  lastShotAt: number;
  lastNoiseAt: number;
  slideUntil: number;
  slideCooldownUntil: number;
  slideDirX: number;
  slideDirZ: number;
  vx: number;
  vz: number;
  isSprinting: boolean;
  sprintExhausted: boolean;
  flashlightOn: boolean;
  discoveredItems: Map<string, BackpackItemDTO>;
  startedAt: number;
  /** Resto fracionário do dano da Tempestade entre ticks. */
  stormDamageAcc: number;
  /** Segundos dentro do raio do sinal sintonizado, por id de sinal. */
  signalPresence: Map<string, number>;
  capturedSignals: Set<string>;
}

export class RaidRoom extends Room<RaidState> {
  private map!: BackroomsMap;
  private entityManager = new EntityManager();
  private playerRuntime = new Map<string, PlayerRuntime>();
  private botBrain = new BotBrain();
  private itemSeq = 0;
  private raidStartTime = Date.now();

  onCreate(options: JoinOptions = {}): void {
    const seed = options.seed ?? Math.floor(Math.random() * 900000) + 100000;
    this.maxClients = 8;

    const state = new RaidState();
    state.seed = seed;
    state.phase = 'active';
    state.timeRemaining = GAME_CONSTANTS.RAID_DURATION_SEC;
    state.stormRadius = computeStormRadius(state.timeRemaining);
    this.setState(state);

    this.map = generateBackroomsMap(seed);
    this.raidStartTime = Date.now();

    // Popular extrações
    for (const ext of this.map.extractions) {
      const schema = new ExtractionSchema();
      schema.id = ext.id;
      schema.x = ext.x;
      schema.z = ext.z;
      schema.status = 'idle';
      schema.countdown = GAME_CONSTANTS.EXTRACTION_COUNTDOWN_SEC;
      state.extractions.push(schema);
    }

    // Popular loot e Sprites no mundo
    for (const sp of this.map.lootSpawns) {
      const entry = LOOT_CATALOG[sp.catalogId];
      if (!entry) continue;
      const item = new WorldItemSchema();
      item.id = `witem_${++this.itemSeq}`;
      item.kind = 'loot';
      item.catalogId = entry.catalogId;
      item.x = sp.x;
      item.z = sp.z;
      item.isSprite = entry.category === 'sprite';
      item.spriteType = entry.spriteType ?? '';
      state.worldItems.set(item.id, item);
    }

    // Popular armas no mundo
    for (const wsp of this.map.weaponSpawns) {
      const item = new WorldItemSchema();
      item.id = `wgun_${++this.itemSeq}`;
      item.kind = 'weapon';
      item.weaponId = wsp.weaponId;
      item.weaponRarity = wsp.rarity;
      item.x = wsp.x;
      item.z = wsp.z;
      state.worldItems.set(item.id, item);
    }

    // Sinais Liminais (Weighted Interval Scheduling)
    for (const ev of generateSignalEvents(this.map)) {
      state.signals.push(this.toSignalSchema(ev));
    }

    // Popular entidades PvE
    this.entityManager.spawnFromMap(state, this.map);

    // Bots opcionais para modo solo/treino PvPvE
    if (options.soloMode) {
      this.spawnBot('bot_alpha', 'Bot_Venture', 1, '#f97316');
      this.spawnBot('bot_beta', 'Bot_Liminal', 2, '#ef4444');
    }

    this.registerHandlers();
    this.setSimulationInterval((dtMs) => this.updateLoop(dtMs), 1000 / GAME_CONSTANTS.TICK_RATE_HZ);
  }

  private registerHandlers(): void {
    this.onMessage('input', (client, msg: PlayerInputMessage) => {
      this.handleInput(client.sessionId, msg);
    });

    this.onMessage('shoot', (client, msg: ShootMessage) => {
      this.handleShoot(client, msg);
    });

    this.onMessage('pickup', (client, msg: PickupItemMessage) => {
      this.handlePickup(client, msg);
    });

    this.onMessage('drop_item', (client, msg: DropItemMessage) => {
      this.handleDropItem(client, msg);
    });

    this.onMessage('optimize_knapsack', (client, msg: OptimizeKnapsackMessage) => {
      this.handleOptimizeKnapsack(client, msg);
    });

    this.onMessage('activate_sprite', (client, msg: ActivateSpriteMessage) => {
      this.handleActivateSprite(client, msg);
    });

    this.onMessage('start_extraction', (client, msg: StartExtractionMessage) => {
      this.handleStartExtraction(client, msg);
    });
  }

  onJoin(client: Client, options: JoinOptions = {}): void {
    const player = new PlayerSchema();
    player.id = client.sessionId;
    player.nickname = (options.nickname || 'Explorer').slice(0, 18);
    player.suitColor =
      typeof options.suitColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(options.suitColor)
        ? options.suitColor
        : '#eab308';

    const spawnIndex = (this.state.players.size) % this.map.playerSpawns.length;
    const spawn = this.map.playerSpawns[spawnIndex];
    player.x = spawn.x;
    player.y = 0;
    player.z = spawn.z;

    this.state.players.set(client.sessionId, player);
    this.playerRuntime.set(client.sessionId, {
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
      signalPresence: new Map(),
      capturedSignals: new Set(),
    });
  }

  onLeave(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (player && player.alive && !player.extracted) {
      this.dropAllBackpackItems(player);
    }
    this.state.players.delete(client.sessionId);
    this.playerRuntime.delete(client.sessionId);
  }

  private spawnBot(id: string, nickname: string, spawnOffset: number, suitColor = '#ef4444'): void {
    const bot = new PlayerSchema();
    bot.id = id;
    bot.nickname = nickname;
    bot.suitColor = suitColor;
    bot.isBot = true;
    const spawn = this.map.playerSpawns[spawnOffset % this.map.playerSpawns.length];
    bot.x = spawn.x;
    bot.z = spawn.z;
    bot.weaponId = 'smg';
    bot.weaponRarity = 'uncommon';

    // Coloca 1 Sprite na mochila do bot para recompensar quem abatê-lo!
    const bonusSprite = new BackpackItemSchema();
    bonusSprite.instanceId = `bot_item_${++this.itemSeq}`;
    bonusSprite.catalogId = 'sprite_air';
    bonusSprite.name = LOOT_CATALOG.sprite_air.name;
    bonusSprite.weight = LOOT_CATALOG.sprite_air.weight;
    bonusSprite.value = LOOT_CATALOG.sprite_air.value;
    bonusSprite.category = 'sprite';
    bonusSprite.rarity = LOOT_CATALOG.sprite_air.rarity;
    bonusSprite.spriteType = 'air';
    bot.backpack.push(bonusSprite);
    bot.carriedSpriteType = 'air';

    this.state.players.set(id, bot);
    this.playerRuntime.set(id, {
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
      signalPresence: new Map(),
      capturedSignals: new Set(),
    });
  }

  private handleInput(playerId: string, msg: PlayerInputMessage): void {
    const player = this.state.players.get(playerId);
    const rt = this.playerRuntime.get(playerId);
    if (!player || !rt || !player.alive || player.extracted) return;

    player.yaw = msg.yaw;
    if (typeof msg.flashlightOn === 'boolean') {
      rt.flashlightOn = msg.flashlightOn;
    }
    const now = Date.now();
    const dt = 1 / GAME_CONSTANTS.TICK_RATE_HZ;

    // Converter movimento local (moveX = direita, moveZ = frente) para mundo pelo yaw
    const sin = Math.sin(msg.yaw);
    const cos = Math.cos(msg.yaw);
    // Frente = (-sin, -cos) no sistema Three.js (câmera olhando -Z quando yaw=0)
    const fwdX = -sin;
    const fwdZ = -cos;
    const rightX = cos;
    const rightZ = -sin;

    let worldDx = rightX * msg.moveX + fwdX * msg.moveZ;
    let worldDz = rightZ * msg.moveX + fwdZ * msg.moveZ;
    const mag = Math.hypot(worldDx, worldDz);
    if (mag > 1) {
      worldDx /= mag;
      worldDz /= mag;
    }

    // Slide Zero Build (C / Ctrl enquanto se move no chão)
    if (
      msg.slide &&
      player.isGrounded &&
      now > rt.slideUntil &&
      now > rt.slideCooldownUntil &&
      player.stamina >= 18 &&
      mag > 0.1
    ) {
      player.stamina -= 18;
      rt.slideUntil = now + GAME_CONSTANTS.SLIDE_DURATION_MS;
      rt.slideCooldownUntil = now + GAME_CONSTANTS.SLIDE_COOLDOWN_MS;
      rt.slideDirX = worldDx;
      rt.slideDirZ = worldDz;
    }

    // Pulo Zero Build (Space — pode cancelar o slide com impulso!)
    if (msg.jump && player.isGrounded) {
      player.vy = GAME_CONSTANTS.JUMP_VELOCITY;
      player.isGrounded = false;
      rt.slideUntil = 0; // cancela slide ao pular
    }

    const sliding = now < rt.slideUntil && player.isGrounded;
    player.isSliding = sliding;

    // Histerese de exaustão de stamina: evita efeito ioiô Walk<->Sprint ao segurar Shift sem fôlego!
    if (player.stamina <= 1.0) {
      rt.sprintExhausted = true;
    } else if (rt.sprintExhausted && player.stamina >= (msg.sprint ? 22 : 14)) {
      rt.sprintExhausted = false;
    }
    const canSprint = !sliding && msg.sprint && !rt.sprintExhausted && player.stamina > 1.0 && mag > 0.1;

    let speed: number = GAME_CONSTANTS.WALK_SPEED;
    if (sliding) {
      const remainingRatio = Math.max(
        0.35,
        (rt.slideUntil - now) / GAME_CONSTANTS.SLIDE_DURATION_MS,
      );
      speed = GAME_CONSTANTS.SLIDE_SPEED * remainingRatio;
      worldDx = rt.slideDirX;
      worldDz = rt.slideDirZ;
    } else if (canSprint) {
      speed = GAME_CONSTANTS.SPRINT_SPEED;
      player.stamina = Math.max(0, player.stamina - 20 * dt);
      if (player.stamina <= 1.0) rt.sprintExhausted = true;
    } else {
      player.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, player.stamina + 18 * dt);
    }

    if (now < player.speedBoostUntil) {
      speed *= 1.35;
    }

    // Física vertical (gravidade + aterrissagem)
    if (!player.isGrounded || player.vy > 0) {
      player.vy += GAME_CONSTANTS.GRAVITY * dt;
      player.y += player.vy * dt;
      if (player.y <= 0) {
        player.y = 0;
        player.vy = 0;
        player.isGrounded = true;
      }
    }

    const sprintingNow = canSprint;
    rt.isSprinting = sprintingNow;
    rt.vx = worldDx * speed;
    rt.vz = worldDz * speed;

    // Ruído de movimento: correr, dar slide ou pular alerta o Bacteria (cego que caça pelo som!).
    // Andar normalmente em silêncio (sem Shift/Slide/Pulo) NÃO emite alerta!
    if ((sliding || msg.jump) && now - rt.lastNoiseAt > 350) {
      rt.lastNoiseAt = now;
      this.entityManager.alertInRadius(this.state, player.x, player.z, 28, now, undefined, true);
    } else if (sprintingNow && now - rt.lastNoiseAt > 450) {
      rt.lastNoiseAt = now;
      this.entityManager.alertInRadius(this.state, player.x, player.z, 24, now, undefined, true);
    }

    const next = resolveCircleGridCollision(
      this.map,
      player.x + worldDx * speed * dt,
      player.z + worldDz * speed * dt,
      GAME_CONSTANTS.PLAYER_RADIUS,
    );
    player.x = next.x;
    player.z = next.z;
  }

  private handleShoot(client: Client, msg: ShootMessage): void {
    const shooter = this.state.players.get(client.sessionId);
    if (!shooter) return;
    this.fireWeapon(shooter, msg.dirX, msg.dirZ, { client, ads: msg.ads });
  }

  /**
   * Disparo autoritativo (jogadores e bots): cadência, spread, raycast contra
   * paredes e acerto em jogadores/entidades. `client` é quem recebe o
   * hit_feedback e fica de fora do broadcast do efeito (bots não têm client);
   * `ads` reduz o spread (mira com precisão).
   */
  private fireWeapon(
    shooter: PlayerSchema,
    dirX: number,
    dirZ: number,
    { client, ads = false }: { client?: Client; ads?: boolean } = {},
  ): void {
    const rt = this.playerRuntime.get(shooter.id);
    if (!rt || !shooter.alive || shooter.extracted) return;

    const weapon = WEAPONS[(shooter.weaponId as WeaponId) || 'pistol'];
    const now = Date.now();
    if (now - rt.lastShotAt < weapon.fireRateMs * 0.85) return;
    rt.lastShotAt = now;

    // Tiros alertam entidades próximas nas Backrooms
    this.entityManager.alertInRadius(this.state, shooter.x, shooter.z, 26, now);

    const baseDamage = getWeaponDamage(weapon.id, (shooter.weaponRarity as Rarity) || 'common');
    const dirLen = Math.hypot(dirX, dirZ) || 1;
    const baseDx = dirX / dirLen;
    const baseDz = dirZ / dirLen;
    const effSpread = weapon.spread * (ads ? weapon.adsSpreadMul : 1.0);

    for (let p = 0; p < weapon.pellets; p++) {
      const spreadAngle = (Math.random() - 0.5) * effSpread * 2;
      const cos = Math.cos(spreadAngle);
      const sin = Math.sin(spreadAngle);
      const dx = baseDx * cos - baseDz * sin;
      const dz = baseDx * sin + baseDz * cos;

      const wallHit = castRayGrid(this.map, shooter.x, shooter.z, dx, dz, weapon.range, 0.2);
      const maxDist = wallHit.distance;

      // Verificar acerto em outros jogadores
      let hitTarget: PlayerSchema | null = null;
      let bestDist = maxDist;

      this.state.players.forEach((other) => {
        if (other.id === shooter.id || !other.alive || other.extracted) return;
        const proj = (other.x - shooter.x) * dx + (other.z - shooter.z) * dz;
        if (proj <= 0 || proj >= bestDist) return;
        const closestX = shooter.x + dx * proj;
        const closestZ = shooter.z + dz * proj;
        const perp = Math.hypot(other.x - closestX, other.z - closestZ);
        if (perp <= 0.65) {
          bestDist = proj;
          hitTarget = other;
        }
      });

      if (hitTarget) {
        this.applyDamageToPlayer(hitTarget, baseDamage, shooter);
        client?.send('hit_feedback', { targetType: 'player', damage: baseDamage });
        continue;
      }

      // Verificar acerto em entidades PvE
      let hitEntityId: string | null = null;
      this.state.entities.forEach((ent, id) => {
        if (ent.hp <= 0) return;
        const proj = (ent.x - shooter.x) * dx + (ent.z - shooter.z) * dz;
        if (proj <= 0 || proj >= bestDist) return;
        const closestX = shooter.x + dx * proj;
        const closestZ = shooter.z + dz * proj;
        const perp = Math.hypot(ent.x - closestX, ent.z - closestZ);
        if (perp <= 0.75) {
          bestDist = proj;
          hitEntityId = id;
        }
      });

      if (hitEntityId) {
        const ent = this.state.entities.get(hitEntityId);
        if (ent) {
          const hitRes = this.entityManager.onEntityDamaged(
            this.state,
            hitEntityId,
            shooter,
            baseDamage,
            now,
          );
          ent.hp = Math.max(0, ent.hp - hitRes.finalDamage);
          // Empurrão físico proporcional à arma (especialmente forte na Shotgun 12G!)
          if (ent.hp > 0 && weapon.knockback > 0) {
            const pushed = resolveCircleGridCollision(
              this.map,
              ent.x + dx * weapon.knockback,
              ent.z + dz * weapon.knockback,
              0.48,
            );
            ent.x = pushed.x;
            ent.z = pushed.z;
          }
          const fatal = ent.hp <= 0;
          client?.send('hit_feedback', { targetType: 'entity', damage: hitRes.finalDamage });
          if (hitRes.toast) {
            client?.send('toast', hitRes.toast);
          }
          // Notifica todos os clientes do impacto de sangue e possível morte agonizante!
          this.broadcast('entity_hit', {
            entityId: hitEntityId,
            x: ent.x,
            z: ent.z,
            dirX: dx,
            dirZ: dz,
            fatal,
          });
          if (fatal) {
            // Monstros não dropam mais loot — apenas agonizam e desintegram no cliente!
            this.state.entities.delete(hitEntityId);
          }
        }
      }
    }

    this.broadcast(
      'shot_fx',
      {
        shooterId: shooter.id,
        x: shooter.x,
        z: shooter.z,
        dx: baseDx,
        dz: baseDz,
        weaponId: weapon.id,
      },
      client ? { except: client } : undefined,
    );
  }

  private applyDamageToPlayer(target: PlayerSchema, damage: number, attacker?: PlayerSchema): void {
    const rt = this.playerRuntime.get(target.id);
    if (rt) rt.lastDamageAt = Date.now();

    let remaining = damage;
    if (target.shield > 0) {
      const absorbed = Math.min(target.shield, remaining);
      target.shield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      target.hp = Math.max(0, target.hp - remaining);
    }

    if (target.hp <= 0 && target.alive) {
      target.alive = false;
      if (attacker) attacker.kills += 1;
      this.dropAllBackpackItems(target);

      const targetClient = this.clients.find((c) => c.sessionId === target.id);
      if (targetClient) {
        targetClient.send('raid_report', this.buildRaidReport(target, false, 'eliminated'));
      }
    }
  }

  private dropAllBackpackItems(player: PlayerSchema): void {
    for (const bp of player.backpack) {
      const w = new WorldItemSchema();
      w.id = this.dropIdFor(bp.instanceId);
      w.kind = 'loot';
      w.catalogId = bp.catalogId;
      w.x = player.x + (Math.random() - 0.5) * 1.6;
      w.z = player.z + (Math.random() - 0.5) * 1.6;
      w.isSprite = bp.category === 'sprite';
      w.spriteType = bp.spriteType;
      w.ownerDrop = true;
      this.state.worldItems.set(w.id, w);
    }
    player.backpack.clear();
    player.carriedSpriteType = '';
  }

  private handlePickup(client: Client, msg: PickupItemMessage): void {
    this.pickupItem(client.sessionId, msg.worldItemId, (toast) => client.send('toast', toast));
  }

  /** Coleta autoritativa (jogadores e bots): raio de interação, troca de arma e capacidade da mochila. */
  private pickupItem(
    playerId: string,
    worldItemId: string,
    notify?: (toast: { type: string; message: string }) => void,
  ): void {
    const player = this.state.players.get(playerId);
    const rt = this.playerRuntime.get(playerId);
    const wItem = this.state.worldItems.get(worldItemId);
    if (!player || !rt || !wItem || !player.alive || player.extracted) return;

    const dist = Math.hypot(wItem.x - player.x, wItem.z - player.z);
    if (dist > GAME_CONSTANTS.LOOT_INTERACT_RADIUS) return;

    if (wItem.kind === 'weapon') {
      const prevId = player.weaponId;
      const prevRarity = player.weaponRarity;
      player.weaponId = wItem.weaponId;
      player.weaponRarity = wItem.weaponRarity;
      // Troca arma no chão pela anterior
      wItem.weaponId = prevId;
      wItem.weaponRarity = prevRarity;
      return;
    }

    const entry = LOOT_CATALOG[wItem.catalogId];
    if (!entry) return;

    const dto: BackpackItemDTO = {
      instanceId: wItem.id,
      catalogId: entry.catalogId,
      name: entry.name,
      weight: entry.weight,
      value: entry.value,
      category: entry.category,
      rarity: entry.rarity,
      spriteType: entry.spriteType,
    };
    rt.discoveredItems.set(dto.instanceId, dto);

    const currentWeight = this.getBackpackWeight(player);
    if (currentWeight + entry.weight > player.backpackCapacity) {
      notify?.({
        type: 'warning',
        message: 'Mochila cheia! Abra o Scanner [Tab] para otimizar com Knapsack 0/1.',
      });
      return;
    }

    player.backpack.push(this.toBackpackSchema(dto));
    this.syncCarriedSprite(player);
    this.state.worldItems.delete(wItem.id);
  }

  private handleDropItem(client: Client, msg: DropItemMessage): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.alive || player.extracted) return;

    const idx = player.backpack.findIndex((i) => i.instanceId === msg.instanceId);
    if (idx === -1) return;

    const item = player.backpack[idx];
    if (!item) return;
    const w = new WorldItemSchema();
    w.id = this.dropIdFor(item.instanceId);
    w.kind = 'loot';
    w.catalogId = item.catalogId;
    w.x = player.x + (Math.random() - 0.5) * 1.0;
    w.z = player.z + (Math.random() - 0.5) * 1.0;
    w.isSprite = item.category === 'sprite';
    w.spriteType = item.spriteType;
    w.ownerDrop = true;
    this.state.worldItems.set(w.id, w);

    player.backpack.splice(idx, 1);
    this.syncCarriedSprite(player);
  }

  /**
   * Executa Knapsack 0/1 autoritativo no servidor combinando Mochila Atual + Itens Próximos.
   */
  public optimizePlayerKnapsack(
    playerId: string,
    nearbyItemIds: string[],
  ): ReturnType<typeof solveKnapsack01> | null {
    const player = this.state.players.get(playerId);
    const rt = this.playerRuntime.get(playerId);
    if (!player || !rt || !player.alive || player.extracted) return null;

    const candidates: KnapsackItem[] = [];
    const worldSourceMap = new Map<string, WorldItemSchema>();

    for (const bp of player.backpack) {
      const dto: KnapsackItem = {
        id: bp.instanceId,
        catalogId: bp.catalogId,
        name: bp.name,
        weight: bp.weight,
        value: bp.value,
        category: bp.category as KnapsackItem['category'],
        rarity: bp.rarity as Rarity,
        spriteType: (bp.spriteType || undefined) as KnapsackItem['spriteType'],
      };
      candidates.push(dto);
    }

    for (const wId of nearbyItemIds) {
      const wItem = this.state.worldItems.get(wId);
      if (!wItem || wItem.kind !== 'loot') continue;
      const dist = Math.hypot(wItem.x - player.x, wItem.z - player.z);
      if (dist > GAME_CONSTANTS.LOOT_INTERACT_RADIUS + 0.75) continue;
      const entry = LOOT_CATALOG[wItem.catalogId];
      if (!entry) continue;

      const dto: KnapsackItem = {
        id: wItem.id,
        catalogId: entry.catalogId,
        name: entry.name,
        weight: entry.weight,
        value: entry.value,
        category: entry.category,
        rarity: entry.rarity,
        spriteType: entry.spriteType,
      };
      candidates.push(dto);
      worldSourceMap.set(wItem.id, wItem);
      rt.discoveredItems.set(dto.id, {
        instanceId: dto.id,
        catalogId: entry.catalogId,
        name: entry.name,
        weight: entry.weight,
        value: entry.value,
        category: entry.category,
        rarity: entry.rarity,
        spriteType: entry.spriteType,
      });
    }

    const result = solveKnapsack01(candidates, player.backpackCapacity);

    // Remover da mochila o que foi rejeitado (e dropar no chão)
    const selectedIds = new Set(result.selectedItems.map((s) => s.id));
    for (const bp of [...player.backpack]) {
      if (!selectedIds.has(bp.instanceId)) {
        const drop = new WorldItemSchema();
        drop.id = this.dropIdFor(bp.instanceId);
        drop.kind = 'loot';
        drop.catalogId = bp.catalogId;
        drop.x = player.x + (Math.random() - 0.5) * 1.2;
        drop.z = player.z + (Math.random() - 0.5) * 1.2;
        drop.isSprite = bp.category === 'sprite';
        drop.spriteType = bp.spriteType;
        drop.ownerDrop = true;
        this.state.worldItems.set(drop.id, drop);
      }
    }

    // Reconstruir mochila ótima e remover selecionados do chão
    player.backpack.clear();
    for (const chosen of result.selectedItems) {
      if (worldSourceMap.has(chosen.id)) {
        this.state.worldItems.delete(chosen.id);
      }
      player.backpack.push(
        this.toBackpackSchema({
          instanceId: chosen.id,
          catalogId: chosen.catalogId || chosen.id,
          name: chosen.name,
          weight: chosen.weight,
          value: chosen.value,
          category: chosen.category,
          rarity: chosen.rarity,
          spriteType: chosen.spriteType,
        }),
      );
    }

    this.syncCarriedSprite(player);
    return result;
  }

  private handleOptimizeKnapsack(client: Client, msg: OptimizeKnapsackMessage): void {
    const result = this.optimizePlayerKnapsack(client.sessionId, msg.nearbyItemIds || []);
    if (!result) return;
    client.send('knapsack_result', result);
  }

  private handleActivateSprite(client: Client, msg: ActivateSpriteMessage): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.alive || player.extracted) return;

    const idx = msg.instanceId
      ? player.backpack.findIndex((i) => i.instanceId === msg.instanceId && i.category === 'sprite')
      : player.backpack.findIndex((i) => i.category === 'sprite');
    if (idx === -1) return;

    const sprite = player.backpack[idx];
    if (!sprite) return;
    const now = Date.now();

    if (sprite.spriteType === 'water') {
      player.hp = Math.min(GAME_CONSTANTS.MAX_HP, player.hp + 50);
      player.shield = GAME_CONSTANTS.MAX_SHIELD;
      client.send('toast', { type: 'info', message: 'Sprite Poolrooms ativado: +50 HP & Shield cheio!' });
    } else if (sprite.spriteType === 'hazmat') {
      player.hp = Math.min(GAME_CONSTANTS.MAX_HP, player.hp + 45);
      player.shield = Math.min(GAME_CONSTANTS.MAX_SHIELD, player.shield + 45);
      client.send('toast', { type: 'info', message: 'Sprite Hazmat A-Sync: Descontaminação (+45 HP / +45 Shield)!' });
    } else if (sprite.spriteType === 'neru') {
      player.shield = Math.min(GAME_CONSTANTS.MAX_SHIELD, player.shield + 45);
      player.stamina = GAME_CONSTANTS.MAX_STAMINA;
      player.speedBoostUntil = now + 5000;
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#facc15' });
      client.send('toast', {
        type: 'info',
        message: 'Sprite Neru (404): Sinal fantasma do celular (+45 Shield, Stamina & 5s Speed)!',
      });
    } else if (sprite.spriteType === 'pipe') {
      player.stamina = GAME_CONSTANTS.MAX_STAMINA;
      player.speedBoostUntil = now + 5000;
      client.send('toast', { type: 'info', message: 'Sprite Operário: Overdrive de vapor (Stamina + 5s Speed)!' });
    } else if (sprite.spriteType === 'party') {
      player.shield = GAME_CONSTANTS.MAX_SHIELD;
      player.speedBoostUntil = now + 5000;
      client.send('toast', { type: 'info', message: 'Sprite Festeiro =) ativado: Shield cheio + 5s Speed!' });
    } else if (sprite.spriteType === 'air') {
      player.stamina = GAME_CONSTANTS.MAX_STAMINA;
      player.speedBoostUntil = now + 6000;
      client.send('toast', { type: 'info', message: 'Sprite Enfermeiro ! ativado: Adrenalina (Stamina + 6s Turbo Speed)!' });
    } else if (sprite.spriteType === 'scarecrow') {
      player.hp = Math.min(GAME_CONSTANTS.MAX_HP, player.hp + 50);
      player.stamina = GAME_CONSTANTS.MAX_STAMINA;
      client.send('toast', { type: 'info', message: 'Sprite Espantalho ativado: +50 HP & Stamina cheia!' });
    } else if (sprite.spriteType === 'light') {
      const stunned = this.entityManager.stunInRadius(this.state, player.x, player.z, 18, now, 5500);
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#fde047' });
      client.send('toast', {
        type: 'info',
        message: `Sprite CRT-Luz ativado! ${stunned} entidade(s) atordoada(s).`,
      });
    } else {
      // liminal_gold (Sprite Porteiro 188 — Hotel Courtyard Mítico!)
      player.shield = GAME_CONSTANTS.MAX_SHIELD;
      player.stamina = GAME_CONSTANTS.MAX_STAMINA;
      player.speedBoostUntil = now + 5000;
      const stunned = this.entityManager.stunInRadius(this.state, player.x, player.z, 12, now, 4000);
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#facc15' });
      client.send('toast', {
        type: 'info',
        message: `Sprite Porteiro 188 ativado! Chave-Mestra (+Shield, Speed & ${stunned} entidade(s) atordoada(s))!`,
      });
    }

    player.backpack.splice(idx, 1);
    this.syncCarriedSprite(player);
  }

  private handleStartExtraction(client: Client, msg: StartExtractionMessage): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.alive || player.extracted) return;

    const ext = this.state.extractions.find((e) => e.id === msg.extractionId);
    if (!ext || ext.status === 'counting') return;

    const dist = Math.hypot(ext.x - player.x, ext.z - player.z);
    if (dist > GAME_CONSTANTS.EXTRACTION_RADIUS + 1.0) return;

    ext.status = 'counting';
    ext.countdown = GAME_CONSTANTS.EXTRACTION_COUNTDOWN_SEC;
    ext.triggeredBy = player.nickname;

    // Barulho da extração atrai monstros próximos e alerta jogadores
    this.entityManager.alertInRadius(this.state, ext.x, ext.z, 36, Date.now());
    this.broadcast('toast', {
      type: 'alert',
      message: `ALERTA DE EXTRAÇÃO: ${player.nickname} ativou a Fenda (${GAME_CONSTANTS.EXTRACTION_COUNTDOWN_SEC}s)!`,
    });
  }

  private updateLoop(dtMs: number): void {
    if (this.state.phase === 'ended') return;
    const dtSec = dtMs / 1000;
    const now = Date.now();

    const stormCenter = getStormCenter();

    // Tempo de raid e fechamento da Tempestade/Apagão (só fecha no Apagão — nunca dá dano misterioso nas paredes externas!)
    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dtSec);
    if (this.state.timeRemaining <= GAME_CONSTANTS.BLACKOUT_DURATION_SEC) {
      this.state.phase = 'blackout';
    }
    this.state.stormRadius = computeStormRadius(this.state.timeRemaining);

    // Overshield regenerável & dano do Apagão
    this.state.players.forEach((player) => {
      if (!player.alive || player.extracted) return;
      const rt = this.playerRuntime.get(player.id);
      if (rt && now - rt.lastDamageAt >= GAME_CONSTANTS.SHIELD_REGEN_DELAY_MS) {
        if (player.shield < GAME_CONSTANTS.MAX_SHIELD) {
          player.shield = Math.min(
            GAME_CONSTANTS.MAX_SHIELD,
            Math.round((player.shield + GAME_CONSTANTS.SHIELD_REGEN_PER_SEC * dtSec) * 10) / 10,
          );
        }
      }

      const distCenter = Math.hypot(player.x - stormCenter.x, player.z - stormCenter.z);
      if (rt && distCenter > this.state.stormRadius) {
        const storm = accumulateStormDamage(rt.stormDamageAcc, dtSec);
        rt.stormDamageAcc = storm.accumulator;
        if (storm.damage > 0) this.applyDamageToPlayer(player, storm.damage);
      } else if (rt) {
        rt.stormDamageAcc = 0;
      }
    });

    // Sinais Liminais: sintonia, presença e captura
    this.updateSignals(GAME_CONSTANTS.RAID_DURATION_SEC - this.state.timeRemaining, dtSec);

    // Atualizar bots simples
    this.updateBots(dtSec, now);

    // Atualizar entidades PvE com sentidos individuais + feedback tático por espécie
    this.entityManager.update(
      this.state,
      this.map,
      dtSec,
      now,
      (playerId) => {
        const prt = this.playerRuntime.get(playerId);
        const p = this.state.players.get(playerId);
        return {
          flashlightOn: prt?.flashlightOn ?? true,
          vx: prt?.vx ?? 0,
          vz: prt?.vz ?? 0,
          isSprinting: prt?.isSprinting ?? false,
          isSliding: Boolean(p?.isSliding),
        };
      },
      (target, dmg) => {
        this.applyDamageToPlayer(target, dmg);
      },
      (target, type, message) => {
        const targetClient = this.clients.find((c) => c.sessionId === target.id);
        if (targetClient) {
          targetClient.send('toast', { type, message });
        }
      },
    );

    // Atualizar extrações em contagem regressiva
    for (const ext of this.state.extractions) {
      if (ext.status !== 'counting') continue;
      ext.countdown = Math.max(0, ext.countdown - dtSec);
      if (ext.countdown <= 0) {
        ext.status = 'idle';
        ext.countdown = GAME_CONSTANTS.EXTRACTION_COUNTDOWN_SEC;
        this.state.players.forEach((p) => {
          if (!p.alive || p.extracted || p.isBot) return;
          if (Math.hypot(p.x - ext.x, p.z - ext.z) <= GAME_CONSTANTS.EXTRACTION_RADIUS + 0.8) {
            p.extracted = true;
            const client = this.clients.find((c) => c.sessionId === p.id);
            if (client) {
              client.send('raid_report', this.buildRaidReport(p, true, 'extracted'));
            }
          }
        });
      }
    }

    if (this.state.timeRemaining <= 0) {
      this.state.phase = 'ended';
      this.state.players.forEach((p) => {
        if (p.alive && !p.extracted && !p.isBot) {
          p.alive = false;
          const client = this.clients.find((c) => c.sessionId === p.id);
          if (client) {
            client.send('raid_report', this.buildRaidReport(p, false, 'blackout'));
          }
        }
      });
    }
  }

  /**
   * Regras dos Sinais Liminais, pensadas para que a compatibilidade no jogo seja
   * exatamente a do Weighted Interval Scheduling (f_i <= s_j):
   *
   * 1. Só dá para sintonizar um sinal ANTES de a janela abrir, estando no raio
   *    durante os SIGNAL_TUNE_LEAD_SEC segundos que a antecedem.
   * 2. A sintonia prende o jogador ao sinal até o fim da janela (o intervalo é
   *    o compromisso), e não dá para sintonizar outro nesse meio-tempo.
   * 3. Captura quem passar pelo menos SIGNAL_CAPTURE_RATIO da janela no raio.
   *
   * Então dois sinais podem ser capturados pelo mesmo jogador se e somente se
   * um termina antes (ou no instante em que) o outro começa.
   */
  public updateSignals(elapsedSec: number, dtSec: number): void {
    const R = GAME_CONSTANTS.SIGNAL_RADIUS;
    const lead = GAME_CONSTANTS.SIGNAL_TUNE_LEAD_SEC;
    const signals = Array.from(this.state.signals).filter((s): s is SignalEventSchema => Boolean(s));
    const humans: PlayerSchema[] = [];
    this.state.players.forEach((p) => {
      if (p.alive && !p.extracted && !p.isBot) humans.push(p);
    });
    const isInside = (p: PlayerSchema, sig: SignalEventSchema) =>
      Math.hypot(p.x - sig.x, p.z - sig.z) <= R;

    // A ordem das fases importa: encerrar antes de sintonizar garante que
    // intervalos que só encostam (f_i = s_j) sejam compatíveis, como no modelo.

    // Fase 1: encerra janelas que terminaram e libera quem estava preso a elas
    for (const sig of signals) {
      if (sig.status === 'active' && elapsedSec >= sig.end) this.finishSignal(sig);
    }

    // Fase 2: sintonia antecipada (só antes de a janela abrir)
    for (const sig of signals) {
      if (sig.status !== 'scheduled' || elapsedSec < sig.start - lead) continue;
      for (const player of humans) {
        if (player.tunedSignalId !== '' || !isInside(player, sig)) continue;
        const rt = this.playerRuntime.get(player.id);
        if (!rt) continue;
        player.tunedSignalId = sig.id;
        player.signalProgress = 0;
        rt.signalPresence.set(sig.id, 0);
        this.clients
          .find((c) => c.sessionId === player.id)
          ?.send('toast', {
            type: 'info',
            message: `Sintonizado em "${sig.name}". Fique no raio durante a janela para capturar.`,
          });
      }
    }

    // Fase 3: abre as janelas que começaram
    for (const sig of signals) {
      if (sig.status === 'scheduled' && elapsedSec >= sig.start) {
        sig.status = 'active';
        this.broadcast('toast', {
          type: 'info',
          message: `Sinal Liminal "${sig.name}" no ar até ${formatClock(sig.end)}.`,
        });
      }
    }

    // Fase 4: presença de quem está sintonizado e dentro do raio
    for (const sig of signals) {
      if (sig.status !== 'active') continue;
      const duration = Math.max(0.001, sig.end - sig.start);
      for (const player of humans) {
        if (player.tunedSignalId !== sig.id || !isInside(player, sig)) continue;
        const rt = this.playerRuntime.get(player.id);
        if (!rt) continue;
        const presence = (rt.signalPresence.get(sig.id) ?? 0) + dtSec;
        rt.signalPresence.set(sig.id, presence);
        player.signalProgress = Math.min(1, presence / duration);
      }
    }
  }

  private finishSignal(sig: SignalEventSchema): void {
    sig.status = 'done';
    const duration = Math.max(0.001, sig.end - sig.start);
    const capturers: PlayerSchema[] = [];
    this.state.players.forEach((player) => {
      if (player.tunedSignalId !== sig.id) return;
      const rt = this.playerRuntime.get(player.id);
      const presence = rt?.signalPresence.get(sig.id) ?? 0;
      if (rt && player.alive && presence >= GAME_CONSTANTS.SIGNAL_CAPTURE_RATIO * duration) {
        rt.capturedSignals.add(sig.id);
        capturers.push(player);
      }
      player.tunedSignalId = '';
      player.signalProgress = 0;
    });

    if (capturers.length === 0) return;
    sig.capturedBy = capturers.map((p) => p.nickname).join(', ');
    this.spawnSignalRewards(sig);
    for (const p of capturers) {
      this.clients
        .find((c) => c.sessionId === p.id)
        ?.send('toast', {
          type: 'info',
          message: `Sinal "${sig.name}" capturado! ${sig.rewardCatalogIds.length} item(ns) liberado(s) no farol.`,
        });
    }
  }

  private spawnSignalRewards(sig: SignalEventSchema): void {
    sig.rewardCatalogIds.forEach((catalogId, i) => {
      const entry = LOOT_CATALOG[catalogId];
      if (!entry) return;
      const angle = (i / Math.max(1, sig.rewardCatalogIds.length)) * Math.PI * 2;
      const w = new WorldItemSchema();
      w.id = `wsig_${++this.itemSeq}`;
      w.kind = 'loot';
      w.catalogId = catalogId;
      w.x = sig.x + Math.cos(angle) * 0.9;
      w.z = sig.z + Math.sin(angle) * 0.9;
      w.isSprite = entry.category === 'sprite';
      w.spriteType = entry.spriteType ?? '';
      this.state.worldItems.set(w.id, w);
    });
  }

  private toSignalSchema(ev: SignalEventDTO): SignalEventSchema {
    const s = new SignalEventSchema();
    s.id = ev.id;
    s.name = ev.name;
    s.x = ev.x;
    s.z = ev.z;
    s.zone = ev.zone;
    s.start = ev.start;
    s.end = ev.end;
    s.value = ev.value;
    s.status = 'scheduled';
    for (const id of ev.rewardCatalogIds) s.rewardCatalogIds.push(id);
    return s;
  }

  private signalDTOs(): SignalEventDTO[] {
    return this.state.signals.map((s) => ({
      id: s.id,
      name: s.name,
      start: s.start,
      end: s.end,
      value: s.value,
      x: s.x,
      z: s.z,
      zone: s.zone as SignalEventDTO['zone'],
      rewardCatalogIds: Array.from(s.rewardCatalogIds).filter((id): id is string => Boolean(id)),
    }));
  }

  private updateBots(dtSec: number, now: number): void {
    const center = (GAME_CONSTANTS.GRID_SIZE * GAME_CONSTANTS.CELL_SIZE) / 2;
    this.state.players.forEach((bot) => {
      if (!bot.isBot) return;
      if (!bot.alive || bot.extracted) {
        this.botBrain.forget(bot.id);
        return;
      }
      this.botBrain.update(
        bot,
        {
          state: this.state,
          map: this.map,
          now,
          stormRadius: this.state.stormRadius,
          stormCenter: { x: center, z: center },
          fire: (b, dx, dz) => this.fireWeapon(b, dx, dz),
          pickup: (b, itemId) => this.pickupItem(b.id, itemId),
        },
        dtSec,
      );
    });
  }

  /**
   * Item que sai da mochila volta ao chão com o mesmo id que tinha.
   * Assim, se ele for pego de novo, não entra duas vezes em discoveredItems,
   * o que inflava o "ótimo teórico" do relatório com cópias do mesmo item.
   * Só gera um id novo se, por algum motivo, o antigo ainda estiver no mundo.
   */
  private dropIdFor(instanceId: string): string {
    if (instanceId && !this.state.worldItems.has(instanceId)) return instanceId;
    return `wdrop_${++this.itemSeq}`;
  }

  private getBackpackWeight(player: PlayerSchema): number {
    let w = 0;
    for (const item of player.backpack) w += item.weight;
    return w;
  }

  private syncCarriedSprite(player: PlayerSchema): void {
    const firstSprite = player.backpack.find((i) => i.category === 'sprite');
    player.carriedSpriteType = firstSprite ? firstSprite.spriteType : '';
  }

  private toBackpackSchema(dto: BackpackItemDTO): BackpackItemSchema {
    const s = new BackpackItemSchema();
    s.instanceId = dto.instanceId;
    s.catalogId = dto.catalogId;
    s.name = dto.name;
    s.weight = dto.weight;
    s.value = dto.value;
    s.category = dto.category;
    s.rarity = dto.rarity;
    s.spriteType = dto.spriteType ?? '';
    return s;
  }

  private buildRaidReport(
    player: PlayerSchema,
    extracted: boolean,
    reason: RaidReport['reason'],
  ): RaidReport {
    const rt = this.playerRuntime.get(player.id);
    const extractedItems: BackpackItemDTO[] = player.backpack.map((bp) => ({
      instanceId: bp.instanceId,
      catalogId: bp.catalogId,
      name: bp.name,
      weight: bp.weight,
      value: bp.value,
      category: bp.category as BackpackItemDTO['category'],
      rarity: bp.rarity as Rarity,
      spriteType: (bp.spriteType || undefined) as BackpackItemDTO['spriteType'],
    }));

    const discoveredList = rt ? Array.from(rt.discoveredItems.values()) : extractedItems;
    const pool = discoveredList.length > 0 ? discoveredList : extractedItems;

    const extractedValue = extracted
      ? extractedItems.reduce((acc, i) => acc + i.value, 0)
      : 0;

    const summary = computeRaidEfficiency(
      extractedValue,
      pool.map((i) => ({ ...i, id: i.instanceId })),
      player.backpackCapacity,
    );

    const events = this.signalDTOs();
    const signalPlan = solveWeightedIntervalScheduling(events);
    const capturedIds = rt ? events.filter((e) => rt.capturedSignals.has(e.id)).map((e) => e.id) : [];
    const capturedValue = events
      .filter((e) => capturedIds.includes(e.id))
      .reduce((acc, e) => acc + e.value, 0);

    return {
      signals: {
        events,
        capturedIds,
        capturedValue,
        optimalValue: signalPlan.maxValue,
        efficiencyPct:
          signalPlan.maxValue <= 0
            ? 100
            : Math.min(100, Math.round((capturedValue / signalPlan.maxValue) * 100)),
      },
      extracted,
      reason,
      extractedValue,
      optimalValue: summary.optimalValue,
      efficiencyPct: extracted ? summary.efficiencyPct : 0,
      extractedItems,
      discoveredItems: pool,
      capacity: player.backpackCapacity,
      kills: player.kills,
      durationSec: Math.round((Date.now() - (rt?.startedAt ?? this.raidStartTime)) / 1000),
    };
  }
}

function formatClock(raidSec: number): string {
  const remaining = Math.max(0, GAME_CONSTANTS.RAID_DURATION_SEC - raidSec);
  const m = Math.floor(remaining / 60);
  const sec = String(Math.floor(remaining % 60)).padStart(2, '0');
  return `${m}:${sec}`;
}
