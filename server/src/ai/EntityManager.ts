import {
  castRayGrid,
  resolveCircleGridCollision,
  type BackroomsMap,
  type EntityKind,
} from '@spritebreach/shared';
import { EntitySchema, PlayerSchema, RaidState } from '../schema/RaidState.js';

export interface PlayerSensoryInfo {
  flashlightOn: boolean;
  vx: number;
  vz: number;
  isSprinting: boolean;
  isSliding: boolean;
}

interface EntityRuntime {
  stunnedUntil: number;
  alertedUntil: number;
  targetX: number;
  targetZ: number;
  attackCooldownUntil: number;
  patrolTimer: number;
  // Campos dedicados às 12 IAs com mecânicas únicas:
  stareSec: number; // Kunekune: acúmulo de contato visual
  rageUntil: number; // Kunekune / Partygoer / CamHead janela de fúria
  phaseTimer: number; // Temporizador genérico de ciclo (CamHead scan, Glitch charge, Crawler weave)
  specialCooldownUntil: number; // Cooldown de habilidade especial (ping Watcher, pulso Boiled, alarme CamHead)
  flankSign: number; // +1 ou -1
  homeX: number;
  homeZ: number;
  // Estados específicos das novas identidades táticas:
  chargeDirX: number; // Locust: direção travada do bote em linha reta
  chargeDirZ: number;
  locustPhase: 'ambush' | 'windup' | 'lunge';
  locustPhaseUntil: number;
  fleeUntil: number; // Watcher / Inverted Crawler / Smiler janela de recuo
  damageAccum: number; // Inverted Crawler: acumulador de dano para fuga tática
  glitchChargeSec: number; // Glitch Phantom: progresso do carregamento de teleporte (0..1.6s)
  glitchBurstUntil: number; // Glitch Phantom: janela de ataque pós-teleporte
  lastHintByPlayer: Map<string, number>; // Rate-limit de avisos táticos por jogador
}

const ENTITY_CONFIG: Record<
  EntityKind,
  {
    patrolSpeed: number;
    chaseSpeed: number;
    sightRange: number;
    damage: number;
    maxHp: number;
    attackRange: number;
  }
> = {
  // 1. Bacteria: CEGO — caça apenas por som em disparadas ferozes até o último barulho!
  bacteria: { patrolSpeed: 2.2, chaseSpeed: 9.4, sightRange: 3.2, damage: 26, maxHp: 150, attackRange: 2.0 },
  // 2. CamHead: Drone de vigilância com cone laser frontal; 2.5x dano furtivo pelas costas!
  camhead: { patrolSpeed: 2.3, chaseSpeed: 6.4, sightRange: 26, damage: 22, maxHp: 140, attackRange: 1.95 },
  // 3. Watcher: Olheiro covarde — mantém distância, foge se atacado e marca sua posição!
  watcher: { patrolSpeed: 2.4, chaseSpeed: 7.4, sightRange: 30, damage: 20, maxHp: 130, attackRange: 2.1 },
  // 4. Mannequin: Weeping Angel — congela 100% ao ser olhado, corre a 11.5 m/s pelas costas!
  mannequin: { patrolSpeed: 0.0, chaseSpeed: 11.5, sightRange: 28, damage: 28, maxHp: 135, attackRange: 1.95 },
  // 5. Partygoer: Impostor paciente — finge calma sob olhar, entra em frenesi pelas costas/em bando!
  partygoer: { patrolSpeed: 2.2, chaseSpeed: 8.6, sightRange: 24, damage: 26, maxHp: 170, attackRange: 2.1 },
  // 6. Smiler: Fotofóbico — lanterna acesa repele; no escuro/sem foco avança brutalmente!
  smiler: { patrolSpeed: 2.5, chaseSpeed: 9.8, sightRange: 25, damage: 36, maxHp: 165, attackRange: 2.1 },
  // 7. Glitch Phantom: Teleporte ritmado VHS (1.6s carga interrompível por tiros -> blink 6.5m!)
  glitch_phantom: { patrolSpeed: 2.6, chaseSpeed: 7.8, sightRange: 24, damage: 25, maxHp: 145, attackRange: 2.15 },
  // 8. The Locust: Emboscador com bote telegrafado em linha reta (14.5 m/s) que bate na parede e se atordoa!
  the_locust: { patrolSpeed: 0.0, chaseSpeed: 14.5, sightRange: 16, damage: 32, maxHp: 165, attackRange: 2.2 },
  // 9. Shadow Crowd: Interceptador preditivo — corta sua rota 6.5m à frente da sua velocidade!
  shadow_crowd: { patrolSpeed: 2.4, chaseSpeed: 7.4, sightRange: 24, damage: 23, maxHp: 145, attackRange: 2.0 },
  // 10. Inverted Crawler: Guerrilheiro em zigue-zague que foge pelas esquinas ao morder ou levar dano!
  inverted_crawler: { patrolSpeed: 2.8, chaseSpeed: 8.4, sightRange: 20, damage: 24, maxHp: 130, attackRange: 1.95 },
  // 11. Boiled One: Chefe lento (3.2 m/s) com transmissão psíquica mortal em linha de visão (14m)!
  boiled_one: { patrolSpeed: 1.4, chaseSpeed: 3.2, sightRange: 28, damage: 32, maxHp: 260, attackRange: 2.25 },
  // 12. Kunekune: Cognitohazard anti-olhar — inofensivo se você NÃO olhar, caçada furiosa se encarar!
  kunekune: { patrolSpeed: 0.0, chaseSpeed: 7.8, sightRange: 36, damage: 30, maxHp: 185, attackRange: 2.2 },
};

