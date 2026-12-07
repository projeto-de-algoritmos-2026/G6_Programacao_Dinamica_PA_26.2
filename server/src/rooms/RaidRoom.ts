import { Room, type Client } from '@colyseus/core';

import {
  castRayGrid,
  computeRaidEfficiency,
  computeWallsHash,
  GAME_CONSTANTS,
  generateBackroomsMap,
  generateSignalEvents,
  getWeaponDamage,
  gridToWorld,
  isWallAtWorld,
  LOOT_CATALOG,
  mulberry32,
  resolveCircleGridCollision,
  solveKnapsack01,
  solveWeightedIntervalScheduling,
  WEAPONS,
  worldToGrid,
  type ActivateSpriteMessage,
  type BackroomsMap,
  type BackroomsZone,
  type BackpackItemDTO,
  type DropItemMessage,
  type EntityKind,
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
  starterSpriteId?: string;
}

interface WorldSpriteRuntime {
  homeX: number;
  homeZ: number;
}

interface PlayerRuntime {
  lastDamageAt: number;
  lastShotAt: number;
  lastNoiseAt: number;
  lastInputAt: number;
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
  signalPresence: Map<string, number>;
  capturedSignals: Set<string>;
  regenUntil?: number;
  shieldRegenBoostUntil?: number;
  ignoreOverloadUntil?: number;
  stealthUntil?: number;
  pveDamageBoostUntil?: number;
  pvpDamageBoostUntil?: number;
  weaponJammedUntil?: number;
  slowedUntil?: number;
}

export class RaidRoom extends Room<RaidState> {
  private map!: BackroomsMap;
  private entityManager = new EntityManager();
  private playerRuntime = new Map<string, PlayerRuntime>();
  private botBrain = new BotBrain();
  private worldSpriteRuntime = new Map<string, WorldSpriteRuntime>();
  private pendingEntityRespawns: Array<{ kind: EntityKind; zone: BackroomsZone; respawnAt: number }> = [];
  private pendingLootRespawns: Array<{
    kind: 'loot' | 'ammo';
    catalogId: string;
    zone: BackroomsZone;
    respawnAt: number;
  }> = [];
  private zoneWalkableCache: Map<BackroomsZone, Array<{ gx: number; gz: number }>> | null = null;
  private entityRespawnSeq = 0;
  private nextRespawnCheckAt = 0;
  private itemSeq = 0;
  private raidStartTime = Date.now();

