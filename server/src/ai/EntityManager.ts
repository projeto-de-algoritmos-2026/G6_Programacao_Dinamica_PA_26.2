import {
  castRayGrid,
  resolveCircleGridCollision,
  type BackroomsMap,
  type EntityKind,
} from '@spritebreach/shared';
import { EntitySchema, PlayerSchema, RaidState } from '../schema/RaidState.js';
import { findCornerHideSpot, findCornerPeekSpot } from './aiSpatialTactics.js';
import { runExtraEntityBehavior } from './entityExtraBehaviors.js';
import {
  ENTITY_CONFIG,
  playerLookDot,
  type EntityRuntime,
  type PlayerSensoryInfo,
} from './entityRegistry.js';

export type { PlayerSensoryInfo } from './entityRegistry.js';

export class EntityManager {
  private runtime = new Map<string, EntityRuntime>();

  spawnSingleEntity(state: RaidState, id: string, kind: EntityKind, x: number, z: number, index = 0): void {
    const entity = new EntitySchema();
    entity.id = id;
    entity.kind = kind;
    entity.x = x;
    entity.z = z;
    entity.yaw = Math.random() * Math.PI * 2;
    entity.state = 'patrol';
    entity.hp = ENTITY_CONFIG[kind].maxHp;
    state.entities.set(entity.id, entity);

    this.runtime.set(entity.id, {
      stunnedUntil: 0,
      alertedUntil: 0,
      targetX: x,
      targetZ: z,
      attackCooldownUntil: 0,
      patrolTimer: 1.5 + Math.random() * 2.5,
      stareSec: 0,
      rageUntil: 0,
      phaseTimer: Math.random() * 3,
      specialCooldownUntil: 0,
      flankSign: index % 2 === 0 ? 1 : -1,
      homeX: x,
      homeZ: z,
      chargeDirX: 0,
      chargeDirZ: 1,
      locustPhase: 'ambush',
      locustPhaseUntil: 0,
      attackAnimUntil: 0,
      actionPhase: 'idle',
      actionPhaseUntil: 0,
      fleeUntil: 0,
      damageAccum: 0,
      glitchChargeSec: 0,
      glitchBurstUntil: 0,
      stalkStage: 0,
      peekX: x,
      peekZ: z,
      peekRetargetAt: 0,
      eyeContactUntil: 0,
      lastHintByPlayer: new Map(),
    });
  }

  spawnFromMap(state: RaidState, map: BackroomsMap): void {
    map.entitySpawns.forEach((sp, index) => {
      this.spawnSingleEntity(state, `ent_${index + 1}`, sp.kind, sp.x, sp.z, index);
    });
  }

  /**
   * Emite um evento sonoro no mundo (passos correndo, slide, pulo, tiro ou extração).
   * - BACTERIA (cego!) reage exclusivamente a sons e corre até a coordenada exata do último ruído!
   * - Demais entidades reagem apenas a sons altos (tiros/extrações) ou chamadas de bando.
   */
  alertInRadius(
    state: RaidState,
    x: number,
    z: number,
    radius: number,
    now: number,
    onlyKind?: EntityKind,
    isFootstepNoise = false,
  ): void {
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0 || now < rt.stunnedUntil) return;
      if (onlyKind && entity.kind !== onlyKind) return;
      // Kunekune ignora sons completamente — só reage a contato visual!
      if (entity.kind === 'kunekune') return;
      // Passos/slide só alertam predadores acústicos cegos (Bacteria & SCP-939)!
      if (isFootstepNoise && entity.kind !== 'bacteria' && entity.kind !== 'scp_939') return;