/** Produto escalar entre a direção de visão do jogador (frente = -sin, -cos) e a direção até a entidade. */
function playerLookDot(player: PlayerSchema, ex: number, ez: number): number {
  const dx = ex - player.x;
  const dz = ez - player.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.001) return 1;
  const fwdX = -Math.sin(player.yaw);
  const fwdZ = -Math.cos(player.yaw);
  return (fwdX * dx + fwdZ * dz) / dist;
}

export class EntityManager {
  private runtime = new Map<string, EntityRuntime>();

  spawnFromMap(state: RaidState, map: BackroomsMap): void {
    map.entitySpawns.forEach((sp, index) => {
      const entity = new EntitySchema();
      entity.id = `ent_${index + 1}`;
      entity.kind = sp.kind;
      entity.x = sp.x;
      entity.z = sp.z;
      entity.yaw = Math.random() * Math.PI * 2;
      entity.state = 'patrol';
      entity.hp = ENTITY_CONFIG[sp.kind].maxHp;
      state.entities.set(entity.id, entity);

      this.runtime.set(entity.id, {
        stunnedUntil: 0,
        alertedUntil: 0,
        targetX: sp.x,
        targetZ: sp.z,
        attackCooldownUntil: 0,
        patrolTimer: 1.5 + Math.random() * 2.5,
        stareSec: 0,
        rageUntil: 0,
        phaseTimer: Math.random() * 3,
        specialCooldownUntil: 0,
        flankSign: index % 2 === 0 ? 1 : -1,
        homeX: sp.x,
        homeZ: sp.z,
        chargeDirX: 0,
        chargeDirZ: 1,
        locustPhase: 'ambush',
        locustPhaseUntil: 0,
        fleeUntil: 0,
        damageAccum: 0,
        glitchChargeSec: 0,
        glitchBurstUntil: 0,
        lastHintByPlayer: new Map(),
      });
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
      // Passos/slide só alertam o Bacteria (predador acústico cego)!
      if (isFootstepNoise && entity.kind !== 'bacteria') return;

      const effectiveRadius = entity.kind === 'bacteria' ? radius * 1.65 : radius;
      const dist = Math.hypot(entity.x - x, entity.z - z);
      if (dist <= effectiveRadius) {
        rt.targetX = x;
        rt.targetZ = z;
        rt.alertedUntil = Math.max(
          rt.alertedUntil,
          now + (entity.kind === 'bacteria' ? 7500 : 7000),
        );
        if (entity.kind === 'partygoer') {
          rt.rageUntil = Math.max(rt.rageUntil, now + 10000);
        }
        entity.state = 'chase';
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
        // Ataque furtivo pelas costas do CamHead causa 2.5x de dano crítico!
        const dist = Math.hypot(shooter.x - entity.x, shooter.z - entity.z) || 1;
        const toShooterX = (shooter.x - entity.x) / dist;
        const toShooterZ = (shooter.z - entity.z) / dist;
        const camFwdX = Math.sin(entity.yaw);
        const camFwdZ = Math.cos(entity.yaw);
        if (camFwdX * toShooterX + camFwdZ * toShooterZ < -0.22) {
          finalDamage = Math.round(rawDamage * 2.5);
          toast = { type: 'info', message: '⚡ CRÍTICO FURTIVO pelas costas do CamHead (2.5x)!' };
        }
        rt.targetX = shooter.x;
        rt.targetZ = shooter.z;
        rt.alertedUntil = now + 7000;
        break;
      }

      case 'watcher': {
        // Atirar no Watcher quebra sua vigilância e o faz fugir em pânico!
        rt.fleeUntil = now + 3800;
        rt.specialCooldownUntil = Math.max(rt.specialCooldownUntil, now + 4500);
        toast = { type: 'info', message: '👁️ Watcher recuou em pânico — marcação interrompida!' };
        break;
      }

      case 'inverted_crawler': {
        // Guerrilheiro: após levar >= 32 de dano, dispara em fuga pelas esquinas!
        rt.damageAccum += rawDamage;
        if (rt.damageAccum >= 32 && now >= rt.fleeUntil) {
          rt.damageAccum = 0;
          rt.fleeUntil = now + 3600;
          rt.flankSign *= -1;
          toast = { type: 'warning', message: '🕷️ Inverted Crawler recuou pelas esquinas — cuidado com o flanco!' };
        }
        break;
      }

      case 'glitch_phantom': {
        // Atirar durante o carregamento VHS cancela o teleporte e micro-atordoa!
        if (rt.glitchChargeSec > 0.25 && now >= rt.glitchBurstUntil) {
          rt.glitchChargeSec = 0;
          rt.stunnedUntil = Math.max(rt.stunnedUntil, now + 850);
          entity.state = 'stunned';
          toast = { type: 'info', message: '📼 Teleporte do Glitch Phantom CANCELADO!' };
        }
        break;
      }

      case 'the_locust': {
        // Se estava atordoado após bater na parede, recebe 1.6x dano vulnerável!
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
        // Atirar muito de perto no Boiled One dispara eco psíquico de stamina!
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
        rt.glitchChargeSec = 0;
        entity.state = 'stunned';
        stunnedCount++;
      }
    });
    return stunnedCount;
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
      if (p.alive && !p.extracted) alivePlayers.push(p);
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
            entity.state = 'patrol';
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
            if (rt.stareSec > 0.18 && rt.stareSec < 0.65) {
              emitHint(rt, lookingPlayer!, 'warning', '⚠️ DESVIE O OLHAR DO KUNEKUNE!', 4000);
            }
            if (rt.stareSec >= 0.65) {
              rt.rageUntil = now + 16000;
              rt.targetX = lookingPlayer!.x;
              rt.targetZ = lookingPlayer!.z;
              lookingPlayer!.stamina = Math.max(0, lookingPlayer!.stamina - 25);
              emitHint(rt, lookingPlayer!, 'alert', '🌀 VOCÊ OLHOU PARA O KUNEKUNE — FUJA!', 9000);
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
            // Totalmente inofensivo se você navegar sem olhar diretamente para ele!
            entity.state = 'patrol';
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
          // Só percebe alguém visualmente se encostar nele (< 3.2m)
          if (nearestAny && nearestAnyDist <= 3.2) {
            rt.targetX = nearestAny.x;
            rt.targetZ = nearestAny.z;
            rt.alertedUntil = now + 5000;
            canAttackTarget = nearestAny;
            canAttackDist = nearestAnyDist;
          }

          if (now < rt.alertedUntil) {
            const distNoise = Math.hypot(rt.targetX - entity.x, rt.targetZ - entity.z);
            if (distNoise > 1.35) {
              entity.state = 'chase';
              moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
              if (nearestAny && nearestAnyDist < 22) {
                emitHint(
                  rt,
                  nearestAny,
                  'warning',
                  '🔇 BACTERIA ouviu seu barulho! Pare de correr/atirar e ande em silêncio.',
                  9500,
                );
              }
            } else {
              // Chegou ao ponto do som e não encontrou ninguém -> perdeu o rastro!
              rt.alertedUntil = 0;
              doStandardPatrol(12, cfg.patrolSpeed);
            }
          } else {
            doStandardPatrol(14, cfg.patrolSpeed);
          }
          break;
        }

        // 4. SMILER — "FOBIA DE LANTERNA" (Aponte a lanterna [L] para fazê-lo recuar!)
        case 'smiler': {
          if (flashlightShiningPlayer) {
            // Luz direta queima e repele o Smiler para longe!
            entity.state = 'patrol';
            fleeFrom(flashlightShiningPlayer.x, flashlightShiningPlayer.z, 6.4, 0.35 * rt.flankSign);
            desiredYaw = Math.atan2(
              flashlightShiningPlayer.x - entity.x,
              flashlightShiningPlayer.z - entity.z,
            );
            canAttackTarget = null; // Não consegue atacar sob o feixe da lanterna!
            emitHint(
              rt,
              flashlightShiningPlayer,
              'info',
              '🔦 O Smiler recua da sua lanterna — mantenha o foco nele!',
              10000,
            );
          } else if (nearestVisible) {
            // Sem lanterna apontada (ou no Apagão): investida avassaladora nas trevas!
            entity.state = 'chase';
            const blackoutMul = state.phase === 'blackout' ? 1.12 : 1.0;
            moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * blackoutMul);
            emitHint(
              rt,
              nearestVisible,
              'alert',
              '😁 SMILER atacando no escuro! Aponte a LANTERNA [L] direto nele!',
              9000,
            );
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.8);
          } else {
            doStandardPatrol(12, cfg.patrolSpeed);
          }
          break;
        }

        // 5. THE LOCUST — "EMBOSCADA & BOTE EM LINHA RETA" (Desvie com Slide [C] para ele bater na parede!)
        case 'the_locust': {
          if (rt.locustPhase === 'lunge') {
            entity.state = 'chase';
            moveDx = rt.chargeDirX;
            moveDz = rt.chargeDirZ;
            speed = cfg.chaseSpeed; // 14.5 m/s em linha reta!
            desiredYaw = Math.atan2(rt.chargeDirX, rt.chargeDirZ);
            canAttackTarget = nearestAny;
            canAttackDist = nearestAnyDist;

            // Testa se vai colidir na parede à frente durante o bote!
            const probe = castRayGrid(map, entity.x, entity.z, rt.chargeDirX, rt.chargeDirZ, 1.25, 0.15);
            if (probe.hit) {
              // BATEU NA PAREDE -> AUTO-ATORDOADO POR 2.4s (vulnerável a 1.6x dano!)
              rt.locustPhase = 'ambush';
              rt.stunnedUntil = now + 2400;
              entity.state = 'stunned';
              speed = 0;
              if (nearestAny && nearestAnyDist < 22) {
                emitHint(
                  rt,
                  nearestAny,
                  'info',
                  '💥 LOCUST colidiu na parede e ficou ATORDOADO (1.6x dano)!',
                  4000,
                );
              }
            } else if (now >= rt.locustPhaseUntil) {
              // Fim do bote -> pausa curta de recuperação
              rt.locustPhase = 'ambush';
              rt.stunnedUntil = now + 1000;
              entity.state = 'patrol';
              speed = 0;
            }
          } else if (rt.locustPhase === 'windup') {
            // 0.85s de aviso antes do bote (desdobra-se e mira!)
            entity.state = 'chase';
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
            // Emboscada imóvel nas sombras até o jogador entrar em 13.5m
            if (nearestVisible && nearestVisibleDist <= 13.5) {
              rt.locustPhase = 'windup';
              rt.locustPhaseUntil = now + 850;
              entity.state = 'chase';
              emitHint(
                rt,
                nearestVisible,
                'alert',
                '🦗 LOCUST preparando BOTE! Use SLIDE [C] para o lado!',
                5000,
              );
            } else if (now < rt.alertedUntil) {
              entity.state = 'patrol';
              moveTowards(rt.targetX, rt.targetZ, 3.8);
            } else {
              entity.state = 'patrol';
              speed = 0;
              if (nearestVisible) {
                desiredYaw = Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z);
              }
            }
          }
          break;
        }

        // 6. THE BOILED ONE — "TRANSMISSÃO PSÍQUICA EM LINHA DE VISÃO" (Use cobertura!)
        case 'boiled_one': {
          if (nearestVisible) {
            entity.state = 'chase';
            moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);

            // Qualquer jogador em 14m com linha de visão direta sofre a Transmissão Psíquica!
            if (nearestVisibleDist <= 14.0) {
              const lookDot = playerLookDot(nearestVisible, entity.x, entity.z);
              const stareMul = lookDot > 0.5 ? 1.8 : 1.0;
              nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 24 * stareMul * dtSec);
              emitHint(
                rt,
                nearestVisible,
                'alert',
                '🧠 BOILED ONE transmitindo! Quebre a linha de visão atrás de paredes!',
                8000,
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

        // 7. CAMHEAD — "SCANNER FURTIVO & ALARME GLOBAL" (Passe fora do cone ou acerte pelas costas!)
        case 'camhead': {
          let spottedInCone: PlayerSchema | null = null;
          if (nearestVisible) {
            const dx = (nearestVisible.x - entity.x) / nearestVisibleDist;
            const dz = (nearestVisible.z - entity.z) / nearestVisibleDist;
            const camFwdX = Math.sin(entity.yaw);
            const camFwdZ = Math.cos(entity.yaw);
            const coneDot = camFwdX * dx + camFwdZ * dz;
            // Cone frontal de ~52° (ou colisão imediata < 2.2m)
            if (coneDot > 0.62 || nearestVisibleDist < 2.2 || now < rt.rageUntil) {
              spottedInCone = nearestVisible;
            }
          }

          if (spottedInCone) {
            entity.state = 'chase';
            if (now >= rt.specialCooldownUntil) {
              rt.specialCooldownUntil = now + 6500;
              rt.rageUntil = now + 8500;
              // Dispara alarme sonoro global (42m) alertando monstros próximos!
              this.alertInRadius(state, spottedInCone.x, spottedInCone.z, 42, now);
              emitHint(
                rt,
                spottedInCone,
                'alert',
                '📹 CAMHEAD te detectou e disparou o ALARME! Atire pelas costas (2.5x)!',
                9000,
              );
            }
            moveTowards(spottedInCone.x, spottedInCone.z, cfg.chaseSpeed);
          } else if (now < rt.alertedUntil) {
            entity.state = 'chase';
            moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.82);
          } else {
            // Patrulha mecânica com varredura previsível esquerda-direita
            doStandardPatrol(12, cfg.patrolSpeed);
            if (moveDx !== 0 || moveDz !== 0) {
              desiredYaw = Math.atan2(moveDx, moveDz) + Math.sin(rt.phaseTimer * 1.4) * 1.05;
            }
            canAttackTarget = null;
          }
          break;
        }

        // 8. WATCHER — "OLHEIRO COVARDE & MARCADOR" (Foge se você avançar, mas chama monstros!)
        case 'watcher': {
          if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
            const threat = nearestVisible ?? nearestAny!;
            entity.state = 'patrol';
            fleeFrom(threat.x, threat.z, cfg.chaseSpeed * 1.15, 0.35 * rt.flankSign);
            canAttackTarget = null;
          } else if (nearestVisible) {
            entity.state = 'chase';
            desiredYaw = Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z);

            // Ping contínuo a cada 3.2s chamando monstros num raio enorme (55m)!
            if (now >= rt.specialCooldownUntil) {
              rt.specialCooldownUntil = now + 3200;
              this.alertInRadius(state, nearestVisible.x, nearestVisible.z, 55, now);
              emitHint(
                rt,
                nearestVisible,
                'warning',
                '👁️ WATCHER marcou sua posição para monstros próximos! Atire para espantá-lo!',
                9500,
              );
            }

            const targetWeak = nearestVisible.hp + nearestVisible.shield < 70;
            const backTurned = playerLookDot(nearestVisible, entity.x, entity.z) < 0.2;
            if ((targetWeak || backTurned) && nearestVisibleDist < 13) {
              // Bote oportunista rápido apenas se você estiver fraco ou de costas!
              moveTowards(nearestVisible.x, nearestVisible.z, 9.0);
            } else if (nearestVisibleDist < 9.5) {
              // Mantém distância recuando covardemente quando você se aproxima!
              fleeFrom(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.95, 0.45 * rt.flankSign);
            } else if (nearestVisibleDist > 15.0) {
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.85);
            } else {
              // Orbita em vigilância mantendo 10–14m de distância
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.72, Math.PI * 0.48 * rt.flankSign);
            }
          } else {
            doStandardPatrol(14, cfg.patrolSpeed);
          }
          break;
        }

        // 9. PARTYGOER — "IMPOSTOR PACIENTE & EMBOSCADA DE BANDO" (Nunca dê as costas!)
        case 'partygoer': {
          if (nearestVisible) {
            const lookDot = playerLookDot(nearestVisible, entity.x, entity.z);
            const playerTurnedBack = lookDot < 0.25;
            const tooClose = nearestVisibleDist <= 7.5;

            if (now < rt.rageUntil || playerTurnedBack || tooClose) {
              if (now >= rt.rageUntil) {
                rt.rageUntil = now + 11000;
                this.alertInRadius(state, nearestVisible.x, nearestVisible.z, 48, now, 'partygoer');
                emitHint(
                  rt,
                  nearestVisible,
                  'alert',
                  '🎈 PARTYGOER revelou-se e chamou os outros (=))!',
                  8500,
                );
              }
              entity.state = 'chase';
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
            } else {
              // Finge ser inofensivo caminhando de lado/devagar enquanto você o observa!
              entity.state = 'patrol';
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.patrolSpeed * 0.95, 1.25 * rt.flankSign);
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

        // 10. INVERTED CRAWLER — "GUERRILHEIRO HIT-AND-RUN" (Morde ou leva dano -> foge pelas esquinas!)
        case 'inverted_crawler': {
          if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
            const threat = nearestVisible ?? nearestAny!;
            entity.state = 'chase';
            // Corre rápido em arco lateral para quebrar visão numa esquina!
            fleeFrom(threat.x, threat.z, 10.4, 0.72 * rt.flankSign);
            canAttackTarget = null;
          } else if (nearestVisible) {
            entity.state = 'chase';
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

        // 11. SHADOW CROWD — "INTERCEPTADORES PREDITIVOS" (Cortam sua rota de fuga!)
        case 'shadow_crowd': {
          if (nearestVisible) {
            entity.state = 'chase';
            const sensory = getPlayerSensory(nearestVisible.id);
            const playerSpeed = Math.hypot(sensory.vx, sensory.vz);
            if (nearestVisibleDist > 4.2 && playerSpeed > 1.2) {
              // Prevê onde você estará e corre para cortar o caminho à frente!
              const leadSec = Math.min(1.15, nearestVisibleDist / 9.5);
              const interceptX = nearestVisible.x + sensory.vx * leadSec;
              const interceptZ = nearestVisible.z + sensory.vz * leadSec;
              moveTowards(interceptX, interceptZ, cfg.chaseSpeed * 1.05, 0.25 * rt.flankSign);
              emitHint(
                rt,
                nearestVisible,
                'warning',
                '👥 SHADOW CROWD tentando cercar sua rota — mude de direção bruscamente!',
                10000,
              );
            } else {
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

        // 12. GLITCH PHANTOM — "TELEPORTE RITMADO VHS" (Congela 1.6s -> atire para cancelar -> Blink 6.5m!)
        case 'glitch_phantom': {
          if (nearestVisible) {
            entity.state = 'chase';
            if (now < rt.glitchBurstUntil) {
              // Investida rápida logo após aparecer do blink!
              moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 1.1);
            } else {
              // Fase de carregamento estático (1.6s quase parado — janela para atirar e cancelar!)
              rt.glitchChargeSec += dtSec;
              moveTowards(nearestVisible.x, nearestVisible.z, 1.15);
              if (rt.glitchChargeSec > 0.45 && rt.glitchChargeSec < 0.7) {
                emitHint(
                  rt,
                  nearestVisible,
                  'warning',
                  '📼 GLITCH PHANTOM carregando teleporte — ATIRE para cancelar!',
                  9000,
                );
              }
              if (rt.glitchChargeSec >= 1.6) {
                rt.glitchChargeSec = 0;
                rt.glitchBurstUntil = now + 850;
                // Teleporta ~6.5m tentando flanquear/surgir ao lado ou atrás do jogador!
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
      }

      // Ataque corpo a corpo (sempre exige linha de visão real!)
      if (
        canAttackTarget &&
        canAttackDist <= cfg.attackRange &&
        now >= rt.attackCooldownUntil &&
        this.hasLineOfSight(map, entity.x, entity.z, canAttackTarget.x, canAttackTarget.z)
      ) {
        rt.attackCooldownUntil = now + 1150;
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
        // Locust encerra o bote após atingir o alvo
        if (kind === 'the_locust' && rt.locustPhase === 'lunge') {
          rt.locustPhase = 'ambush';
          rt.stunnedUntil = now + 950;
        }
      }

      // Aplicar deslocamento com colisão no grid
      if (speed > 0.01 && (moveDx !== 0 || moveDz !== 0)) {
        const len = Math.hypot(moveDx, moveDz) || 1;
        const nx = moveDx / len;
        const nz = moveDz / len;
        entity.yaw = desiredYaw ?? Math.atan2(nx, nz);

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
      } else if (desiredYaw !== null) {
        entity.yaw = desiredYaw;
      }
    });
  }
}