  onCreate(options: JoinOptions = {}): void {
    const seed = options.seed ?? Math.floor(Math.random() * 900000) + 100000;
    this.maxClients = 8;

    const state = new RaidState();
    state.seed = seed;
    state.phase = 'active';
    state.timeRemaining = GAME_CONSTANTS.RAID_DURATION_SEC;

    this.map = generateBackroomsMap(seed);
    state.mapHash = computeWallsHash(this.map.walls);
    this.setState(state);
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

    // Popular caixas de munição escassas pelo mapa (economia de terror!)
    this.spawnAmmoBoxes(seed);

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

    this.onMessage('reload_complete', (client) => {
      this.handleReloadComplete(client);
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

    const spawn = this.pickSafePlayerSpawn();
    player.x = spawn.x;
    player.y = 0;
    player.z = spawn.z;
    player.ammo = WEAPONS.pistol.magSize;
    player.reserveAmmo = WEAPONS.pistol.startingReserve;

    const discoveredItems = new Map<string, BackpackItemDTO>();
    const starterEntry =
      typeof options.starterSpriteId === 'string'
        ? LOOT_CATALOG[options.starterSpriteId]
        : undefined;
    if (starterEntry && starterEntry.category === 'sprite' && starterEntry.spriteType) {
      const cd = starterEntry.cooldownSec ?? 24;
      const starterDto: BackpackItemDTO = {
        instanceId: `starter_${++this.itemSeq}`,
        catalogId: starterEntry.catalogId,
        name: starterEntry.name,
        weight: starterEntry.weight,
        value: starterEntry.value,
        category: starterEntry.category,
        rarity: starterEntry.rarity,
        spriteType: starterEntry.spriteType,
        cooldownRemaining: 0,
        cooldownTotal: cd,
      };
      player.backpack.push(this.toBackpackSchema(starterDto));
      discoveredItems.set(starterDto.instanceId, starterDto);
      this.syncCarriedSprite(player);
    }

    this.state.players.set(client.sessionId, player);
    this.playerRuntime.set(client.sessionId, {
      lastDamageAt: 0,
      lastShotAt: 0,
      lastNoiseAt: 0,
      lastInputAt: 0,
      slideUntil: 0,
      slideCooldownUntil: 0,
      slideDirX: 0,
      slideDirZ: 0,
      vx: 0,
      vz: 0,
      isSprinting: false,
      sprintExhausted: false,
      flashlightOn: true,
      discoveredItems,
      startedAt: Date.now(),
      signalPresence: new Map(),
      capturedSignals: new Set(),
    });
  }

  private pickSafePlayerSpawn(): { x: number; z: number } {
    const occupied: Array<{ x: number; z: number }> = [];
    this.state.players.forEach((p) => {
      if (p.alive && !p.extracted) {
        occupied.push({ x: p.x, z: p.z });
      }
    });

    const validSpawns = this.map.playerSpawns.filter((s) => !isWallAtWorld(this.map, s.x, s.z));
    let chosen: { x: number; z: number } | null = null;
    if (validSpawns.length > 0) {
      if (occupied.length === 0) {
        chosen = validSpawns[0];
      } else {
        let bestDist = -1;
        for (const candidate of validSpawns) {
          let minDist = Infinity;
          for (const occ of occupied) {
            const d = Math.hypot(candidate.x - occ.x, candidate.z - occ.z);
            if (d < minDist) minDist = d;
          }
          if (minDist > bestDist) {
            bestDist = minDist;
            chosen = candidate;
          }
        }
      }
    }

    if (!chosen) {
      const cs = this.map.cellSize;
      const size = this.map.size;
      let bestDist = -1;
      for (let gz = 2; gz < size - 2; gz += 2) {
        for (let gx = 2; gx < size - 2; gx += 2) {
          if (this.map.walls[gz * size + gx] !== 0) continue;
          const pt = gridToWorld(gx, gz, cs);
          let minDist = occupied.length === 0 ? 1000 : Infinity;
          for (const occ of occupied) {
            const d = Math.hypot(pt.x - occ.x, pt.z - occ.z);
            if (d < minDist) minDist = d;
          }
          if (minDist > bestDist) {
            bestDist = minDist;
            chosen = pt;
          }
        }
      }
    }

    const fallback = chosen ?? {
      x: (this.map.size * this.map.cellSize) / 2,
      z: (this.map.size * this.map.cellSize) / 2,
    };
    return resolveCircleGridCollision(this.map, fallback.x, fallback.z, GAME_CONSTANTS.PLAYER_RADIUS);
  }

  onLeave(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (player && player.alive && !player.extracted) {
      this.dropAllBackpackItems(player);
    }
    this.state.players.delete(client.sessionId);
    this.playerRuntime.delete(client.sessionId);
  }

  private spawnBot(id: string, nickname: string, _spawnOffset: number, suitColor = '#ef4444'): void {
    const bot = new PlayerSchema();
    bot.id = id;
    bot.nickname = nickname;
    bot.suitColor = suitColor;
    bot.isBot = true;
    const spawn = this.pickSafePlayerSpawn();
    bot.x = spawn.x;
    bot.z = spawn.z;
    bot.weaponId = 'smg';
    bot.weaponRarity = 'epic';

    // Coloca 1 Sprite na mochila do bot para recompensar quem abatê-lo!
    const bonusSprite = new BackpackItemSchema();
    bonusSprite.instanceId = `bot_item_${++this.itemSeq}`;
    bonusSprite.catalogId = 'sprite_metro';
    bonusSprite.name = LOOT_CATALOG.sprite_metro.name;
    bonusSprite.weight = LOOT_CATALOG.sprite_metro.weight;
    bonusSprite.value = LOOT_CATALOG.sprite_metro.value;
    bonusSprite.category = 'sprite';
    bonusSprite.rarity = LOOT_CATALOG.sprite_metro.rarity;
    bonusSprite.spriteType = 'metro';
    bot.backpack.push(bonusSprite);
    bot.carriedSpriteType = 'metro';

    this.state.players.set(id, bot);
    this.playerRuntime.set(id, {
      lastDamageAt: 0,
      lastShotAt: 0,
      lastNoiseAt: 0,
      lastInputAt: 0,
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
  }

  private handleInput(playerId: string, msg: PlayerInputMessage): void {
    const player = this.state.players.get(playerId);
    const rt = this.playerRuntime.get(playerId);
    if (!player || !rt || !player.alive || player.extracted) return;

    player.yaw = msg.yaw;
    if (typeof msg.seq === 'number' && msg.seq > player.lastInputSeq) {
      player.lastInputSeq = msg.seq;
    }
    if (typeof msg.flashlightOn === 'boolean') {
      rt.flashlightOn = msg.flashlightOn;
    }
    const now = Date.now();
    const rawDt = rt.lastInputAt > 0 ? (now - rt.lastInputAt) / 1000 : 1 / GAME_CONSTANTS.TICK_RATE_HZ;
    rt.lastInputAt = now;
    const dt = Math.min(0.18, Math.max(0.01, rawDt));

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

    const currentWeight = this.getBackpackWeight(player);
    const ignoreOverload = now < (rt.ignoreOverloadUntil ?? 0);
    const overWeight = ignoreOverload ? 0 : Math.max(0, currentWeight - player.backpackCapacity);
    const overloadRatio =
      overWeight > 0 ? Math.min(1, overWeight / GAME_CONSTANTS.BACKPACK_MAX_OVERLOAD_EXTRA) : 0;
    const isReloading = Boolean(msg.reloading);
    const isStealthed = now < (rt.stealthUntil ?? 0);
    const isSlowed = now < (rt.slowedUntil ?? 0);

    // Slide Zero Build (C / Ctrl enquanto se move no chão — custa mais fôlego com sobrepeso!)
    const slideStaminaCost = overWeight > 0 ? 28 : 18;
    if (
      msg.slide &&
      !isReloading &&
      player.isGrounded &&
      now > rt.slideUntil &&
      now > rt.slideCooldownUntil &&
      player.stamina >= slideStaminaCost &&
      mag > 0.1
    ) {
      player.stamina -= slideStaminaCost;
      rt.slideUntil = now + GAME_CONSTANTS.SLIDE_DURATION_MS;
      rt.slideCooldownUntil = now + GAME_CONSTANTS.SLIDE_COOLDOWN_MS;
      rt.slideDirX = worldDx;
      rt.slideDirZ = worldDz;
    }

    // Pulo Zero Build (Space — pode cancelar o slide com impulso!)
    if (msg.jump && player.isGrounded) {
      player.vy = GAME_CONSTANTS.JUMP_VELOCITY * (1 - overloadRatio * 0.16);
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
    const canSprint =
      !sliding &&
      !isReloading &&
      msg.sprint &&
      !rt.sprintExhausted &&
      player.stamina > 1.0 &&
      mag > 0.1;

    let speed: number = GAME_CONSTANTS.WALK_SPEED * (1 - overloadRatio * 0.26);
    if (sliding) {
      const remainingRatio = Math.max(
        0.35,
        (rt.slideUntil - now) / GAME_CONSTANTS.SLIDE_DURATION_MS,
      );
      speed = GAME_CONSTANTS.SLIDE_SPEED * remainingRatio * (1 - overloadRatio * 0.22);
      worldDx = rt.slideDirX;
      worldDz = rt.slideDirZ;
    } else if (canSprint) {
      speed = GAME_CONSTANTS.SPRINT_SPEED * (1 - overloadRatio * 0.28);
      const drainPerSec = overWeight > 0 ? 20 + 28 * overloadRatio : 20;
      player.stamina = Math.max(0, player.stamina - drainPerSec * dt);
      if (player.stamina <= 1.0) rt.sprintExhausted = true;
    } else {
      const regenPerSec = overWeight > 0 ? 18 - 7 * overloadRatio : 18;
      player.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, player.stamina + regenPerSec * dt);
    }

    if (isReloading) {
      speed *= 0.82;
    }

    if (isSlowed) {
      speed *= 0.56;
    }

    if (now < player.speedBoostUntil) {
      speed *= 1.42;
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

    // Ruído de movimento: correr, dar slide ou pular alerta predadores acústicos;
    // com SOBREPESO (> capacidade da mochila), até passos normais ressoam e atraem monstros de longe!
    // Com Passo Fantasma (stealth), ZERO ruído emitido!
    if (isStealthed) {
      // Silêncio absoluto
    } else if ((sliding || msg.jump) && now - rt.lastNoiseAt > 350) {
      rt.lastNoiseAt = now;
      this.entityManager.alertInRadius(
        this.state,
        player.x,
        player.z,
        overWeight > 0 ? 36 + overloadRatio * 10 : 28,
        now,
        undefined,
        overWeight === 0,
      );
    } else if (sprintingNow && now - rt.lastNoiseAt > 450) {
      rt.lastNoiseAt = now;
      this.entityManager.alertInRadius(
        this.state,
        player.x,
        player.z,
        overWeight > 0 ? 34 + overloadRatio * 12 : 24,
        now,
        undefined,
        overWeight === 0,
      );
    } else if (overWeight > 0 && mag > 0.15 && now - rt.lastNoiseAt > 780) {
      rt.lastNoiseAt = now;
      this.entityManager.alertInRadius(
        this.state,
        player.x,
        player.z,
        16 + overloadRatio * 14,
        now,
        undefined,
        false,
      );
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
    if (!shooter.isBot && now < (rt.weaponJammedUntil ?? 0)) {
      client?.send('toast', { type: 'warning', message: 'ARMA TRAVADA por EMP! Aguarde...' });
      return;
    }
    if (!shooter.isBot) {
      if (shooter.ammo <= 0) return;
      shooter.ammo = Math.max(0, shooter.ammo - 1);
    }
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
        const pvpMul = now < (rt.pvpDamageBoostUntil ?? 0) ? 1.35 : 1.0;
        const pvpDmg = Math.round(baseDamage * pvpMul);
        this.applyDamageToPlayer(hitTarget, pvpDmg, shooter);
        client?.send('hit_feedback', { targetType: 'player', damage: pvpDmg });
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
          const pveBoosted = now < (rt.pveDamageBoostUntil ?? 0);
          const boostedDmg = pveBoosted ? Math.round(baseDamage * 1.65) : baseDamage;
          const hitRes = this.entityManager.onEntityDamaged(
            this.state,
            hitEntityId,
            shooter,
            boostedDmg,
            now,
          );
          ent.hp = Math.max(0, ent.hp - hitRes.finalDamage);
          // Empurrão físico proporcional à arma (dobrado com Munição Sagrada!)
          const effKnock = weapon.knockback * (pveBoosted ? 2.0 : 1.0);
          if (ent.hp > 0 && effKnock > 0) {
            const pushed = resolveCircleGridCollision(
              this.map,
              ent.x + dx * effKnock,
              ent.z + dz * effKnock,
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
            // Monstros não dropam loot — agonizam no cliente e agendam respawn fora de visão!
            const deadKind = ent.kind as EntityKind;
            const deadZone = this.getZoneAtWorld(ent.x, ent.z);
            this.state.entities.delete(hitEntityId);
            this.scheduleEntityRespawn(deadKind, deadZone, now);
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

  private spawnDroppedLoot(bp: BackpackItemSchema, x: number, z: number): void {
    const w = new WorldItemSchema();
    w.id = this.dropIdFor(bp.instanceId);
    w.kind = 'loot';
    w.catalogId = bp.catalogId;
    w.x = x;
    w.z = z;
    w.isSprite = bp.category === 'sprite';
    w.spriteType = bp.spriteType;
    w.cooldownRemaining = bp.cooldownRemaining;
    w.cooldownTotal = bp.cooldownTotal;
    w.aiState = w.isSprite && bp.cooldownRemaining > 0 ? 'sleep' : 'idle';
    w.ownerDrop = true;
    this.state.worldItems.set(w.id, w);
    this.worldSpriteRuntime?.set(w.id, { homeX: w.x, homeZ: w.z });
  }

  private dropAllBackpackItems(player: PlayerSchema): void {
    for (const bp of player.backpack) {
      this.spawnDroppedLoot(
        bp,
        player.x + (Math.random() - 0.5) * 1.6,
        player.z + (Math.random() - 0.5) * 1.6,
      );
    }
    player.backpack.clear();
    player.carriedSpriteType = '';
    player.carriedSpriteSleeping = false;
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

    if (wItem.kind === 'ammo') {
      const weapon = WEAPONS[(player.weaponId as WeaponId) || 'pistol'];
      const maxReserve = Math.round(weapon.magSize * 3.5);
      const before = player.reserveAmmo;
      const grant = Math.round(weapon.pickupAmmo * 1.15);
      player.reserveAmmo = Math.min(maxReserve, player.reserveAmmo + grant);
      const gained = player.reserveAmmo - before;
      this.state.worldItems.delete(wItem.id);
      this.scheduleLootRespawn('ammo', 'ammo_box', this.getZoneAtWorld(wItem.x, wItem.z), Date.now());
      notify?.({
        type: 'info',
        message:
          gained > 0
            ? `Munição +${gained} (${weapon.name})`
            : `Munição cheia (${weapon.name})`,
      });
      return;
    }

    if (wItem.kind === 'weapon') {
      const prevId = player.weaponId;
      const prevRarity = player.weaponRarity;
      const newW = WEAPONS[(wItem.weaponId as WeaponId) || 'pistol'];
      player.weaponId = wItem.weaponId;
      player.weaponRarity = wItem.weaponRarity;
      player.ammo = newW.magSize;
      player.reserveAmmo = Math.min(
        Math.round(newW.magSize * 3),
        Math.max(newW.pickupAmmo, Math.round(player.reserveAmmo * 0.5) + Math.round(newW.pickupAmmo * 0.65)),
      );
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
      cooldownRemaining: wItem.cooldownRemaining,
      cooldownTotal: wItem.cooldownTotal || entry.cooldownSec || 0,
    };
    rt.discoveredItems.set(dto.instanceId, dto);

    const currentWeight = this.getBackpackWeight(player);
    // Bots respeitam a capacidade normal; humanos podem carregar sobrepeso com penalidades!
    const maxOverloadWeight = player.isBot
      ? player.backpackCapacity
      : player.backpackCapacity + GAME_CONSTANTS.BACKPACK_MAX_OVERLOAD_EXTRA;

    // Regra de 1 Sprite equipado por vez: se já tiver um Sprite na mochila, troca diretamente!
    if (entry.category === 'sprite') {
      const existingSpriteIndices: number[] = [];
      let freedWeight = 0;
      for (let i = 0; i < player.backpack.length; i++) {
        const bp = player.backpack[i];
        if (bp && bp.category === 'sprite') {
          existingSpriteIndices.push(i);
          freedWeight += bp.weight;
        }
      }

      if (existingSpriteIndices.length > 0) {
        if (currentWeight - freedWeight + entry.weight > maxOverloadWeight) {
          notify?.({
            type: 'warning',
            message: 'Mochila no limite extremo para trocar de Sprite! Use o Scanner [Tab].',
          });
          return;
        }

        const droppedNames: string[] = [];
        for (let k = existingSpriteIndices.length - 1; k >= 0; k--) {
          const idx = existingSpriteIndices[k];
          const oldSprite = player.backpack[idx];
          if (oldSprite) {
            droppedNames.push(oldSprite.name);
            this.spawnDroppedLoot(oldSprite, wItem.x, wItem.z);
          }
          player.backpack.splice(idx, 1);
        }

        player.backpack.push(this.toBackpackSchema(dto));
        this.syncCarriedSprite(player);
        this.state.worldItems.delete(wItem.id);
        this.worldSpriteRuntime?.delete(wItem.id);
        notify?.({
          type: 'info',
          message: `Sprite trocado: ${droppedNames[0]} ⇄ ${entry.name}`,
        });
        return;
      }
    }

    const nextWeight = currentWeight + entry.weight;
    if (nextWeight > maxOverloadWeight) {
      notify?.({
        type: 'warning',
        message: `Limite extremo de carga (${maxOverloadWeight}kg)! Otimize no Scanner [Tab].`,
      });
      return;
    }

    player.backpack.push(this.toBackpackSchema(dto));
    this.syncCarriedSprite(player);
    this.state.worldItems.delete(wItem.id);
    this.worldSpriteRuntime?.delete(wItem.id);

    // Relíquias e consumíveis normais (não drops de jogador, não sprites/rádios únicos) dão respawn fora de visão!
    if (!wItem.ownerDrop && entry.category !== 'sprite' && !entry.isRadio) {
      this.scheduleLootRespawn('loot', entry.catalogId, this.getZoneAtWorld(wItem.x, wItem.z), Date.now());
    }

    if (!player.isBot && nextWeight > player.backpackCapacity) {
      notify?.({
        type: 'alert',
        message: `SOBREPESO (${nextWeight}/${player.backpackCapacity}kg)! Passos pesados atraem monstros — use [Tab] Knapsack!`,
      });
    }
  }

  private handleDropItem(client: Client, msg: DropItemMessage): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.alive || player.extracted) return;

    const idx = player.backpack.findIndex((i) => i.instanceId === msg.instanceId);
    if (idx === -1) return;

    const item = player.backpack[idx];
    if (!item) return;
    this.spawnDroppedLoot(
      item,
      player.x + (Math.random() - 0.5) * 1.0,
      player.z + (Math.random() - 0.5) * 1.0,
    );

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
    const cooldownSnapshot = new Map<string, { remaining: number; total: number }>();

    for (const bp of player.backpack) {
      cooldownSnapshot.set(bp.instanceId, {
        remaining: bp.cooldownRemaining,
        total: bp.cooldownTotal,
      });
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

      cooldownSnapshot.set(wItem.id, {
        remaining: wItem.cooldownRemaining,
        total: wItem.cooldownTotal || entry.cooldownSec || 0,
      });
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
        this.spawnDroppedLoot(
          bp,
          player.x + (Math.random() - 0.5) * 1.2,
          player.z + (Math.random() - 0.5) * 1.2,
        );
      }
    }

    // Reconstruir mochila ótima e remover selecionados do chão
    player.backpack.clear();
    for (const chosen of result.selectedItems) {
      if (worldSourceMap.has(chosen.id)) {
        this.state.worldItems.delete(chosen.id);
        this.worldSpriteRuntime?.delete(chosen.id);
      }
      const cd = cooldownSnapshot.get(chosen.id);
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
          cooldownRemaining: cd?.remaining ?? 0,
          cooldownTotal: cd?.total ?? 0,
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
      : player.backpack.findIndex((i) => i.category === 'sprite' && i.cooldownRemaining <= 0);

    if (idx === -1) {
      const sleeping = player.backpack.find((i) => i.category === 'sprite' && i.cooldownRemaining > 0);
      if (sleeping) {
        client.send('toast', {
          type: 'warning',
          message: `${sleeping.name} está dormindo! Aguarde ${Math.ceil(sleeping.cooldownRemaining)}s.`,
        });
      }
      return;
    }

    const sprite = player.backpack[idx];
    if (!sprite) return;
    if (sprite.cooldownRemaining > 0) {
      client.send('toast', {
        type: 'warning',
        message: `${sprite.name} está dormindo (${Math.ceil(sprite.cooldownRemaining)}s)!`,
      });
      return;
    }

    const now = Date.now();
    const cd = LOOT_CATALOG[sprite.catalogId]?.cooldownSec ?? 24;
    const rt = this.playerRuntime.get(player.id);

    const findRivalsInRadius = (maxRadius: number): PlayerSchema[] => {
      const list: PlayerSchema[] = [];
      this.state.players.forEach((other) => {
        if (other.id === player.id || !other.alive || other.extracted) return;
        if (Math.hypot(other.x - player.x, other.z - player.z) <= maxRadius) {
          list.push(other);
        }
      });
      return list;
    };

    const findClosestRival = (): { rival: PlayerSchema; dist: number } | null => {
      let best: PlayerSchema | null = null;
      let bestDist = Infinity;
      this.state.players.forEach((other) => {
        if (other.id === player.id || !other.alive || other.extracted) return;
        const d = Math.hypot(other.x - player.x, other.z - player.z);
        if (d < bestDist) {
          bestDist = d;
          best = other;
        }
      });
      return best ? { rival: best, dist: bestDist } : null;
    };

    const cardinalDir = (dx: number, dz: number): string => {
      const ang = (Math.atan2(dx, -dz) * 180) / Math.PI;
      const dirs = ['Norte', 'Nordeste', 'Leste', 'Sudeste', 'Sul', 'Sudoeste', 'Oeste', 'Noroeste'];
      const idxDir = ((Math.round(ang / 45) % 8) + 8) % 8;
      return dirs[idxDir] ?? 'Norte';
    };

    if (sprite.spriteType === 'lobby') {
      player.hp = Math.min(GAME_CONSTANTS.MAX_HP, player.hp + 40);
      player.shield = Math.min(GAME_CONSTANTS.MAX_SHIELD, player.shield + 35);
      if (rt) rt.shieldRegenBoostUntil = now + 8000;
      client.send('toast', {
        type: 'info',
        message: `[SOBREVIVÊNCIA] ${sprite.name}: +40 HP, +35 Shield & 8s regen de escudo 2x!`,
      });
    } else if (sprite.spriteType === 'warehouse') {
      const wDef = WEAPONS[(player.weaponId as WeaponId) || 'pistol'];
      player.ammo = wDef.magSize;
      player.reserveAmmo = Math.min(Math.round(wDef.magSize * 3.5), player.reserveAmmo + wDef.magSize);
      player.stamina = Math.min(GAME_CONSTANTS.MAX_STAMINA, player.stamina + 50);
      client.send('toast', {
        type: 'info',
        message: `[SOBREVIVÊNCIA] ${sprite.name}: Pente cheio + ${wDef.magSize} balas reserva & +50 Stamina!`,
      });
    } else if (sprite.spriteType === 'pool') {
      player.hp = Math.min(GAME_CONSTANTS.MAX_HP, player.hp + 25);
      if (rt) {
        rt.regenUntil = now + 8000;
        rt.sprintExhausted = false;
      }
      client.send('toast', {
        type: 'info',
        message: `[SOBREVIVÊNCIA] ${sprite.name}: +25 HP + regeneração contínua (8 HP/s por 8s)!`,
      });
    } else if (sprite.spriteType === 'run') {
      player.stamina = GAME_CONSTANTS.MAX_STAMINA;
      player.speedBoostUntil = now + 7000;
      if (rt) {
        rt.ignoreOverloadUntil = now + 7000;
        rt.sprintExhausted = false;
      }
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#ef4444' });
      client.send('toast', {
        type: 'info',
        message: `[SOBREVIVÊNCIA] ${sprite.name}: Adrenalina 7s (+42% Vel + ignora SOBREPESO)!`,
      });
    } else if (sprite.spriteType === 'motion') {
      if (rt) rt.stealthUntil = now + 7000;
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#84cc16' });
      client.send('toast', {
        type: 'info',
        message: `[SOBREVIVÊNCIA] ${sprite.name}: Passo Fantasma! 7s invisível e silencioso para monstros.`,
      });
    } else if (sprite.spriteType === 'office') {
      let boostedExt = false;
      for (const ext of this.state.extractions) {
        if (ext.status === 'counting' && Math.hypot(ext.x - player.x, ext.z - player.z) <= 18) {
          ext.countdown = Math.max(0.5, ext.countdown - 4);
          boostedExt = true;
        }
      }
      if (boostedExt) {
        client.send('toast', {
          type: 'info',
          message: `[SOBREVIVÊNCIA] ${sprite.name}: Hack de Fenda! Extração acelerada em -4s!`,
        });
      } else {
        player.shield = Math.min(GAME_CONSTANTS.MAX_SHIELD, player.shield + 35);
        let nearExt: { x: number; z: number; dist: number } | null = null;
        for (const ext of this.state.extractions) {
          const d = Math.hypot(ext.x - player.x, ext.z - player.z);
          if (!nearExt || d < nearExt.dist) nearExt = { x: ext.x, z: ext.z, dist: d };
        }
        const dirText = nearExt
          ? `Fenda mais próxima: ${Math.round(nearExt.dist)}m a ${cardinalDir(nearExt.x - player.x, nearExt.z - player.z)}`
          : 'Escudo reforçado';
        client.send('toast', {
          type: 'info',
          message: `[SOBREVIVÊNCIA] ${sprite.name}: +35 Shield · ${dirText}!`,
        });
      }

    // ===== 6 SPRITES DE PvE (CAÇA & CONTROLE DE MONSTROS) =====
    } else if (sprite.spriteType === 'arcade') {
      const stunned = this.entityManager.stunInRadius(this.state, player.x, player.z, 20, now, 6500);
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#a855f7' });
      client.send('toast', {
        type: 'info',
        message: `[PvE] ${sprite.name}: Pulso EMP! ${stunned} entidade(s) atordoada(s) por 6.5s!`,
      });
    } else if (sprite.spriteType === 'sunroom') {
      const res = this.entityManager.damageAndStunInRadius(
        this.state,
        player.x,
        player.z,
        15,
        140,
        2000,
        now,
        (entityId, ex, ez, dirX, dirZ, fatal) => {
          const hitEnt = this.state.entities.get(entityId);
          if (fatal && hitEnt) {
            this.scheduleEntityRespawn(hitEnt.kind as EntityKind, this.getZoneAtWorld(ex, ez), now);
          }
          this.broadcast('entity_hit', { entityId, x: ex, z: ez, dirX, dirZ, fatal });
        },
      );
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#fde047' });
      client.send('toast', {
        type: 'info',
        message: `[PvE] ${sprite.name}: Explosão Solar! 140 dano em ${res.hit} entidade(s) (${res.killed} abatida(s))!`,
      });
    } else if (sprite.spriteType === 'abyss') {
      const pushed = this.entityManager.repelInRadius(this.state, this.map, player.x, player.z, 14, 10, 6000, now);
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#06b6d4' });
      client.send('toast', {
        type: 'info',
        message: `[PvE] ${sprite.name}: Onda Abissal! ${pushed} entidade(s) arremessada(s) em fuga!`,
      });
    } else if (sprite.spriteType === 'kitty') {
      const fwdX = -Math.sin(player.yaw);
      const fwdZ = -Math.cos(player.yaw);
      const decoyX = Math.max(4, Math.min(this.map.size * this.map.cellSize - 4, player.x + fwdX * 18));
      const decoyZ = Math.max(4, Math.min(this.map.size * this.map.cellSize - 4, player.z + fwdZ * 18));
      const lured = this.entityManager.lureToPoint(this.state, player.x, player.z, decoyX, decoyZ, 34, now, 9000);
      this.broadcast('sprite_flash', { x: decoyX, z: decoyZ, color: '#f472b6' });
      client.send('toast', {
        type: 'info',
        message: `[PvE] ${sprite.name}: Isca Pastel lançada! ${lured} entidade(s) desviada(s) para longe.`,
      });
    } else if (sprite.spriteType === 'mall') {
      const calmed = this.entityManager.pacifyInRadius(this.state, player.x, player.z, 24);
      if (rt) rt.stealthUntil = Math.max(rt.stealthUntil ?? 0, now + 6000);
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#d6b68c' });
      client.send('toast', {
        type: 'info',
        message: `[PvE] ${sprite.name}: Amnésia Sépia! ${calmed} entidade(s) perderam sua memória (6s oculto).`,
      });
    } else if (sprite.spriteType === 'suburb') {
      if (rt) rt.pveDamageBoostUntil = now + 10000;
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#fbbf24' });
      client.send('toast', {
        type: 'info',
        message: `[PvE] ${sprite.name}: Munição Sagrada ativa! +65% dano contra monstros e 2x recuo por 10s!`,
      });

    // ===== 5 SPRITES DE PvP (COMBATE, SABOTAGEM & CAÇA A RIVAIS) =====
    } else if (sprite.spriteType === 'window') {
      const rivals = findRivalsInRadius(18);
      for (const rival of rivals) {
        const rrt = this.playerRuntime.get(rival.id);
        if (rrt) rrt.slowedUntil = Math.max(rrt.slowedUntil ?? 0, now + 3500);
        const rClient = this.clients.find((c) => c.sessionId === rival.id);
        rClient?.send('pvp_effect', { kind: 'flashbang', durationMs: 3500 });
        rClient?.send('toast', {
          type: 'alert',
          message: `CEGO! ${player.nickname} detonou Flashbang 188 em você!`,
        });
      }
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#ffffff' });
      client.send('toast', {
        type: 'info',
        message:
          rivals.length > 0
            ? `[PvP] ${sprite.name}: Flashbang cegou ${rivals.length} rival(is) por 3.5s!`
            : `[PvP] ${sprite.name}: Clarão 188 detonado (nenhum rival em 18m).`,
      });
    } else if (sprite.spriteType === 'fun') {
      const target = findClosestRival();
      if (target) {
        const lured = this.entityManager.lureToPoint(
          this.state,
          target.rival.x,
          target.rival.z,
          target.rival.x,
          target.rival.z,
          42,
          now,
          11000,
        );
        const rClient = this.clients.find((c) => c.sessionId === target.rival.id);
        rClient?.send('pvp_effect', { kind: 'baited', durationMs: 4000 });
        rClient?.send('toast', {
          type: 'alert',
          message: `CAOS FESTIVO! ${player.nickname} atraiu ${lured} monstro(s) direto pra sua posição!`,
        });
        this.broadcast('sprite_flash', { x: target.rival.x, z: target.rival.z, color: '#facc15' });
        client.send('toast', {
          type: 'info',
          message: `[PvP] ${sprite.name}: ${lured} monstro(s) jogado(s) em cima de ${target.rival.nickname} (${Math.round(target.dist)}m)!`,
        });
      } else {
        client.send('toast', {
          type: 'warning',
          message: `[PvP] ${sprite.name}: Nenhum jogador rival vivo no mapa para atrair monstros.`,
        });
      }
    } else if (sprite.spriteType === 'hotel') {
      if (rt) rt.pvpDamageBoostUntil = now + 10000;
      const target = findClosestRival();
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#f59e0b' });
      if (target) {
        const dir = cardinalDir(target.rival.x - player.x, target.rival.z - player.z);
        client.send('toast', {
          type: 'alert',
          message: `[PvP] ${sprite.name}: ALVO ${target.rival.nickname} a ${Math.round(target.dist)}m (${dir}) · +35% dano PvP (10s)!`,
        });
      } else {
        client.send('toast', {
          type: 'info',
          message: `[PvP] ${sprite.name}: +35% dano PvP por 10s (nenhum rival detectado).`,
        });
      }
    } else if (sprite.spriteType === 'metro') {
      const rivals = findRivalsInRadius(22);
      for (const rival of rivals) {
        const rrt = this.playerRuntime.get(rival.id);
        if (rrt) {
          rrt.weaponJammedUntil = Math.max(rrt.weaponJammedUntil ?? 0, now + 3000);
          rrt.slowedUntil = Math.max(rrt.slowedUntil ?? 0, now + 4000);
          rrt.flashlightOn = false;
        }
        const rClient = this.clients.find((c) => c.sessionId === rival.id);
        rClient?.send('pvp_effect', { kind: 'jammed', durationMs: 3500 });
        rClient?.send('toast', {
          type: 'alert',
          message: `SINAL VERMELHO! ${player.nickname} travou sua arma e desligou sua lanterna!`,
        });
      }
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#ef4444' });
      client.send('toast', {
        type: 'info',
        message:
          rivals.length > 0
            ? `[PvP] ${sprite.name}: Sabotou ${rivals.length} rival(is) (arma travada 3s + lanterna apagada)!`
            : `[PvP] ${sprite.name}: Pulso EMP disparado (nenhum rival em 22m).`,
      });
    } else {
      // end (Sprite Disquete Real — The End Mítico Supremo PvP + Híbrido!)
      const rivals = findRivalsInRadius(20);
      let stolenHp = 0;
      let stolenShield = 0;
      for (const rival of rivals) {
        const prevHp = rival.hp;
        const prevSh = rival.shield;
        this.applyDamageToPlayer(rival, 35, player);
        stolenHp += Math.max(0, prevHp - rival.hp);
        stolenShield += Math.max(0, prevSh - rival.shield);
        const rClient = this.clients.find((c) => c.sessionId === rival.id);
        rClient?.send('pvp_effect', { kind: 'siphoned', durationMs: 2500 });
        rClient?.send('toast', {
          type: 'alert',
          message: `SIFÃO DO FIM! ${player.nickname} drenou sua vida e escudo!`,
        });
      }
      const pveRes = this.entityManager.damageAndStunInRadius(
        this.state,
        player.x,
        player.z,
        14,
        90,
        2500,
        now,
        (entityId, ex, ez, dirX, dirZ, fatal) => {
          const hitEnt = this.state.entities.get(entityId);
          if (fatal && hitEnt) {
            this.scheduleEntityRespawn(hitEnt.kind as EntityKind, this.getZoneAtWorld(ex, ez), now);
          }
          this.broadcast('entity_hit', { entityId, x: ex, z: ez, dirX, dirZ, fatal });
        },
      );
      const healHp = rivals.length > 0 ? Math.max(25, stolenHp) : 45;
      const healSh = rivals.length > 0 ? Math.max(20, stolenShield) : 30;
      player.hp = Math.min(GAME_CONSTANTS.MAX_HP, player.hp + healHp);
      player.shield = Math.min(GAME_CONSTANTS.MAX_SHIELD, player.shield + healSh);
      player.speedBoostUntil = now + 4000;
      this.broadcast('sprite_flash', { x: player.x, z: player.z, color: '#34d399' });
      client.send('toast', {
        type: 'info',
        message: `[PvP] ${sprite.name}: Sifão drenou ${rivals.length} rival(is), feriu ${pveRes.hit} entidade(s) (+${Math.round(healHp)} HP, +${Math.round(healSh)} Sh)!`,
      });
    }

    // Sprite NÃO é gasto: ele dorme e entra em cooldown!
    sprite.cooldownRemaining = cd;
    sprite.cooldownTotal = cd;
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

    this.state.timeRemaining = Math.max(0, this.state.timeRemaining - dtSec);
    if (this.state.timeRemaining <= GAME_CONSTANTS.BLACKOUT_DURATION_SEC) {
      this.state.phase = 'blackout';
    }

    this.state.players.forEach((player) => {
      if (!player.alive || player.extracted) return;

      let spriteWokeUp = false;
      let wokeName = '';
      for (const item of player.backpack) {
        if (item.category === 'sprite' && item.cooldownRemaining > 0) {
          item.cooldownRemaining = Math.max(0, item.cooldownRemaining - dtSec);
          if (item.cooldownRemaining === 0) {
            spriteWokeUp = true;
            wokeName = item.name;
          }
        }
      }
      if (spriteWokeUp) {
        this.syncCarriedSprite(player);
        if (!player.isBot && wokeName) {
          const client = this.clients.find((c) => c.sessionId === player.id);
          client?.send('toast', { type: 'info', message: `${wokeName} acordou e está pronto [Q]!` });
        }
      }

      const rt = this.playerRuntime.get(player.id);
      if (rt) {
        if (now < (rt.regenUntil ?? 0) && player.hp < GAME_CONSTANTS.MAX_HP) {
          player.hp = Math.min(GAME_CONSTANTS.MAX_HP, Math.round((player.hp + 8 * dtSec) * 10) / 10);
        }
        const shieldBoost = now < (rt.shieldRegenBoostUntil ?? 0);
        if (shieldBoost || now - rt.lastDamageAt >= GAME_CONSTANTS.SHIELD_REGEN_DELAY_MS) {
          if (player.shield < GAME_CONSTANTS.MAX_SHIELD) {
            const regenRate = GAME_CONSTANTS.SHIELD_REGEN_PER_SEC * (shieldBoost ? 2.0 : 1.0);
            player.shield = Math.min(
              GAME_CONSTANTS.MAX_SHIELD,
              Math.round((player.shield + regenRate * dtSec) * 10) / 10,
            );
          }
        }
      }
    });

    // Sinais Liminais: sintonia, presença e captura (Weighted Interval Scheduling)
    this.updateSignals(GAME_CONSTANTS.RAID_DURATION_SEC - this.state.timeRemaining, dtSec);

    // Atualizar cooldown e comportamento de Sprites livres no mapa (fogem ou são atraídos por entidades)
    this.updateWorldSprites(dtSec);

    // Respawn dinâmico de inimigos abatidos e loot coletado em locais fora da visão de todos os jogadores
    if (now >= this.nextRespawnCheckAt) {
      this.nextRespawnCheckAt = now + 1500;
      this.processPendingRespawns(now);
    }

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
          isStealthed: now < (prt?.stealthUntil ?? 0),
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
    const awakeSprite = player.backpack.find(
      (i) => i.category === 'sprite' && i.cooldownRemaining <= 0,
    );
    const chosen = awakeSprite ?? player.backpack.find((i) => i.category === 'sprite');
    player.carriedSpriteType = chosen ? chosen.spriteType : '';
    player.carriedSpriteSleeping = Boolean(chosen && chosen.cooldownRemaining > 0);
  }

  /**
   * Atualiza cooldown e IA dos Sprites no mundo:
   * - Dormindo: permanece imóvel em descanso ('sleep').
   * - Foge ('flee'): corre para longe de entidades ativas próximas (contornando paredes).
   * - Atraído ('attract'): vai até entidades próximas e orbita curioso ao redor.
   */
  public updateWorldSprites(dtSec: number): void {
    const activeEntities: Array<{ x: number; z: number }> = [];
    this.state.entities.forEach((ent) => {
      if (ent.hp > 0 && ent.state !== 'stunned') {
        activeEntities.push({ x: ent.x, z: ent.z });
      }
    });

    this.state.worldItems.forEach((item) => {
      if (!item.isSprite) return;

      if (item.cooldownRemaining > 0) {
        item.cooldownRemaining = Math.max(0, item.cooldownRemaining - dtSec);
        if (item.cooldownRemaining > 0) {
          item.aiState = 'sleep';
          return;
        }
      }

      if (!this.map || activeEntities.length === 0) {
        item.aiState = 'idle';
        return;
      }

      let rt = this.worldSpriteRuntime.get(item.id);
      if (!rt) {
        rt = { homeX: item.x, homeZ: item.z };
        this.worldSpriteRuntime.set(item.id, rt);
      }

      const behavior = LOOT_CATALOG[item.catalogId]?.spriteBehavior ?? 'flee';
      const detectRadius = behavior === 'flee' ? 13.5 : 14.5;

      let nearest: { x: number; z: number } | null = null;
      let nearestDist = Infinity;
      for (const ent of activeEntities) {
        const d = Math.hypot(ent.x - item.x, ent.z - item.z);
        if (d < detectRadius && d < nearestDist) {
          nearestDist = d;
          nearest = ent;
        }
      }

      if (!nearest) {
        item.aiState = 'idle';
        return;
      }

      const dxToEnt = nearest.x - item.x;
      const dzToEnt = nearest.z - item.z;
      const invD = 1 / Math.max(0.001, nearestDist);
      const dirToEntX = dxToEnt * invD;
      const dirToEntZ = dzToEnt * invD;

      if (behavior === 'flee') {
        let moveX = -dirToEntX;
        let moveZ = -dirToEntZ;

        // Leash suave para não fugir para fora da área/tempestade
        const homeDx = rt.homeX - item.x;
        const homeDz = rt.homeZ - item.z;
        const homeDist = Math.hypot(homeDx, homeDz);
        if (homeDist > 20) {
          moveX = moveX * 0.65 + (homeDx / homeDist) * 0.35;
          moveZ = moveZ * 0.65 + (homeDz / homeDist) * 0.35;
          const len = Math.hypot(moveX, moveZ) || 1;
          moveX /= len;
          moveZ /= len;
        }

        const speed =
          item.spriteType === 'run'
            ? 5.2
            : item.spriteType === 'metro' || item.spriteType === 'kitty'
              ? 4.7
              : 4.1;
        const step = speed * dtSec;
        let best = resolveCircleGridCollision(
          this.map,
          item.x + moveX * step,
          item.z + moveZ * step,
          0.35,
        );
        let bestScore = Math.hypot(best.x - nearest.x, best.z - nearest.z);
        const moved = Math.hypot(best.x - item.x, best.z - item.z);

        // Se travou na parede, tenta ângulos laterais para contornar o corredor
        if (moved < step * 0.3) {
          for (const ang of [1.05, -1.05, 1.85, -1.85]) {
            const cos = Math.cos(ang);
            const sin = Math.sin(ang);
            const rx = moveX * cos - moveZ * sin;
            const rz = moveX * sin + moveZ * cos;
            const cand = resolveCircleGridCollision(
              this.map,
              item.x + rx * step,
              item.z + rz * step,
              0.35,
            );
            const score = Math.hypot(cand.x - nearest.x, cand.z - nearest.z);
            if (score > bestScore && Math.hypot(cand.x - item.x, cand.z - item.z) > moved) {
              best = cand;
              bestScore = score;
            }
          }
        }

        item.x = best.x;
        item.z = best.z;
        item.aiState = 'flee';
      } else {
        // Atraído por entidades: aproxima-se e orbita curioso a ~2.6m
        let moveX = dirToEntX;
        let moveZ = dirToEntZ;
        let speed = 3.7;
        if (nearestDist <= 2.7) {
          moveX = -dirToEntZ;
          moveZ = dirToEntX;
          speed = 2.5;
        }
        const next = resolveCircleGridCollision(
          this.map,
          item.x + moveX * speed * dtSec,
          item.z + moveZ * speed * dtSec,
          0.35,
        );
        item.x = next.x;
        item.z = next.z;
        item.aiState = 'attract';
      }
    });
  }

  private handleReloadComplete(client: Client): void {
    const player = this.state.players.get(client.sessionId);
    if (!player || !player.alive || player.extracted) return;
    const weapon = WEAPONS[(player.weaponId as WeaponId) || 'pistol'];
    const missing = Math.max(0, weapon.magSize - player.ammo);
    if (missing <= 0 || player.reserveAmmo <= 0) return;
    const load = Math.min(missing, player.reserveAmmo);
    player.ammo += load;
    player.reserveAmmo -= load;
  }

  private spawnAmmoBoxes(seed: number): void {
    const rng = mulberry32(seed ^ 0xa330c1);
    const size = this.map.size;
    const walkable: Array<{ gx: number; gz: number }> = [];
    for (let gz = 2; gz < size - 2; gz++) {
      for (let gx = 2; gx < size - 2; gx++) {
        if (this.map.walls[gz * size + gx] === 0) {
          walkable.push({ gx, gz });
        }
      }
    }
    if (walkable.length === 0) return;

    const placed: Array<{ gx: number; gz: number }> = [];
    const targetCount = 26;
    let guard = 0;
    while (placed.length < targetCount && guard < 1200) {
      guard++;
      const c = walkable[Math.floor(rng() * walkable.length)];
      if (placed.some((p) => Math.hypot(p.gx - c.gx, p.gz - c.gz) < 16)) continue;
      placed.push(c);
      const wPos = gridToWorld(c.gx, c.gz, this.map.cellSize);
      const item = new WorldItemSchema();
      item.id = `wammo_${++this.itemSeq}`;
      item.kind = 'ammo';
      item.catalogId = 'ammo_box';
      item.x = wPos.x;
      item.z = wPos.z;
      this.state.worldItems.set(item.id, item);
    }
  }

  private getZoneAtWorld(x: number, z: number): BackroomsZone {
    if (!this.map) return 0;
    const g = worldToGrid(x, z, this.map.cellSize);
    const gx = Math.max(0, Math.min(this.map.size - 1, g.gx));
    const gz = Math.max(0, Math.min(this.map.size - 1, g.gz));
    return this.map.zones[gz * this.map.size + gx] as BackroomsZone;
  }

  private ensureZoneWalkableCache(): Map<BackroomsZone, Array<{ gx: number; gz: number }>> {
    if (this.zoneWalkableCache) return this.zoneWalkableCache;
    const cache = new Map<BackroomsZone, Array<{ gx: number; gz: number }>>();
    const size = this.map.size;
    for (let gz = 2; gz < size - 2; gz++) {
      for (let gx = 2; gx < size - 2; gx++) {
        const idx = gz * size + gx;
        if (this.map.walls[idx] !== 0) continue;
        const z = this.map.zones[idx] as BackroomsZone;
        let arr = cache.get(z);
        if (!arr) {
          arr = [];
          cache.set(z, arr);
        }
        arr.push({ gx, gz });
      }
    }
    this.zoneWalkableCache = cache;
    return cache;
  }

  public scheduleEntityRespawn(kind: EntityKind, zone: BackroomsZone, now: number): void {
    if (!this.pendingEntityRespawns) this.pendingEntityRespawns = [];
    this.pendingEntityRespawns.push({
      kind,
      zone,
      respawnAt: now + 26000 + Math.random() * 14000,
    });
  }

  public scheduleLootRespawn(
    kind: 'loot' | 'ammo',
    catalogId: string,
    zone: BackroomsZone,
    now: number,
  ): void {
    if (!this.pendingLootRespawns) this.pendingLootRespawns = [];
    const delayMs = kind === 'ammo' ? 28000 + Math.random() * 14000 : 36000 + Math.random() * 20000;
    this.pendingLootRespawns.push({
      kind,
      catalogId,
      zone,
      respawnAt: now + delayMs,
    });
  }

  /**
   * Encontra um ponto caminhável na zona onde NENHUM jogador vivo está por perto
   * e NENHUM jogador possui linha de visão direta (castRayGrid bloqueado por parede).
   */
  public findHiddenRespawnPoint(
    zone: BackroomsZone,
    minPlayerDist: number,
    minEntityDist = 0,
  ): { x: number; z: number } | null {
    if (!this.map) return null;
    const cache = this.ensureZoneWalkableCache();
    const pool = cache.get(zone) ?? cache.get(0) ?? [];
    if (pool.length === 0) return null;

    const alivePlayers: PlayerSchema[] = [];
    this.state.players.forEach((p) => {
      if (p.alive && !p.extracted) alivePlayers.push(p);
    });

    for (let attempt = 0; attempt < 90; attempt++) {
      const cand = pool[Math.floor(Math.random() * pool.length)];
      const pos = gridToWorld(cand.gx, cand.gz, this.map.cellSize);

      let hiddenFromAll = true;
      for (const p of alivePlayers) {
        const dx = pos.x - p.x;
        const dz = pos.z - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < minPlayerDist) {
          hiddenFromAll = false;
          break;
        }
        // Até 56m de distância, exige parede obstruindo a linha de visão!
        if (dist < 56) {
          const ray = castRayGrid(this.map, p.x, p.z, dx / dist, dz / dist, dist - 0.35, 0.2);
          if (!ray.hit) {
            hiddenFromAll = false;
            break;
          }
        }
      }
      if (!hiddenFromAll) continue;

      if (minEntityDist > 0) {
        let tooCloseToEntity = false;
        this.state.entities.forEach((ent) => {
          if (Math.hypot(ent.x - pos.x, ent.z - pos.z) < minEntityDist) {
            tooCloseToEntity = true;
          }
        });
        if (tooCloseToEntity) continue;
      }

      return pos;
    }

    return null;
  }

  public processPendingRespawns(now: number): void {
    if (!this.map) return;

    if (this.pendingEntityRespawns && this.pendingEntityRespawns.length > 0) {
      for (let i = this.pendingEntityRespawns.length - 1; i >= 0; i--) {
        const job = this.pendingEntityRespawns[i];
        if (!job || now < job.respawnAt) continue;
        const pos = this.findHiddenRespawnPoint(job.zone, 24, 14);
        if (!pos) {
          job.respawnAt = now + 4500;
          continue;
        }
        this.entityRespawnSeq = (this.entityRespawnSeq ?? 0) + 1;
        this.entityManager.spawnSingleEntity(
          this.state,
          `ent_resp_${this.entityRespawnSeq}`,
          job.kind,
          pos.x,
          pos.z,
          this.entityRespawnSeq,
        );
        this.pendingEntityRespawns.splice(i, 1);
      }
    }

    if (this.pendingLootRespawns && this.pendingLootRespawns.length > 0) {
      for (let i = this.pendingLootRespawns.length - 1; i >= 0; i--) {
        const job = this.pendingLootRespawns[i];
        if (!job || now < job.respawnAt) continue;
        const pos = this.findHiddenRespawnPoint(job.zone, 18, 0);
        if (!pos) {
          job.respawnAt = now + 4500;
          continue;
        }
        const item = new WorldItemSchema();
        item.id = `${job.kind === 'ammo' ? 'wammo' : 'witem'}_resp_${++this.itemSeq}`;
        item.kind = job.kind;
        item.catalogId = job.catalogId;
        item.x = pos.x;
        item.z = pos.z;
        this.state.worldItems.set(item.id, item);
        this.pendingLootRespawns.splice(i, 1);
      }
    }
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
    s.cooldownRemaining = dto.cooldownRemaining ?? 0;
    s.cooldownTotal = dto.cooldownTotal ?? 0;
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