      const effectiveRadius =
        entity.kind === 'bacteria'
          ? radius * 1.65
          : entity.kind === 'scp_939'
            ? radius * 1.75
            : radius;
      const dist = Math.hypot(entity.x - x, entity.z - z);
      if (dist <= effectiveRadius) {
        rt.targetX = x;
        rt.targetZ = z;
        rt.alertedUntil = Math.max(
          rt.alertedUntil,
          now + (entity.kind === 'bacteria' || entity.kind === 'scp_939' ? 7800 : 7000),
        );
        if (entity.kind === 'partygoer') {
          rt.rageUntil = Math.max(rt.rageUntil, now + 10000);
        }
        if (entity.kind === 'bacteria' && entity.state !== 'chase' && rt.actionPhase === 'idle') {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 420;
          entity.state = 'windup';
        } else if (
          entity.kind === 'scp_939' &&
          entity.state !== 'lunge' &&
          entity.state !== 'chase' &&
          rt.actionPhase === 'idle'
        ) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 520;
          entity.state = 'windup';
        } else {
          entity.state = 'chase';
        }
      }
    });
  }

  /**
   * Hook chamado quando um jogador acerta um tiro em uma entidade:
   * aplica mecânicas de contra-ataque específicas de cada espécie!
   */
  onEntityDamaged(
    state: RaidState,
    entityId: string,
    shooter: PlayerSchema,
    rawDamage: number,
    now: number,
  ): { finalDamage: number; toast?: { type: 'info' | 'warning' | 'alert'; message: string } } {
    const entity = state.entities.get(entityId);
    const rt = this.runtime.get(entityId);
    if (!entity || !rt) return { finalDamage: rawDamage };

    const kind = entity.kind as EntityKind;
    let finalDamage = rawDamage;
    let toast: { type: 'info' | 'warning' | 'alert'; message: string } | undefined;

    switch (kind) {
      case 'camhead': {
        const dist = Math.hypot(shooter.x - entity.x, shooter.z - entity.z) || 1;
        const toShooterX = (shooter.x - entity.x) / dist;
        const toShooterZ = (shooter.z - entity.z) / dist;
        const camFwdX = Math.sin(entity.yaw);
        const camFwdZ = Math.cos(entity.yaw);
        if (camFwdX * toShooterX + camFwdZ * toShooterZ < -0.22) {
          finalDamage = Math.round(rawDamage * 2.5);
          toast = { type: 'info', message: 'impacto crítico na retaguarda' };
        }
        rt.targetX = shooter.x;
        rt.targetZ = shooter.z;
        rt.alertedUntil = now + 7000;
        break;
      }

      case 'watcher': {
        rt.fleeUntil = now + 3800;
        rt.specialCooldownUntil = Math.max(rt.specialCooldownUntil, now + 4500);
        rt.peekRetargetAt = 0;
        break;
      }

      case 'inverted_crawler': {
        rt.damageAccum += rawDamage;
        if (rt.damageAccum >= 32 && now >= rt.fleeUntil) {
          rt.damageAccum = 0;
          rt.fleeUntil = now + 3600;
          rt.flankSign *= -1;
          rt.peekRetargetAt = 0;
        }
        break;
      }

      case 'glitch_phantom': {
        if (rt.glitchChargeSec > 0.25 && now >= rt.glitchBurstUntil) {
          rt.glitchChargeSec = 0;
          rt.stunnedUntil = Math.max(rt.stunnedUntil, now + 850);
          entity.state = 'stunned';
          toast = { type: 'info', message: 'sinal interrompido' };
        }
        break;
      }

      case 'the_locust': {
        if (now < rt.stunnedUntil) {
          finalDamage = Math.round(rawDamage * 1.6);
        } else if (rt.locustPhase === 'ambush') {
          rt.locustPhase = 'windup';
          rt.locustPhaseUntil = now + 700;
          rt.targetX = shooter.x;
          rt.targetZ = shooter.z;
          entity.state = 'chase';
        }
        break;
      }

      case 'boiled_one': {
        const d = Math.hypot(shooter.x - entity.x, shooter.z - entity.z);
        if (d < 10.5) {
          shooter.stamina = Math.max(0, shooter.stamina - 18);
        }
        break;
      }

      case 'partygoer': {
        rt.rageUntil = now + 11000;
        this.alertInRadius(state, shooter.x, shooter.z, 45, now, 'partygoer');
        break;
      }

      case 'skin_stealer': {
        if (now >= rt.rageUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 500;
          rt.rageUntil = now + 22000;
        }
        break;
      }

      case 'clump': {
        if (Math.hypot(shooter.x - entity.x, shooter.z - entity.z) <= 4.2) {
          finalDamage = Math.round(rawDamage * 1.4);
          toast = { type: 'info', message: 'impacto crítico' };
        }
        break;
      }

      case 'false_hydra': {
        rt.specialCooldownUntil = now + 6000;
        break;
      }

      case 'wretch': {
        if (entity.hp - rawDamage <= 0 || entity.hp < ENTITY_CONFIG.wretch.maxHp * 0.45) {
          this.alertInRadius(state, entity.x, entity.z, 26, now);
        }
        break;
      }

      case 'hound': {
        const d = Math.hypot(shooter.x - entity.x, shooter.z - entity.z);
        if (d < 9.5 && playerLookDot(shooter, entity.x, entity.z) > 0.78) {
          rt.fleeUntil = now + 950;
        }
        break;
      }

      case 'kitty_stalker': {
        rt.rageUntil = now + 60000;
        break;
      }

      case 'stitched_plush': {
        if (entity.state === 'stalk' || entity.state === 'patrol') {
          finalDamage = Math.round(rawDamage * 0.55);
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 450;
          rt.rageUntil = now + 12000;
        }
        break;
      }

      case 'duller': {
        rt.damageAccum += rawDamage;
        if (rt.damageAccum >= 45 && now >= rt.fleeUntil) {
          rt.damageAccum = 0;
          rt.fleeUntil = now + 2600;
          rt.flankSign *= -1;
          rt.peekRetargetAt = 0;
        }
        break;
      }

      case 'road_stalker': {
        rt.damageAccum += rawDamage;
        if (rt.damageAccum >= 65) {
          rt.damageAccum = 0;
          rt.actionPhase = 'idle';
          rt.fleeUntil = now + 1500;
        }
        break;
      }

      case 'tiny_leviathan': {
        if (rt.locustPhase === 'windup') {
          rt.locustPhase = 'ambush';
          rt.stunnedUntil = now + 1800;
          finalDamage = Math.round(rawDamage * 1.5);
          entity.state = 'stunned';
          toast = { type: 'info', message: 'investida interrompida' };
        }
        break;
      }

      case 'siren_head': {
        if (rt.actionPhase === 'windup') {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = Math.max(rt.specialCooldownUntil, now + 4200);
          finalDamage = Math.round(rawDamage * 1.35);
          toast = { type: 'info', message: 'emissão interrompida' };
        }
        break;
      }

      case 'bridge_worm': {
        if (entity.state === 'stalk' || entity.state === 'patrol') {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 650;
          rt.rageUntil = now + 10000;
          finalDamage = Math.round(rawDamage * 1.3);
        }
        break;
      }

      case 'alternate_stalker': {
        rt.fleeUntil = now + 1650;
        rt.flankSign *= -1;
        rt.peekRetargetAt = 0;
        rt.specialCooldownUntil = Math.max(rt.specialCooldownUntil, now + 2600);
        break;
      }

      case 'malo_entity': {
        const distShot = Math.hypot(shooter.x - entity.x, shooter.z - entity.z);
        if (distShot > 14.0) {
          // Baleada de longe -> esquiva breve atrás da quina para flanquear mais perto!
          rt.fleeUntil = now + 1150;
          rt.flankSign *= -1;
          rt.peekRetargetAt = 0;
          rt.stalkStage = Math.min(3, rt.stalkStage + 1);
        } else {
          // Baleada de perto -> enfurece e parte direto pro bote de 4!
          rt.fleeUntil = 0;
          rt.eyeContactUntil = 0;
          rt.stalkStage = 3;
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 2400;
          entity.state = 'lunge';
        }
        break;
      }

      case 'scp_610': {
        if (rt.actionPhase === 'windup') {
          rt.actionPhase = 'idle';
          rt.stunnedUntil = now + 1300;
          rt.specialCooldownUntil = now + 5200;
          finalDamage = Math.round(rawDamage * 1.5);
          entity.state = 'stunned';
          toast = { type: 'info', message: 'ruptura cancelada' };
        }
        break;
      }

      case 'scp_3199': {
        if (rt.actionPhase === 'windup') {
          rt.actionPhase = 'idle';
          rt.stunnedUntil = now + 1100;
          rt.specialCooldownUntil = now + 4800;
          finalDamage = Math.round(rawDamage * 1.4);
          entity.state = 'stunned';
          toast = { type: 'info', message: 'ataque interrompido' };
        }
        break;
      }

      case 'porcelain_spider': {
        if (rt.actionPhase === 'lunge') {
          finalDamage = Math.round(rawDamage * 1.45);
          rt.actionPhase = 'idle';
          rt.stunnedUntil = now + 900;
          entity.state = 'stunned';
          toast = { type: 'info', message: 'impacto crítico' };
        }
        break;
      }

      case 'hollow_faceling': {
        if (now < rt.stunnedUntil) {
          finalDamage = Math.round(rawDamage * 1.5);
        }
        break;
      }

      case 'cartoon_cat': {
        if (rt.actionPhase === 'lunge') {
          rt.actionPhase = 'recover';
          rt.actionPhaseUntil = now + 800;
        }
        break;
      }

      case 'abyssal_angler': {
        if (entity.state === 'stalk') {
          rt.stunnedUntil = now + 1250;
          rt.rageUntil = now + 9000;
          finalDamage = Math.round(rawDamage * 1.4);
          entity.state = 'stunned';
        }
        break;
      }

      case 'party_host': {
        this.alertInRadius(state, shooter.x, shooter.z, 36, now, 'partygoer');
        break;
      }

      case 'wendigo': {
        if (entity.hp - rawDamage < ENTITY_CONFIG.wendigo.maxHp * 0.5 && rt.actionPhase === 'idle') {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 600;
          rt.stalkStage = 3;
        }
        break;
      }

      case 'weeping_angel': {
        // Interrompe a carga de luz ofuscante se o jogador acertar sem ficar travado no olhar
        rt.stareSec = Math.max(0, rt.stareSec - 0.35);
        break;
      }

      case 'sleep_reaper':
      case 'night_ghoul': {
        rt.rageUntil = Math.max(rt.rageUntil, now + 4500);
        break;
      }

      case 'memory_phantom': {
        // The Rolling Giant: tiros pesados reduzem temporariamente o embalo das rodas!
        rt.stareSec = Math.max(0, rt.stareSec - 0.25);
        break;
      }

      case 'atrium_mimic': {
        // Interromper o pulso de lobotomia durante o windup causa atordoamento e crítico!
        if (rt.actionPhase === 'windup') {
          rt.actionPhase = 'idle';
          rt.stunnedUntil = now + 1800;
          rt.specialCooldownUntil = now + 5000;
          finalDamage = Math.round(rawDamage * 1.5);
          entity.state = 'stunned';
          toast = { type: 'info', message: 'pulso interrompido' };
        }
        break;
      }

      case 'mall_skeleton':
      case 'sun_scarecrow': {
        rt.rageUntil = Math.max(rt.rageUntil, now + 10000);
        break;
      }

      default:
        break;
    }

    return { finalDamage, toast };
  }

  stunInRadius(state: RaidState, x: number, z: number, radius: number, now: number, stunMs = 5000): number {
    let stunnedCount = 0;
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt) return;
      const dist = Math.hypot(entity.x - x, entity.z - z);
      if (dist <= radius) {
        rt.stunnedUntil = now + stunMs;
        rt.rageUntil = 0;
        rt.locustPhase = 'ambush';
        rt.actionPhase = 'idle';
        rt.glitchChargeSec = 0;
        entity.state = 'stunned';
        stunnedCount++;
      }
    });
    return stunnedCount;
  }

  /** Explosão solar / dano direto PvE em área + atordoamento breve (Sprite Girassol / Disquete Real) */
  damageAndStunInRadius(
    state: RaidState,
    x: number,
    z: number,
    radius: number,
    damage: number,
    stunMs: number,
    now: number,
    onEntityHit?: (entityId: string, ex: number, ez: number, dirX: number, dirZ: number, fatal: boolean) => void,
  ): { hit: number; killed: number } {
    let hit = 0;
    let killed = 0;
    const toDelete: string[] = [];
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0) return;
      const dx = entity.x - x;
      const dz = entity.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        hit++;
        entity.hp = Math.max(0, entity.hp - damage);
        const fatal = entity.hp <= 0;
        const inv = 1 / Math.max(0.01, dist);
        onEntityHit?.(id, entity.x, entity.z, dx * inv, dz * inv, fatal);
        if (fatal) {
          killed++;
          toDelete.push(id);
        } else if (stunMs > 0) {
          rt.stunnedUntil = Math.max(rt.stunnedUntil, now + stunMs);
          rt.actionPhase = 'idle';
          entity.state = 'stunned';
        }
      }
    });
    for (const id of toDelete) {
      state.entities.delete(id);
    }
    return { hit, killed };
  }

  /** Onda de repulsão abissal PvE: empurra entidades para longe e força fuga em pânico (Sprite Escafandro) */
  repelInRadius(
    state: RaidState,
    map: BackroomsMap,
    x: number,
    z: number,
    radius: number,
    pushDist: number,
    fleeMs: number,
    now: number,
  ): number {
    let count = 0;
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0) return;
      const dx = entity.x - x;
      const dz = entity.z - z;
      const dist = Math.hypot(dx, dz);
      if (dist <= radius) {
        const inv = 1 / Math.max(0.01, dist);
        const nx = dx * inv;
        const nz = dz * inv;
        const pushed = resolveCircleGridCollision(
          map,
          entity.x + nx * pushDist,
          entity.z + nz * pushDist,
          0.48,
        );
        entity.x = pushed.x;
        entity.z = pushed.z;
        rt.fleeUntil = Math.max(rt.fleeUntil, now + fleeMs);
        rt.rageUntil = 0;
        rt.alertedUntil = 0;
        rt.actionPhase = 'idle';
        entity.state = 'patrol';
        count++;
      }
    });
    return count;
  }

  /** Amnésia Sépia PvE: apaga memória/raiva das entidades próximas voltando-as à patrulha (Sprite Memória) */
  pacifyInRadius(state: RaidState, x: number, z: number, radius: number): number {
    let count = 0;
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0) return;
      if (Math.hypot(entity.x - x, entity.z - z) <= radius) {
        rt.alertedUntil = 0;
        rt.rageUntil = 0;
        rt.stareSec = 0;
        rt.actionPhase = 'idle';
        rt.locustPhase = 'ambush';
        entity.state = 'patrol';
        count++;
      }
    });
    return count;
  }

  /** Isca / Caos Festivo: atrai todas as entidades no raio para um ponto alvo (longe de você ou sobre um rival!) */
  lureToPoint(
    state: RaidState,
    originX: number,
    originZ: number,
    targetX: number,
    targetZ: number,
    radius: number,
    now: number,
    durationMs = 9000,
  ): number {
    let lured = 0;
    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0 || now < rt.stunnedUntil) return;
      if (Math.hypot(entity.x - originX, entity.z - originZ) <= radius) {
        rt.targetX = targetX;
        rt.targetZ = targetZ;
        rt.alertedUntil = Math.max(rt.alertedUntil, now + durationMs);
        rt.fleeUntil = 0;
        entity.state = 'chase';
        lured++;
      }
    });
    return lured;
  }

  private hasLineOfSight(map: BackroomsMap, ax: number, az: number, bx: number, bz: number): boolean {
    const dist = Math.hypot(bx - ax, bz - az);
    if (dist < 0.2) return true;
    const ray = castRayGrid(map, ax, az, (bx - ax) / dist, (bz - az) / dist, dist, 0.14);
    return !ray.hit;
  }

  update(
    state: RaidState,
    map: BackroomsMap,
    dtSec: number,
    now: number,
    getPlayerSensory: (playerId: string) => PlayerSensoryInfo,
    onDamagePlayer: (player: PlayerSchema, damage: number, sourceLabel: string) => void,
    onNotifyPlayer?: (
      player: PlayerSchema,
      type: 'info' | 'warning' | 'alert',
      message: string,
    ) => void,
  ): void {
    const alivePlayers: PlayerSchema[] = [];
    state.players.forEach((p) => {
      if (p.alive && !p.extracted && !getPlayerSensory(p.id).isStealthed) {
        alivePlayers.push(p);
      }
    });

    const emitHint = (
      rt: EntityRuntime,
      player: PlayerSchema,
      type: 'info' | 'warning' | 'alert',
      message: string,
      cooldownMs = 7500,
    ) => {
      if (!onNotifyPlayer || player.isBot) return;
      const last = rt.lastHintByPlayer.get(player.id) ?? 0;
      if (now - last >= cooldownMs) {
        rt.lastHintByPlayer.set(player.id, now);
        onNotifyPlayer(player, type, message);
      }
    };

    state.entities.forEach((entity, id) => {
      const rt = this.runtime.get(id);
      if (!rt || entity.hp <= 0) return;

      const kind = (entity.kind as EntityKind) || 'bacteria';
      const cfg = ENTITY_CONFIG[kind] ?? ENTITY_CONFIG.bacteria;

      if (now < rt.stunnedUntil) {
        entity.state = 'stunned';
        return;
      }

      rt.phaseTimer += dtSec;

      // Encontrar jogador mais próximo e jogador visível com maior contato visual
      let nearestVisible: PlayerSchema | null = null;
      let nearestVisibleDist = Infinity;
      let nearestAny: PlayerSchema | null = null;
      let nearestAnyDist = Infinity;
      let anyPlayerLookingAtMe = false;
      let lookingPlayer: PlayerSchema | null = null;
      let lookingDotMax = -1;
      let flashlightShiningPlayer: PlayerSchema | null = null;

      for (const p of alivePlayers) {
        const dist = Math.hypot(p.x - entity.x, p.z - entity.z);
        if (dist < nearestAnyDist) {
          nearestAnyDist = dist;
          nearestAny = p;
        }
        const spriteBonus = p.carriedSpriteType ? 5 : 0;
        const effectiveSight = cfg.sightRange + spriteBonus;
        if (dist <= Math.max(effectiveSight, 24)) {
          const los = this.hasLineOfSight(map, entity.x, entity.z, p.x, p.z);
          if (los) {
            if (dist <= effectiveSight && dist < nearestVisibleDist) {
              nearestVisibleDist = dist;
              nearestVisible = p;
            }
            const dot = playerLookDot(p, entity.x, entity.z);
            if (dot > lookingDotMax) {
              lookingDotMax = dot;
              lookingPlayer = p;
            }
            if (dot > 0.6 && dist <= 28) {
              anyPlayerLookingAtMe = true;
            }
            const sensory = getPlayerSensory(p.id);
            if (
              sensory.flashlightOn &&
              state.phase !== 'blackout' &&
              dot > 0.78 &&
              dist <= 22
            ) {
              flashlightShiningPlayer = p;
            }
          }
        }
      }

      let moveDx = 0;
      let moveDz = 0;
      let speed = 0;
      let desiredYaw: number | null = null;
      let canAttackTarget: PlayerSchema | null = nearestVisible;
      let canAttackDist = nearestVisibleDist;
      let ignoreWalls = false;

      const doStandardPatrol = (patrolRadius = 11, patrolSpeed = cfg.patrolSpeed) => {
        entity.state = 'patrol';
        rt.patrolTimer -= dtSec;
        const distToPatrol = Math.hypot(rt.targetX - entity.x, rt.targetZ - entity.z);
        if (rt.patrolTimer <= 0 || distToPatrol < 1.1) {
          rt.patrolTimer = 2.6 + Math.random() * 3.2;
          const angle = Math.random() * Math.PI * 2;
          const step = 6 + Math.random() * patrolRadius;
          rt.targetX = entity.x + Math.cos(angle) * step;
          rt.targetZ = entity.z + Math.sin(angle) * step;
        }
        const dx = rt.targetX - entity.x;
        const dz = rt.targetZ - entity.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.25) {
          moveDx = dx / d;
          moveDz = dz / d;
          speed = patrolSpeed;
        }
      };

      const moveTowards = (tx: number, tz: number, spd: number, lateralAngleRad = 0) => {
        const dx = tx - entity.x;
        const dz = tz - entity.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.2) {
          const nx = dx / d;
          const nz = dz / d;
          if (lateralAngleRad !== 0) {
            const c = Math.cos(lateralAngleRad);
            const s = Math.sin(lateralAngleRad);
            moveDx = nx * c - nz * s;
            moveDz = nx * s + nz * c;
          } else {
            moveDx = nx;
            moveDz = nz;
          }
          speed = spd;
        }
      };

      const fleeFrom = (fx: number, fz: number, spd: number, curveAngle = 0) => {
        const dx = entity.x - fx;
        const dz = entity.z - fz;
        const d = Math.hypot(dx, dz) || 1;
        const nx = dx / d;
        const nz = dz / d;
        if (curveAngle !== 0) {
          const c = Math.cos(curveAngle);
          const s = Math.sin(curveAngle);
          moveDx = nx * c - nz * s;
          moveDz = nx * s + nz * c;
        } else {
          moveDx = nx;
          moveDz = nz;
        }
        speed = spd;
      };

      // ======================================================================
      // 12 IDENTIDADES ÚNICAS — CADA MONSTRO MUDA COMO VOCÊ ANDA, OLHA E LUTA
      // ======================================================================
      switch (kind) {
        // 1. MANNEQUIN — "NÃO TIRE O OLHO" (Weeping Angel)
        case 'mannequin': {
          if (anyPlayerLookingAtMe) {
            entity.state = 'stalk';
            speed = 0;
            canAttackTarget = null;
          } else if (nearestAny && nearestAnyDist <= cfg.sightRange) {
            entity.state = 'chase';
            moveTowards(nearestAny.x, nearestAny.z, cfg.chaseSpeed);
            canAttackTarget = nearestAny;
            canAttackDist = nearestAnyDist;
          } else {
            entity.state = 'patrol';
            speed = 0;
          }
          break;
        }

        // 2. くねくね (KUNEKUNE) — "NUNCA OLHE PARA ELE!" (Oposto do Manequim!)
        case 'kunekune': {
          const staredDirectly =
            lookingPlayer !== null && lookingDotMax > 0.76 && nearestVisibleDist <= 36;
          if (staredDirectly) {
            rt.stareSec += dtSec;
            if (rt.stareSec > 0.24 && rt.stareSec < 0.65) {
              emitHint(rt, lookingPlayer!, 'warning', 'visão turva — desvie o olhar', 12000);
            }
            if (rt.stareSec >= 0.65) {
              rt.rageUntil = now + 16000;
              rt.targetX = lookingPlayer!.x;
              rt.targetZ = lookingPlayer!.z;
              lookingPlayer!.stamina = Math.max(0, lookingPlayer!.stamina - 25);
            }
          } else {
            rt.stareSec = Math.max(0, rt.stareSec - dtSec * 0.65);
          }

          if (nearestVisible && nearestVisibleDist < 4.0) {
            rt.rageUntil = Math.max(rt.rageUntil, now + 10000);
          }

          if (now < rt.rageUntil && (nearestVisible || nearestAny)) {
            const target = nearestVisible ?? nearestAny!;
            entity.state = 'chase';
            const sway = Math.sin(rt.phaseTimer * 3.5) * 0.25;
            moveTowards(target.x, target.z, cfg.chaseSpeed, sway);
            canAttackTarget = target;
            canAttackDist = Math.hypot(target.x - entity.x, target.z - entity.z);
          } else {
            entity.state = staredDirectly ? 'windup' : 'stalk';
            speed = 0;
            canAttackTarget = null;
            if (nearestAny) {
              desiredYaw = Math.atan2(nearestAny.x - entity.x, nearestAny.z - entity.z);
            }
          }
          break;
        }

        // 3. BACTERIA — "CEGO: CAÇA APENAS PELO SOM!" (Andar devagar despista 100%!)
        case 'bacteria': {
          if (nearestAny && nearestAnyDist <= 3.2) {
            rt.targetX = nearestAny.x;
            rt.targetZ = nearestAny.z;
            rt.alertedUntil = now + 5000;
            rt.actionPhase = 'idle';
            canAttackTarget = nearestAny;
            canAttackDist = nearestAnyDist;
          }

          if (rt.actionPhase === 'windup') {
            entity.state = 'windup';
            desiredYaw = Math.atan2(rt.targetX - entity.x, rt.targetZ - entity.z);
            if (now >= rt.actionPhaseUntil) {
              rt.actionPhase = 'idle';
            }
          } else if (now < rt.alertedUntil) {
            const distNoise = Math.hypot(rt.targetX - entity.x, rt.targetZ - entity.z);
            if (distNoise > 1.35) {
              entity.state = 'chase';
              moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
            } else {
              rt.alertedUntil = 0;
              doStandardPatrol(12, cfg.patrolSpeed);
            }
          } else {
            doStandardPatrol(14, cfg.patrolSpeed);
          }
          break;
        }

        // 4. SMILER — "FOBIA DE LANTERNA" (Luz direta repele!)
        case 'smiler': {
          if (flashlightShiningPlayer) {
            entity.state = 'flee';
            fleeFrom(flashlightShiningPlayer.x, flashlightShiningPlayer.z, 6.4, 0.35 * rt.flankSign);
            desiredYaw = Math.atan2(
              flashlightShiningPlayer.x - entity.x,
              flashlightShiningPlayer.z - entity.z,
            );
            canAttackTarget = null;
          } else if (nearestVisible) {
            entity.state = 'chase';
            const blackoutMul = state.phase === 'blackout' ? 1.12 : 1.0;
            moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * blackoutMul);
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.8);
          } else {
            doStandardPatrol(12, cfg.patrolSpeed);
          }
          break;
        }

        // 5. THE LOCUST — "EMBOSCADA & BOTE EM LINHA RETA"
        case 'the_locust': {
          if (rt.locustPhase === 'lunge') {
            entity.state = 'lunge';
            moveDx = rt.chargeDirX;
            moveDz = rt.chargeDirZ;
            speed = cfg.chaseSpeed;
            desiredYaw = Math.atan2(rt.chargeDirX, rt.chargeDirZ);
            canAttackTarget = nearestAny;
            canAttackDist = nearestAnyDist;

            const probe = castRayGrid(map, entity.x, entity.z, rt.chargeDirX, rt.chargeDirZ, 1.25, 0.15);
            if (probe.hit) {
              rt.locustPhase = 'ambush';
              rt.stunnedUntil = now + 2400;
              entity.state = 'stunned';
              speed = 0;
            } else if (now >= rt.locustPhaseUntil) {
              rt.locustPhase = 'ambush';
              rt.stunnedUntil = now + 1000;
              entity.state = 'patrol';
              speed = 0;
            }
          } else if (rt.locustPhase === 'windup') {
            entity.state = 'windup';
            speed = 0;
            canAttackTarget = null;
            const aimTarget = nearestVisible ?? nearestAny;
            if (aimTarget) {
              const dx = aimTarget.x - entity.x;
              const dz = aimTarget.z - entity.z;
              const d = Math.hypot(dx, dz) || 1;
              rt.chargeDirX = dx / d;
              rt.chargeDirZ = dz / d;
              desiredYaw = Math.atan2(rt.chargeDirX, rt.chargeDirZ);
            }
            if (now >= rt.locustPhaseUntil) {
              rt.locustPhase = 'lunge';
              rt.locustPhaseUntil = now + 1150;
            }
          } else {
            if (nearestVisible && nearestVisibleDist <= 13.5) {
              rt.locustPhase = 'windup';
              rt.locustPhaseUntil = now + 850;
              entity.state = 'windup';
            } else if (now < rt.alertedUntil) {
              entity.state = 'patrol';
              moveTowards(rt.targetX, rt.targetZ, 3.8);
            } else {
              entity.state = 'stalk';
              speed = 0;
              if (nearestVisible) {
                desiredYaw = Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z);
              }
            }
          }
          break;
        }

        // 6. THE BOILED ONE — "TRANSMISSÃO PSÍQUICA EM LINHA DE VISÃO"
        case 'boiled_one': {
          if (nearestVisible) {
            const broadcasting = nearestVisibleDist <= 14.0;
            entity.state = broadcasting ? 'windup' : 'chase';
            moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);

            if (broadcasting) {
              const lookDot = playerLookDot(nearestVisible, entity.x, entity.z);
              const stareMul = lookDot > 0.5 ? 1.8 : 1.0;
              nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 24 * stareMul * dtSec);
              emitHint(
                rt,
                nearestVisible,
                'alert',
                'interferência craniana — quebre a linha de visão',
                18000,
              );
              if (now >= rt.specialCooldownUntil) {
                rt.specialCooldownUntil = now + 1450;
                const psychicDmg = lookDot > 0.55 ? 12 : 6;
                onDamagePlayer(nearestVisible, psychicDmg, 'boiled_one_broadcast');
              }
            }
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
          } else {
            doStandardPatrol(8, cfg.patrolSpeed);
          }
          break;
        }

        // 7. CAMHEAD — "SCANNER FURTIVO & ALARME DE CORREDOR"
        case 'camhead': {
          let spottedInCone: PlayerSchema | null = null;
          if (nearestVisible) {
            const dx = (nearestVisible.x - entity.x) / nearestVisibleDist;
            const dz = (nearestVisible.z - entity.z) / nearestVisibleDist;
            const camFwdX = Math.sin(entity.yaw);
            const camFwdZ = Math.cos(entity.yaw);
            const coneDot = camFwdX * dx + camFwdZ * dz;
            if (coneDot > 0.62 || nearestVisibleDist < 2.2 || now < rt.rageUntil) {
              spottedInCone = nearestVisible;
            }
          }

          if (rt.actionPhase === 'windup' && spottedInCone) {
            entity.state = 'windup';
            desiredYaw = Math.atan2(spottedInCone.x - entity.x, spottedInCone.z - entity.z);
            canAttackTarget = null;
            if (now >= rt.actionPhaseUntil) {
              rt.actionPhase = 'idle';
              rt.specialCooldownUntil = now + 6500;
              rt.rageUntil = now + 8500;
              this.alertInRadius(state, spottedInCone.x, spottedInCone.z, 42, now);
              emitHint(rt, spottedInCone, 'warning', 'alarme de corredor acionado', 16000);
            }
          } else if (spottedInCone) {
            if (now >= rt.specialCooldownUntil && now >= rt.rageUntil) {
              rt.actionPhase = 'windup';
              rt.actionPhaseUntil = now + 480;
              entity.state = 'windup';
              desiredYaw = Math.atan2(spottedInCone.x - entity.x, spottedInCone.z - entity.z);
              canAttackTarget = null;
            } else {
              entity.state = 'chase';
              moveTowards(spottedInCone.x, spottedInCone.z, cfg.chaseSpeed);
            }
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.82);
          } else {
            doStandardPatrol(12, cfg.patrolSpeed);
            entity.state = 'stalk';
            if (moveDx !== 0 || moveDz !== 0) {
              desiredYaw = Math.atan2(moveDx, moveDz) + Math.sin(rt.phaseTimer * 1.4) * 1.05;
            }
            canAttackTarget = null;
          }
          break;
        }

        // 8. WATCHER — "ESPIÃO DE ESQUINA COVARDE & MARCADOR"
        case 'watcher': {
          if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
            const threat = nearestVisible ?? nearestAny!;
            entity.state = 'flee';
            const hide = findCornerHideSpot(map, threat.x, threat.z, entity.x, entity.z, 12);
            if (hide) moveTowards(hide.x, hide.z, cfg.chaseSpeed * 1.15);
            else fleeFrom(threat.x, threat.z, cfg.chaseSpeed * 1.15, 0.35 * rt.flankSign);
            canAttackTarget = null;
          } else if (nearestVisible) {
            desiredYaw = Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z);
            if (now >= rt.specialCooldownUntil) {
              rt.specialCooldownUntil = now + 3400;
              this.alertInRadius(state, nearestVisible.x, nearestVisible.z, 55, now);
            }

            const targetWeak = nearestVisible.hp + nearestVisible.shield < 68;
            const backTurned = playerLookDot(nearestVisible, entity.x, entity.z) < 0.18;
            if ((targetWeak || backTurned) && nearestVisibleDist < 12) {
              entity.state = 'lunge';
              moveTowards(nearestVisible.x, nearestVisible.z, 9.0);
            } else if (nearestVisibleDist < 10.5) {
              entity.state = 'flee';
              const hide = findCornerHideSpot(map, nearestVisible.x, nearestVisible.z, entity.x, entity.z, 10);
              if (hide) moveTowards(hide.x, hide.z, cfg.chaseSpeed * 0.95);
              else fleeFrom(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.95, 0.45 * rt.flankSign);
            } else {
              // Espreita em esquinas a 11–18m vigiando silenciosamente!
              entity.state = 'stalk';
              if (now >= rt.peekRetargetAt) {
                rt.peekRetargetAt = now + 2600;
                const spot = findCornerPeekSpot(map, nearestVisible.x, nearestVisible.z, entity.x, entity.z, 11, 18);
                if (spot) {
                  rt.peekX = spot.x;
                  rt.peekZ = spot.z;
                }
              }
              if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.2) {
                moveTowards(rt.peekX, rt.peekZ, cfg.chaseSpeed * 0.72);
              }
            }
          } else {
            doStandardPatrol(14, cfg.patrolSpeed);
          }
          break;
        }

        // 9. PARTYGOER — "IMPOSTOR PACIENTE & EMBOSCADA DE BANDO"
        case 'partygoer': {
          if (rt.actionPhase === 'windup') {
            entity.state = 'windup';
            canAttackTarget = null;
            if (nearestVisible) {
              desiredYaw = Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z);
            }
            if (now >= rt.actionPhaseUntil) {
              rt.actionPhase = 'idle';
              rt.rageUntil = now + 11000;
            }
          } else if (nearestVisible) {
            const lookDot = playerLookDot(nearestVisible, entity.x, entity.z);
            const playerTurnedBack = lookDot < 0.25;
            const tooClose = nearestVisibleDist <= 7.0;

            if (now < rt.rageUntil || playerTurnedBack || tooClose) {
              if (now >= rt.rageUntil) {
                rt.actionPhase = 'windup';
                rt.actionPhaseUntil = now + 380;
                entity.state = 'windup';
                canAttackTarget = null;
                this.alertInRadius(state, nearestVisible.x, nearestVisible.z, 48, now, 'partygoer');
              } else {
                entity.state = 'chase';
                moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
              }
            } else {
              // Enquanto observado, anda casualmente tentando contornar para trás do ombro ou para se esconder numa esquina
              entity.state = 'stalk';
              if (lookDot > 0.85 && nearestVisibleDist > 9.0) {
                // Para estranhamente e acena/observa quando você mira reto nele!
                desiredYaw = Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z);
              } else {
                moveTowards(nearestVisible.x, nearestVisible.z, cfg.patrolSpeed * 0.95, 1.25 * rt.flankSign);
              }
              canAttackTarget = null;
            }
          } else if (now < rt.alertedUntil || now < rt.rageUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.92);
          } else {
            doStandardPatrol(11, cfg.patrolSpeed);
          }
          break;
        }

        // 10. INVERTED CRAWLER — "GUERRILHEIRO DE ESQUINA" (Morde -> some atrás da parede!)
        case 'inverted_crawler': {
          if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
            const threat = nearestVisible ?? nearestAny!;
            entity.state = 'flee';
            if (now >= rt.peekRetargetAt) {
              rt.peekRetargetAt = now + 900;
              const hide = findCornerHideSpot(map, threat.x, threat.z, entity.x, entity.z, 12);
              if (hide) {
                rt.peekX = hide.x;
                rt.peekZ = hide.z;
              } else {
                rt.peekX = entity.x + (entity.x - threat.x);
                rt.peekZ = entity.z + (entity.z - threat.z);
              }
            }
            moveTowards(rt.peekX, rt.peekZ, 10.6);
            canAttackTarget = null;
          } else if (nearestVisible) {
            entity.state = nearestVisibleDist <= 5.5 ? 'lunge' : 'chase';
            const weave = Math.sin(rt.phaseTimer * 7.2) * 0.68;
            moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, weave);
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.9);
          } else {
            doStandardPatrol(10, cfg.patrolSpeed);
          }
          break;
        }

        // 11. SHADOW CROWD — "INTERCEPTADORES PREDITIVOS"
        case 'shadow_crowd': {
          if (nearestVisible) {
            const sensory = getPlayerSensory(nearestVisible.id);
            const playerSpeed = Math.hypot(sensory.vx, sensory.vz);
            if (nearestVisibleDist > 4.2 && playerSpeed > 1.2) {
              entity.state = 'chase';
              const leadSec = Math.min(1.15, nearestVisibleDist / 9.5);
              const interceptX = nearestVisible.x + sensory.vx * leadSec;
              const interceptZ = nearestVisible.z + sensory.vz * leadSec;
              moveTowards(interceptX, interceptZ, cfg.chaseSpeed * 1.05, 0.25 * rt.flankSign);
            } else {
              entity.state = nearestVisibleDist <= 5.2 ? 'lunge' : 'chase';
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
            }
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.92);
          } else {
            doStandardPatrol(12, cfg.patrolSpeed);
          }
          break;
        }

        // 12. GLITCH PHANTOM — "TELEPORTE RITMADO VHS"
        case 'glitch_phantom': {
          if (nearestVisible) {
            if (now < rt.glitchBurstUntil) {
              entity.state = 'lunge';
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 1.1);
            } else {
              entity.state = 'windup';
              rt.glitchChargeSec += dtSec;
              moveTowards(nearestVisible.x, nearestVisible.z, 1.15);
              if (rt.glitchChargeSec >= 1.6) {
                rt.glitchChargeSec = 0;
                rt.glitchBurstUntil = now + 850;
                const dx = (nearestVisible.x - entity.x) / Math.max(0.1, nearestVisibleDist);
                const dz = (nearestVisible.z - entity.z) / Math.max(0.1, nearestVisibleDist);
                const sideX = -dz * rt.flankSign;
                const sideZ = dx * rt.flankSign;
                rt.flankSign *= -1;
                const jumpDist = Math.min(6.5, Math.max(2.5, nearestVisibleDist - 1.9));
                const blinkPos = resolveCircleGridCollision(
                  map,
                  entity.x + dx * jumpDist + sideX * 2.1,
                  entity.z + dz * jumpDist + sideZ * 2.1,
                  0.45,
                );
                entity.x = blinkPos.x;
                entity.z = blinkPos.z;
              }
            }
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            rt.glitchChargeSec = 0;
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.9);
          } else {
            rt.glitchChargeSec = 0;
            doStandardPatrol(11, cfg.patrolSpeed);
          }
          break;
        }

        default: {
          runExtraEntityBehavior({
            entity,
            kind,
            cfg,
            rt,
            map,
            dtSec,
            now,
            nearestVisible,
            nearestVisibleDist,
            nearestAny,
            nearestAnyDist,
            anyPlayerLookingAtMe,
            lookingPlayer,
            lookingDotMax,
            getPlayerSensory,
            hasLos: (ax, az, bx, bz) => this.hasLineOfSight(map, ax, az, bx, bz),
            moveTowards,
            fleeFrom,
            doStandardPatrol,
            emitHint: (p, t, m, cd) => emitHint(rt, p, t, m, cd),
            onDamagePlayer,
            setAttackTarget: (t, d) => {
              canAttackTarget = t;
              canAttackDist = d;
            },
            setDesiredYaw: (y) => {
              desiredYaw = y;
            },
            setIgnoreWalls: (ign) => {
              ignoreWalls = ign;
            },
            alertNearby: (ax, az, radius, onlyKind) => {
              this.alertInRadius(state, ax, az, radius, now, onlyKind);
            },
            triggerAttackAnim: (durationMs = 540) => {
              rt.attackAnimUntil = Math.max(rt.attackAnimUntil, now + durationMs);
            },
          });
          break;
        }
      }

      // Ataque corpo a corpo (sempre exige linha de visão real!)
      if (
        canAttackTarget &&
        canAttackDist <= cfg.attackRange &&
        now >= rt.attackCooldownUntil &&
        this.hasLineOfSight(map, entity.x, entity.z, canAttackTarget.x, canAttackTarget.z)
      ) {
        rt.attackCooldownUntil = now + 1150;
        rt.attackAnimUntil = now + 540;
        onDamagePlayer(canAttackTarget, cfg.damage, kind);
        // Inverted Crawler foge imediatamente após acertar uma mordida (hit-and-run!)
        if (kind === 'inverted_crawler') {
          rt.fleeUntil = now + 3400;
          rt.flankSign *= -1;
        }
        // Watcher foge imediatamente após um bote oportunista!
        if (kind === 'watcher') {
          rt.fleeUntil = now + 3000;
        }
        // The Rake recua brevemente após um ataque hit-and-run
        if (kind === 'the_rake') {
          rt.fleeUntil = now + 1800;
          rt.flankSign *= -1;
        }
        // Locust encerra o bote após atingir o alvo
        if (kind === 'the_locust' && rt.locustPhase === 'lunge') {
          rt.locustPhase = 'ambush';
          rt.stunnedUntil = now + 950;
        }
      }

      // Sobrepõe estado visual para 'attack' durante o golpe (exceto se atordoado ou submerso)
      if (now < rt.attackAnimUntil && entity.state !== 'stunned' && entity.state !== 'submerged') {
        entity.state = 'attack';
      }

      // Aplicar deslocamento com colisão no grid (SCP-106 pode atravessar paredes!)
      if (speed > 0.01 && (moveDx !== 0 || moveDz !== 0)) {
        const len = Math.hypot(moveDx, moveDz) || 1;
        const nx = moveDx / len;
        const nz = moveDz / len;
        entity.yaw = desiredYaw ?? Math.atan2(nx, nz);

        if (ignoreWalls) {
          const maxBound = map.size * map.cellSize - 2;
          entity.x = Math.max(2, Math.min(maxBound, entity.x + nx * speed * dtSec));
          entity.z = Math.max(2, Math.min(maxBound, entity.z + nz * speed * dtSec));
        } else {
          const next = resolveCircleGridCollision(
            map,
            entity.x + nx * speed * dtSec,
            entity.z + nz * speed * dtSec,
            0.45,
          );
          if (Math.hypot(next.x - entity.x, next.z - entity.z) < 0.01 && entity.state === 'patrol') {
            rt.patrolTimer = 0;
          }
          entity.x = next.x;
          entity.z = next.z;
        }
      } else if (desiredYaw !== null) {
        entity.yaw = desiredYaw;
      }
    });
  }
}
