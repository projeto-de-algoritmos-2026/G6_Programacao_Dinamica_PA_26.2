import {
  castRayGrid,
  resolveCircleGridCollision,
  type BackroomsMap,
  type EntityKind,
} from '@spritebreach/shared';
import type { EntitySchema, PlayerSchema } from '../schema/RaidState.js';
import { findCornerHideSpot, findCornerPeekSpot } from './aiSpatialTactics.js';
import { runNewEntityBehavior } from './entityNewBehaviors.js';
import {
  playerLookDot,
  type EntityRuntime,
  type EntityStatsConfig,
  type PlayerSensoryInfo,
} from './entityRegistry.js';

export interface BehaviorStepContext {
  entity: EntitySchema;
  kind: EntityKind;
  cfg: EntityStatsConfig;
  rt: EntityRuntime;
  map: BackroomsMap;
  dtSec: number;
  now: number;
  nearestVisible: PlayerSchema | null;
  nearestVisibleDist: number;
  nearestAny: PlayerSchema | null;
  nearestAnyDist: number;
  anyPlayerLookingAtMe: boolean;
  lookingPlayer: PlayerSchema | null;
  lookingDotMax: number;
  getPlayerSensory: (playerId: string) => PlayerSensoryInfo;
  hasLos: (ax: number, az: number, bx: number, bz: number) => boolean;
  moveTowards: (tx: number, tz: number, spd: number, strafeBias?: number) => void;
  fleeFrom: (tx: number, tz: number, spd: number, strafeBias?: number) => void;
  doStandardPatrol: (radius?: number, spd?: number) => void;
  emitHint: (
    player: PlayerSchema,
    type: 'info' | 'warning' | 'alert',
    message: string,
    cooldownMs?: number,
  ) => void;
  onDamagePlayer: (player: PlayerSchema, damage: number, sourceLabel: string) => void;
  setAttackTarget: (target: PlayerSchema | null, dist: number) => void;
  setDesiredYaw: (yaw: number | null) => void;
  setIgnoreWalls: (ignore: boolean) => void;
  alertNearby: (x: number, z: number, radius: number, onlyKind?: EntityKind) => void;
  triggerAttackAnim: (durationMs?: number) => void;
}

/**
 * IAs psicológicas únicas e orgânicas para as 30 espécies extras das Backrooms:
 * - Stalkers de esquina reais (`malo_entity`, `kitty_stalker`, `vita_mimic`, `duller`, `alternate_stalker`, `wendigo`)
 *   usam `findCornerPeekSpot` / `findCornerHideSpot` para espiar de longe nos cantos, esconder-se atrás de paredes
 *   quando flagrados e escalar a tensão até o bote!
 * - Zero alertas "vibe-coded" com emojis ou tutoriais — o terror vem do áudio 3D único e do comportamento!
 */
export function runExtraEntityBehavior(ctx: BehaviorStepContext): boolean {
  const {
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
    getPlayerSensory,
    hasLos,
    moveTowards,
    fleeFrom,
    doStandardPatrol,
    emitHint,
    onDamagePlayer,
    setAttackTarget,
    setDesiredYaw,
    setIgnoreWalls,
    alertNearby,
    triggerAttackAnim,
  } = ctx;

  const isCellSolid = (wx: number, wz: number): boolean => {
    const gx = Math.floor(wx / map.cellSize);
    const gz = Math.floor(wz / map.cellSize);
    if (gx < 0 || gz < 0 || gx >= map.size || gz >= map.size) return true;
    return map.walls[gz * map.size + gx] === 1;
  };

  /** Guia a entidade para o ponto de cobertura atrás de uma parede mais próximo. */
  const retreatToCorner = (threatX: number, threatZ: number, spd: number) => {
    if (now >= rt.peekRetargetAt) {
      rt.peekRetargetAt = now + 1100;
      const hide = findCornerHideSpot(map, threatX, threatZ, entity.x, entity.z, 13);
      if (hide) {
        rt.peekX = hide.x;
        rt.peekZ = hide.z;
      } else {
        rt.peekX = entity.x + (entity.x - threatX);
        rt.peekZ = entity.z + (entity.z - threatZ);
      }
    }
    if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 0.75) {
      moveTowards(rt.peekX, rt.peekZ, spd);
    }
  };

  switch (kind) {
    // 1. SKIN-STEALER: Imita um sobrevivente perdido rondando esquinas; trava desajeitado se você mirar,
    // aproxima-se devagar tentando ficar às suas costas e rasga a pele em 'windup' < 6.4m!
    case 'skin_stealer': {
      const exposed = now < rt.rageUntil;
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.rageUntil = now + 20000;
        }
      } else if (nearestVisible) {
        const lookDot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (!exposed && (nearestVisibleDist <= 6.4 || (lookDot < 0.15 && nearestVisibleDist <= 10.5))) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 520;
          entity.state = 'windup';
          setAttackTarget(null, Infinity);
        } else if (!exposed) {
          entity.state = 'stalk';
          setAttackTarget(null, Infinity);
          if (lookDot > 0.82 && nearestVisibleDist > 7.5) {
            // Congela rígido encarando você como alguém que não sabe agir como humano
            setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          } else {
            moveTowards(nearestVisible.x, nearestVisible.z, 3.2, 0.42 * rt.flankSign);
          }
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, 10.6);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = exposed ? 'chase' : 'stalk';
        moveTowards(rt.targetX, rt.targetZ, exposed ? 10.0 : 4.2);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 2. THE CLUMP: Ancora-se silencioso colado numa esquina de corredor; só salta em 'lunge'
    // para puxar quem cruza < 8.5m do seu ângulo cego!
    case 'clump': {
      if (nearestVisible && nearestVisibleDist <= 8.5) {
        const grabbing = nearestVisibleDist <= 5.2;
        entity.state = grabbing ? 'lunge' : 'chase';
        moveTowards(nearestVisible.x, nearestVisible.z, grabbing ? cfg.chaseSpeed * 1.08 : cfg.chaseSpeed);
        if (grabbing && nearestVisibleDist > 2.2 && now >= rt.specialCooldownUntil) {
          rt.specialCooldownUntil = now + 2400;
          const dx = entity.x - nearestVisible.x;
          const dz = entity.z - nearestVisible.z;
          const d = Math.hypot(dx, dz) || 1;
          const pulled = resolveCircleGridCollision(
            map,
            nearestVisible.x + (dx / d) * 1.4,
            nearestVisible.z + (dz / d) * 1.4,
            0.45,
          );
          nearestVisible.x = pulled.x;
          nearestVisible.z = pulled.z;
          triggerAttackAnim(480);
        }
      } else if (nearestAny && nearestAnyDist <= 18 && !nearestVisible) {
        // Reposiciona-se silenciosamente numa esquina próxima ao caminho do jogador
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.peekRetargetAt) {
          rt.peekRetargetAt = now + 4500;
          const corner = findCornerPeekSpot(map, nearestAny.x, nearestAny.z, entity.x, entity.z, 5.5, 11.0);
          if (corner) {
            rt.peekX = corner.x;
            rt.peekZ = corner.z;
          }
        }
        if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.0) {
          moveTowards(rt.peekX, rt.peekZ, cfg.patrolSpeed * 1.4);
        }
      } else {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
      }
      return true;
    }

    // 3. DROWNED HUSK: Boia lento na água; ao sentir ondas de sprint/slide, submerge ('submerged')
    // e rompe a superfície pelo flanco em 'lunge' a < 4.5m!
    case 'drowned_husk': {
      const sensingWaves =
        nearestVisible &&
        (getPlayerSensory(nearestVisible.id).isSprinting ||
          getPlayerSensory(nearestVisible.id).isSliding);
      if (sensingWaves) {
        rt.rageUntil = Math.max(rt.rageUntil, now + 4800);
      }
      const submerged = now < rt.rageUntil;
      if (nearestVisible) {
        if (submerged && nearestVisibleDist > 4.2) {
          entity.state = 'submerged';
          setAttackTarget(null, Infinity);
          moveTowards(nearestVisible.x, nearestVisible.z, 10.8, 0.34 * rt.flankSign);
        } else if (submerged) {
          entity.state = 'lunge';
          moveTowards(nearestVisible.x, nearestVisible.z, 11.4);
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, 6.2);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = submerged ? 'submerged' : 'chase';
        moveTowards(rt.targetX, rt.targetZ, submerged ? 9.2 : 6.2);
      } else {
        doStandardPatrol(10, cfg.patrolSpeed);
      }
      return true;
    }

    // 4. FALSE HYDRA: Canta hipnoticamente fora do seu foco; se você não a encarar dentro de 13m,
    // corrói sua mente a partir do ponto cego.
    case 'false_hydra': {
      if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        const blindSpot = nearestVisibleDist <= 13.0 && dot < 0.72;
        if (blindSpot) {
          entity.state = 'windup';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 1.15);
          nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 14 * dtSec);
          if (now >= rt.specialCooldownUntil) {
            rt.specialCooldownUntil = now + 2400;
            onDamagePlayer(nearestVisible, 14, kind);
            triggerAttackAnim(520);
            emitHint(nearestVisible, 'alert', 'zumbido no ponto cego...', 18000);
          }
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.85);
        }
      } else {
        entity.state = 'stalk';
        doStandardPatrol(7, cfg.patrolSpeed);
      }
      return true;
    }

    // 5. WRETCH (SCP-096): Agachado chorando dócil ('stalk') até alguém olhar para o rosto
    // (ou atirar nele), disparando 1.5s de grito ('windup') seguido de perseguição imparável!
    case 'wretch': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.rageUntil = now + 14000;
        }
      } else if (now < rt.rageUntil) {
        const tgt = nearestVisible ?? nearestAny;
        if (tgt) {
          entity.state = 'lunge';
          moveTowards(tgt.x, tgt.z, cfg.chaseSpeed * 1.14);
        } else {
          rt.rageUntil = 0;
          rt.actionPhase = 'idle';
          entity.state = 'stalk';
        }
      } else if (nearestVisible) {
        const look = playerLookDot(nearestVisible, entity.x, entity.z);
        if ((look > 0.72 && nearestVisibleDist < 22) || nearestVisibleDist < 4.0) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 1500;
        } else {
          entity.state = 'stalk';
          setAttackTarget(null, Infinity);
        }
      } else {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
      }
      return true;
    }

    // 6. HOUND: Caçador de flanco — fareja baixo ('stalk'), contorna esquinas em arco largo e salta em 'lunge'!
    case 'hound': {
      if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
        const threat = nearestVisible ?? nearestAny!;
        entity.state = 'flee';
        fleeFrom(threat.x, threat.z, 9.8, 0.45 * rt.flankSign);
        setAttackTarget(null, Infinity);
      } else if (nearestVisible) {
        if (nearestVisibleDist > 13.5) {
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, 5.2, 0.72 * rt.flankSign);
        } else if (nearestVisibleDist <= 5.5) {
          entity.state = 'lunge';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 1.08);
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, 0.56 * rt.flankSign);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.9);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 7. PARTY HOST: Chefe tumoral — telegrafa 'windup' estendendo gavinhas e chama Partygoers próximos!
    case 'party_host': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 3200;
          if (nearestVisible && nearestVisibleDist <= 11.5 && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
            const dx = entity.x - nearestVisible.x;
            const dz = entity.z - nearestVisible.z;
            const d = Math.hypot(dx, dz) || 1;
            const pulled = resolveCircleGridCollision(
              map,
              nearestVisible.x + (dx / d) * 1.9,
              nearestVisible.z + (dz / d) * 1.9,
              0.45,
            );
            nearestVisible.x = pulled.x;
            nearestVisible.z = pulled.z;
            if (nearestVisibleDist <= 4.6) {
              onDamagePlayer(nearestVisible, 16, kind);
            }
            triggerAttackAnim(600);
            alertNearby(nearestVisible.x, nearestVisible.z, 34, 'partygoer');
          }
        }
      } else if (nearestVisible) {
        entity.state = 'chase';
        moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        const sensory = getPlayerSensory(nearestVisible.id);
        const playerSpd = Math.hypot(sensory.vx, sensory.vz);
        if (
          nearestVisibleDist <= 10.5 &&
          nearestVisibleDist > 2.6 &&
          (playerSpd < 1.8 || nearestVisibleDist <= 4.6) &&
          now >= rt.specialCooldownUntil
        ) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 850;
          entity.state = 'windup';
        }
      } else {
        doStandardPatrol(8, cfg.patrolSpeed);
      }
      return true;
    }

    // 8. CARTOON CAT: Zomba circulando ('stalk'), prepara esticamento ('windup') e dispara tapa elástico ('lunge')!
    case 'cartoon_cat': {
      if (rt.actionPhase === 'recover') {
        entity.state = 'stalk';
        if (nearestVisible) {
          moveTowards(nearestVisible.x, nearestVisible.z, 3.4, 0.9 * rt.flankSign);
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.flankSign *= -1;
        }
      } else if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          const dx = nearestVisible.x - entity.x;
          const dz = nearestVisible.z - entity.z;
          const d = Math.hypot(dx, dz) || 1;
          rt.chargeDirX = dx / d;
          rt.chargeDirZ = dz / d;
          setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 950;
        }
      } else if (rt.actionPhase === 'lunge') {
        entity.state = 'lunge';
        moveTowards(entity.x + rt.chargeDirX * 6, entity.z + rt.chargeDirZ * 6, 12.2);
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'recover';
          rt.actionPhaseUntil = now + 750;
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 8.5 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 550;
          rt.specialCooldownUntil = now + 3400;
          entity.state = 'windup';
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, 0.25 * Math.sin(rt.phaseTimer * 3.0));
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.9);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 9. BRIDGE WORM: Encolhido chorando com a película facial pálida fechada ('stalk'); para conseguir
    // avançar (seja por proximidade < 10.5m ou ao ser provocado/baleado), precisa primeiro abrir/rasgar
    // a película do rosto em 'windup' (1.15s imóvel) revelando a boca real antes do bote mortal!
    case 'bridge_worm': {
      const flapOpen = now < rt.rageUntil;
      if (rt.actionPhase === 'windup') {
        // Abrindo a película pálida do rosto: imóvel, encarando o alvo, incapaz de avançar até abrir!
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        } else if (now < rt.alertedUntil) {
          setDesiredYaw(Math.atan2(rt.targetX - entity.x, rt.targetZ - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 2600;
          rt.rageUntil = now + 9500;
        }
      } else if (rt.actionPhase === 'lunge' && flapOpen) {
        entity.state = 'lunge';
        if (nearestVisible) {
          moveTowards(nearestVisible.x, nearestVisible.z, 12.6);
        } else if (now < rt.alertedUntil) {
          moveTowards(rt.targetX, rt.targetZ, 11.2);
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
        }
      } else if (nearestVisible && (nearestVisibleDist <= 10.5 || flapOpen)) {
        if (!flapOpen) {
          // Obrigatório abrir a película do rosto antes de avançar!
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 1150;
          entity.state = 'windup';
          setAttackTarget(null, Infinity);
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, 11.4);
        }
      } else if (now < rt.alertedUntil) {
        if (!flapOpen) {
          // Mesmo baleado ou alertado à distância, precisa abrir a película antes de avançar!
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 1150;
          entity.state = 'windup';
          setAttackTarget(null, Infinity);
          setDesiredYaw(Math.atan2(rt.targetX - entity.x, rt.targetZ - entity.z));
        } else {
          entity.state = 'chase';
          moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
        }
      } else {
        // Volta a fechar a película pálida fingindo rosto triste indefeso
        rt.actionPhase = 'idle';
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
      }
      return true;
    }

    // 10. VITA MIMIC (Elder Mimic): Emboscador paciente de esquina — escolhe um canto de corredor
    // à frente do jogador e fica agachado IMÓVEL esperando você virar as costas ou cruzar < 7m!
    case 'vita_mimic': {
      if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (dot < 0.3 || nearestVisibleDist <= 7.2 || now < rt.rageUntil) {
          rt.rageUntil = Math.max(rt.rageUntil, now + 6800);
          entity.state = nearestVisibleDist <= 5.5 ? 'lunge' : 'chase';
          moveTowards(
            nearestVisible.x,
            nearestVisible.z,
            nearestVisibleDist <= 5.5 ? cfg.chaseSpeed * 1.12 : cfg.chaseSpeed,
          );
        } else {
          // Congela agachado imóvel no canto encarando você sem emitir um som!
          entity.state = 'stalk';
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          setAttackTarget(null, Infinity);
        }
      } else if (nearestAny && nearestAnyDist <= 24) {
        // Sem LOS: reposiciona-se silenciosamente numa esquina no caminho do jogador!
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.peekRetargetAt) {
          rt.peekRetargetAt = now + 5000;
          const corner = findCornerPeekSpot(
            map,
            nearestAny.x,
            nearestAny.z,
            entity.x,
            entity.z,
            7.0,
            15.0,
            { yaw: nearestAny.yaw, preferFront: true },
          );
          if (corner) {
            rt.peekX = corner.x;
            rt.peekZ = corner.z;
          }
        }
        if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.0) {
          moveTowards(rt.peekX, rt.peekZ, 3.8);
        }
      } else {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
      }
      return true;
    }

    // 11. THE ANIMATION (Nível 94): Stop-motion físico — trancos secos de avanço e congelamento!
    case 'animation_head': {
      if (nearestVisible) {
        const cycle = rt.phaseTimer % 0.44;
        const burst = cycle < 0.26;
        const stepIdx = Math.floor(rt.phaseTimer / 0.44);
        const snapSide = stepIdx % 4 === 0 ? 0.55 * rt.flankSign : 0;
        entity.state = burst ? 'chase' : 'stalk';
        moveTowards(nearestVisible.x, nearestVisible.z, burst ? cfg.chaseSpeed * 1.38 : 0.01, snapSide);
        if (!burst) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.85);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 12. SIREN HEAD: Predador colossal — sua sirene ecoa a 54m; carrega rajada sônica bloqueável por paredes!
    case 'siren_head': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 5200;
          if (nearestVisible && nearestVisibleDist <= 16.5 && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
            onDamagePlayer(nearestVisible, 20, kind);
            nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 22);
            triggerAttackAnim(700);
            emitHint(nearestVisible, 'alert', 'pressão acústica extrema', 16000);
          }
        }
      } else if (nearestVisible) {
        entity.state = 'chase';
        moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        if (nearestVisibleDist <= 15.5 && now >= rt.specialCooldownUntil && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 1250;
          entity.state = 'windup';
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
      } else {
        doStandardPatrol(14, cfg.patrolSpeed);
      }
      return true;
    }

    // 13. KITTY (Entidade 974): Observador silencioso de esquina — fica parado num canto a 11–22m
    // assistindo você atravessar salas; muda de canto quando você vira as costas; só caça se provocado!
    case 'kitty_stalker': {
      if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (dot > 0.78 && nearestVisibleDist < 18) rt.stareSec += dtSec;
        else rt.stareSec = Math.max(0, rt.stareSec - dtSec * 0.45);

        const angry = now < rt.rageUntil || rt.stareSec >= 2.8;
        if (angry) {
          rt.rageUntil = Math.max(rt.rageUntil, now + 14000);
          entity.state = 'chase';
          if (dot < 0.22 && nearestVisibleDist > 6.5 && now >= rt.specialCooldownUntil) {
            rt.specialCooldownUntil = now + 4800;
            const corner = findCornerPeekSpot(
              map,
              nearestVisible.x,
              nearestVisible.z,
              entity.x,
              entity.z,
              5.0,
              9.0,
              { yaw: nearestVisible.yaw, preferFront: false },
            );
            if (corner) {
              entity.x = corner.x;
              entity.z = corner.z;
            }
          }
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        } else {
          // Pacífico: para completamente imóvel num canto inclinando a cabeça!
          entity.state = 'stalk';
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          setAttackTarget(null, Infinity);
          if (nearestVisibleDist < 8.5) {
            // Se você se aproxima demais sem provocá-lo, recua silenciosamente para outro canto
            retreatToCorner(nearestVisible.x, nearestVisible.z, 3.6);
          }
        }
      } else if (nearestAny && nearestAnyDist <= 28 && now >= rt.rageUntil) {
        // Sem LOS: acompanha você de sala em sala posicionando-se no próximo canto à distância!
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.peekRetargetAt) {
          rt.peekRetargetAt = now + 4200;
          const spot = findCornerPeekSpot(
            map,
            nearestAny.x,
            nearestAny.z,
            entity.x,
            entity.z,
            11.0,
            21.0,
            { yaw: nearestAny.yaw, preferFront: true },
          );
          if (spot) {
            rt.peekX = spot.x;
            rt.peekZ = spot.z;
          }
        }
        if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.2) {
          moveTowards(rt.peekX, rt.peekZ, 3.2);
        }
      } else {
        doStandardPatrol(10, cfg.patrolSpeed);
      }
      return true;
    }

    // 14. PORCELAIN SPIDER: Congela como boneca à distância, corre em zigue-zague e dá bote acrobático!
    case 'porcelain_spider': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          const dx = nearestVisible.x - entity.x;
          const dz = nearestVisible.z - entity.z;
          const d = Math.hypot(dx, dz) || 1;
          rt.chargeDirX = dx / d;
          rt.chargeDirZ = dz / d;
          setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 680;
        }
      } else if (rt.actionPhase === 'lunge') {
        entity.state = 'lunge';
        moveTowards(entity.x + rt.chargeDirX * 6, entity.z + rt.chargeDirZ * 6, 14.2);
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 2600;
        }
      } else if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (nearestVisibleDist > 12.5 && dot > 0.8) {
          entity.state = 'stalk';
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          setAttackTarget(null, Infinity);
        } else if (nearestVisibleDist <= 7.5 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 420;
          entity.state = 'windup';
        } else {
          entity.state = 'chase';
          const skitter = Math.sin(rt.phaseTimer * 11.5) * 0.72;
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, skitter);
        }
      } else {
        doStandardPatrol(9, cfg.patrolSpeed);
      }
      return true;
    }

    // 15. STITCHED PLUSH: Colapsado morto num canto enquanto olhado; rasteja só quando você vira as costas
    // e levanta bruscamente se você se aproximar demais (< 5.8m)!
    case 'stitched_plush': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.rageUntil = now + 11000;
        }
      } else if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (now < rt.rageUntil) {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        } else if (nearestVisibleDist <= 5.8) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 450;
          entity.state = 'windup';
          setAttackTarget(null, Infinity);
        } else if (dot < 0.25) {
          // Aproxima-se silencioso quando você não está olhando!
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, 4.4);
          setAttackTarget(null, Infinity);
        } else {
          // Volta a cair largado no chão fingindo ser pelúcia abandonada!
          entity.state = 'stalk';
          setAttackTarget(null, Infinity);
        }
      } else {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
      }
      return true;
    }

    // 16. HOLLOW FACELING: Anda calmo como civil sem rosto ('stalk'); em < 11m estala o pescoço ('windup')
    // e dispara numa corrida reta descontrolada que bate na parede!
    case 'hollow_faceling': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          const dx = nearestVisible.x - entity.x;
          const dz = nearestVisible.z - entity.z;
          const d = Math.hypot(dx, dz) || 1;
          rt.chargeDirX = dx / d;
          rt.chargeDirZ = dz / d;
          setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 1250;
        }
      } else if (rt.actionPhase === 'lunge') {
        entity.state = 'lunge';
        moveTowards(entity.x + rt.chargeDirX * 8, entity.z + rt.chargeDirZ * 8, 12.2);
        setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
        const probe = castRayGrid(map, entity.x, entity.z, rt.chargeDirX, rt.chargeDirZ, 1.15, 0.15);
        if (probe.hit) {
          rt.actionPhase = 'idle';
          rt.stunnedUntil = now + 2200;
          rt.specialCooldownUntil = now + 3600;
          entity.state = 'stunned';
          setAttackTarget(null, Infinity);
        } else if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 2600;
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 11.0 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 550;
          entity.state = 'windup';
        } else {
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, 2.6);
        }
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 17. THE ALTERNATE: Intruso de porta/corredor — fica na moldura da esquina a 8–15m espelhando
    // seu strafe e distorcendo o sinal quando encarado; ao levar tiro recua atrás da esquina mais próxima!
    case 'alternate_stalker': {
      if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
        const threat = nearestVisible ?? nearestAny!;
        entity.state = 'flee';
        retreatToCorner(threat.x, threat.z, 10.4);
        setAttackTarget(null, Infinity);
      } else if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (dot > 0.72 && nearestVisibleDist <= 16.0) {
          entity.state = 'windup';
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          if (now >= rt.specialCooldownUntil) {
            rt.specialCooldownUntil = now + 2100;
            onDamagePlayer(nearestVisible, 9, kind);
            nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 15);
            triggerAttackAnim(420);
            emitHint(nearestVisible, 'warning', 'distorção de sinal na lente', 20000);
          }
          if (nearestVisibleDist < 8.0) {
            // Mantém distância incômoda de 8–13m deslizando de lado
            fleeFrom(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.55, 0.9 * rt.flankSign);
          } else {
            const mirrorBias = 1.05 * rt.flankSign;
            moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.55, mirrorBias);
          }
        } else {
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.92, 0.25 * rt.flankSign);
        }
      } else if (nearestAny && nearestAnyDist <= 26) {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.peekRetargetAt) {
          rt.peekRetargetAt = now + 3800;
          const door = findCornerPeekSpot(
            map,
            nearestAny.x,
            nearestAny.z,
            entity.x,
            entity.z,
            9.0,
            16.0,
            { yaw: nearestAny.yaw, preferFront: true },
          );
          if (door) {
            rt.peekX = door.x;
            rt.peekZ = door.z;
          }
        }
        if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.0) {
          moveTowards(rt.peekX, rt.peekZ, 5.2);
        }
      } else {
        doStandardPatrol(11, cfg.patrolSpeed);
      }
      return true;
    }

    // 18. SCP-1471 (MalO): LOBISOMEM PROVOCADORA DE 4 — BRINCA DE GATO E RATO COM A PRESA!
    // - Espreita rebolando de 4 nas esquinas e circula pelos flancos da presa com olhar obcecado.
    // - Quando flagrada: segura um "pounce wiggle" provocador ('windup') encarando a presa e depois
    //   flanqueia ágil pro outro lado ou salta no bote ('lunge')!
    // - Após cada bote/arranhão, brinca circulando para outra esquina ('recover') antes de atacar de novo!
    case 'malo_entity': {
      // 1) "Pounce wiggle" provocador ('windup' -> 'lunge'): agacha rebolando encarando a presa antes do salto!
      if (rt.actionPhase === 'windup' && (nearestVisible || nearestAny)) {
        const target = nearestVisible ?? nearestAny!;
        setDesiredYaw(Math.atan2(target.x - entity.x, target.z - entity.z));
        if (now < rt.actionPhaseUntil) {
          entity.state = 'windup';
          setAttackTarget(null, Infinity);
          return true;
        }
        rt.actionPhase = 'lunge';
        rt.actionPhaseUntil = now + 2400;
        rt.stalkStage = 3;
        entity.state = 'lunge';
        moveTowards(target.x, target.z, cfg.chaseSpeed * 1.28);
        return true;
      }

      // 2) Fase de "brincar / provocar" pós-bote ('recover'): circula pelos flancos rindo/observando antes do próximo bote!
      if (rt.actionPhase === 'recover' && (nearestVisible || nearestAny)) {
        const target = nearestVisible ?? nearestAny!;
        if (now < rt.actionPhaseUntil) {
          const dx = target.x - entity.x;
          const dz = target.z - entity.z;
          const dist = Math.max(0.01, Math.hypot(dx, dz));
          const tx = -dz / dist;
          const tz = dx / dist;
          // Circula provocadora ao redor da presa mantendo 5..8m e encarando-a!
          const pull = dist > 7.5 ? 0.35 : dist < 4.8 ? -0.55 : 0.0;
          const orbitX = entity.x + (tx * rt.flankSign * 0.9 + (dx / dist) * pull) * 4.5;
          const orbitZ = entity.z + (tz * rt.flankSign * 0.9 + (dz / dist) * pull) * 4.5;
          entity.state = 'stalk';
          moveTowards(orbitX, orbitZ, 6.2);
          setDesiredYaw(Math.atan2(dx, dz));
          setAttackTarget(null, Infinity);
          return true;
        }
        rt.actionPhase = 'windup';
        rt.actionPhaseUntil = now + 680;
        rt.flankSign *= -1;
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        return true;
      }

      // 3) Esquiva ágil atrás da quina apenas se flagrada/baleada de longe (0.95s -> flanqueia pro outro lado!)
      if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
        const threat = nearestVisible ?? nearestAny!;
        entity.state = 'flee';
        retreatToCorner(threat.x, threat.z, 10.6);
        setAttackTarget(null, Infinity);
        return true;
      }

      // 4) Provocação na esquina (0.65s de windup/wiggle encarando você antes de flanquear pro outro lado!)
      if (rt.eyeContactUntil > 0) {
        if (now < rt.eyeContactUntil) {
          entity.state = 'windup';
          if (nearestVisible) {
            setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          }
          setAttackTarget(null, Infinity);
          return true;
        }
        rt.eyeContactUntil = 0;
        rt.stalkStage = Math.min(3, rt.stalkStage + 1);
        rt.fleeUntil = now + 950;
        rt.peekRetargetAt = 0;
        rt.flankSign *= -1;
        entity.state = 'flee';
        setAttackTarget(null, Infinity);
        return true;
      }

      // 5) Caça brincalhona & feroz de 4 (Estágio >= 2 ou presa próxima <= 10.5m):
      const closeHunt = nearestVisible !== null && nearestVisibleDist <= 10.5;
      const readyToHunt = rt.stalkStage >= 2 || closeHunt;
      if (readyToHunt && (nearestVisible || nearestAny)) {
        const target = nearestVisible ?? nearestAny!;
        const targetDist = nearestVisible ? nearestVisibleDist : nearestAnyDist;

        // Dispara o "pounce wiggle" ('windup') antes do bote!
        if (rt.actionPhase === 'idle' && targetDist <= 13.5 && nearestVisible) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 720;
          entity.state = 'windup';
          setDesiredYaw(Math.atan2(target.x - entity.x, target.z - entity.z));
          setAttackTarget(null, Infinity);
          return true;
        }

        // Ao encerrar um bote, entra em 'recover' para circular e provocar a presa em vez de só colar reto!
        if (rt.actionPhase === 'lunge' && now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'recover';
          rt.actionPhaseUntil = now + 1800;
          rt.flankSign *= -1;
          entity.state = 'stalk';
          setAttackTarget(null, Infinity);
          return true;
        }

        const isPouncing = rt.actionPhase === 'lunge' || (nearestVisible !== null && nearestVisibleDist <= 7.2);
        entity.state = isPouncing ? 'lunge' : 'chase';
        moveTowards(target.x, target.z, cfg.chaseSpeed * (isPouncing ? 1.24 : 1.1));

        if (!nearestVisible && targetDist > 22) {
          rt.stalkStage = 1;
          rt.actionPhase = 'idle';
        }
        return true;
      }

      // 6) Estágios 0..1: Espreita de 4 nas esquinas provocando e circulando a presa!
      if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        setAttackTarget(null, Infinity);
        entity.state = 'stalk';

        if (dot > 0.66 && nearestVisibleDist > 11.0 && rt.stalkStage === 0) {
          // Flagrou ela espiando longe -> provoca com wiggle no windup e flanqueia por outra esquina!
          rt.eyeContactUntil = now + 650;
        } else if (dot < 0.25 && nearestVisibleDist <= 15.0) {
          // Virou as costas -> agacha rebolando no windup e dá o bote!
          rt.stalkStage = 2;
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 620;
          entity.state = 'windup';
        } else {
          const minR = rt.stalkStage === 0 ? 10.0 : 6.0;
          const maxR = rt.stalkStage === 0 ? 16.0 : 11.0;
          if (now >= rt.peekRetargetAt) {
            rt.peekRetargetAt = now + 2200;
            const corner = findCornerPeekSpot(
              map,
              nearestVisible.x,
              nearestVisible.z,
              entity.x,
              entity.z,
              minR,
              maxR,
              { yaw: nearestVisible.yaw, preferFront: true },
            );
            if (corner) {
              rt.peekX = corner.x;
              rt.peekZ = corner.z;
            }
          }
          if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.0) {
            moveTowards(rt.peekX, rt.peekZ, 5.4);
          } else {
            rt.stalkStage = Math.min(2, rt.stalkStage + 1);
          }
        }
      } else if (nearestAny && nearestAnyDist <= 34) {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        const minR = rt.stalkStage === 0 ? 9.5 : 5.8;
        const maxR = rt.stalkStage === 0 ? 15.5 : 10.5;
        if (now >= rt.peekRetargetAt) {
          rt.peekRetargetAt = now + 2000;
          const corner = findCornerPeekSpot(
            map,
            nearestAny.x,
            nearestAny.z,
            entity.x,
            entity.z,
            minR,
            maxR,
            { yaw: nearestAny.yaw, preferFront: true },
          );
          if (corner) {
            rt.peekX = corner.x;
            rt.peekZ = corner.z;
          }
        }
        if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.0) {
          moveTowards(rt.peekX, rt.peekZ, 6.8);
        }
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 19. TEKE TEKE: Rasteja nos cotovelos; prepara corte rasante ('windup' -> 'lunge') esquivável pulando!
    case 'teke_teke': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          const dx = nearestVisible.x - entity.x;
          const dz = nearestVisible.z - entity.z;
          const d = Math.hypot(dx, dz) || 1;
          rt.chargeDirX = dx / d;
          rt.chargeDirZ = dz / d;
          setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 780;
        }
      } else if (rt.actionPhase === 'lunge') {
        entity.state = 'lunge';
        moveTowards(entity.x + rt.chargeDirX * 7, entity.z + rt.chargeDirZ * 7, 13.4);
        if (nearestVisible && nearestVisible.y > 0.35 && nearestVisibleDist <= 2.8) {
          setAttackTarget(null, Infinity);
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 2600;
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 6.8 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 380;
          entity.state = 'windup';
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        }
        if (nearestVisible.y > 0.35 && nearestVisibleDist <= 2.6) {
          setAttackTarget(null, Infinity);
        }
      } else {
        doStandardPatrol(11, cfg.patrolSpeed);
      }
      return true;
    }

    // 20. DULLER: Vulto periférico de sombras — fica nas bordas da sua visão atrás de esquinas;
    // se você apontar a mira direto nele de longe, escorrega para trás da parede; ataca quando você vira!
    case 'duller': {
      if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
        const threat = nearestVisible ?? nearestAny!;
        entity.state = 'flee';
        retreatToCorner(threat.x, threat.z, 10.6);
        setAttackTarget(null, Infinity);
      } else if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 2200;
          rt.flankSign *= -1;
        }
      } else if (nearestVisible) {
        const dot = playerLookDot(nearestVisible, entity.x, entity.z);
        if (rt.actionPhase === 'lunge') {
          entity.state = 'lunge';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 1.15, 0.58 * rt.flankSign);
          if (now >= rt.actionPhaseUntil) {
            rt.actionPhase = 'idle';
            rt.specialCooldownUntil = now + 3200;
          }
        } else if (dot > 0.78 && nearestVisibleDist > 8.5) {
          // Recua suavemente para a quina mais próxima quando encarado de frente
          entity.state = 'stalk';
          retreatToCorner(nearestVisible.x, nearestVisible.z, 5.2);
          setAttackTarget(null, Infinity);
        } else if (now >= rt.specialCooldownUntil && (dot < 0.35 || nearestVisibleDist <= 8.5)) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 460;
          entity.state = 'windup';
        } else {
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.78, 0.85 * rt.flankSign);
        }
      } else {
        doStandardPatrol(11, cfg.patrolSpeed);
      }
      return true;
    }

    // 21. SCP-939: Predador CEGO acústico ("Com Muitas Vozes") — fica imóvel perto de cruzamentos
    // imitando vozes humanas; dispara em 'lunge' ao ouvir passos correndo ou tiros!
    case 'scp_939': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setDesiredYaw(Math.atan2(rt.targetX - entity.x, rt.targetZ - entity.z));
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
        }
      } else if (nearestVisible) {
        entity.state = nearestVisibleDist <= 6.2 ? 'lunge' : 'chase';
        moveTowards(nearestVisible.x, nearestVisible.z, nearestVisibleDist <= 6.2 ? cfg.chaseSpeed * 1.15 : cfg.chaseSpeed);
      } else if (now < rt.alertedUntil) {
        const distNoise = Math.hypot(rt.targetX - entity.x, rt.targetZ - entity.z);
        if (distNoise > 1.3) {
          entity.state = 'lunge';
          moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 1.08);
        } else {
          rt.alertedUntil = 0;
          entity.state = 'stalk';
        }
      } else {
        entity.state = 'stalk';
        doStandardPatrol(10, cfg.patrolSpeed * 0.7);
      }
      return true;
    }

    // 22. THE RAKE: Guerrilheiro feral de esquinas — espreita baixo, guincha ('windup'), arranha em 'lunge'
    // e dispara imediatamente atrás da esquina mais próxima ('flee') para cercar por outro corredor!
    case 'the_rake': {
      if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
        const threat = nearestVisible ?? nearestAny!;
        entity.state = 'flee';
        retreatToCorner(threat.x, threat.z, 11.4);
        setAttackTarget(null, Infinity);
      } else if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.rageUntil = now + 8000;
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist > 12.0 && now >= rt.rageUntil) {
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, 5.4, 0.65 * rt.flankSign);
        } else if (now >= rt.rageUntil && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 560;
          rt.specialCooldownUntil = now + 7000;
          entity.state = 'windup';
        } else {
          entity.state = nearestVisibleDist <= 5.8 ? 'lunge' : 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, 0.42 * Math.sin(rt.phaseTimer * 6.5));
        }
      } else {
        doStandardPatrol(11, cfg.patrolSpeed);
      }
      return true;
    }

    // 23. SCP-610 (A Carne Que Odeia): Tanque tumoral — incha pústulas ('windup') antes da ruptura necrótica!
    case 'scp_610': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 5200;
          if (nearestVisible && nearestVisibleDist <= 6.8 && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
            onDamagePlayer(nearestVisible, 18, kind);
            nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 25);
            triggerAttackAnim(600);
          }
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 6.4 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 1100;
          entity.state = 'windup';
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
      } else {
        doStandardPatrol(9, cfg.patrolSpeed);
      }
      return true;
    }

    // 24. ROAD STALKER (Country Road Creature): Criatura grotesca esguia que atravessa paredes em interferência
    // e para encarando antes de dar o bote agarrando a presa!
    case 'road_stalker': {
      if (now < rt.fleeUntil && (nearestVisible || nearestAny)) {
        const threat = nearestVisible ?? nearestAny!;
        entity.state = 'flee';
        setIgnoreWalls(true);
        fleeFrom(threat.x, threat.z, 6.8);
        setAttackTarget(null, Infinity);
      } else if (rt.actionPhase === 'windup' && (nearestVisible || nearestAny)) {
        const target = nearestVisible ?? nearestAny!;
        entity.state = 'windup';
        setDesiredYaw(Math.atan2(target.x - entity.x, target.z - entity.z));
        setAttackTarget(null, Infinity);
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 1800;
          rt.specialCooldownUntil = now + 5200;
        }
      } else if (nearestVisible || nearestAny) {
        const target = nearestVisible ?? nearestAny!;
        const distTarget = Math.hypot(target.x - entity.x, target.z - entity.z);
        if (distTarget <= 24) {
          const insideWall = isCellSolid(entity.x, entity.z);
          if (!insideWall && nearestVisible && distTarget <= 10.5 && distTarget >= 3.2 && now >= rt.specialCooldownUntil) {
            rt.actionPhase = 'windup';
            rt.actionPhaseUntil = now + 780;
            entity.state = 'windup';
            setDesiredYaw(Math.atan2(target.x - entity.x, target.z - entity.z));
            setAttackTarget(null, Infinity);
            emitHint(target, 'warning', 'NÃO TENHA MEDO — OLHE PARA CIMA', 16000);
          } else {
            const surging = rt.actionPhase === 'lunge' && now < rt.actionPhaseUntil;
            entity.state = insideWall ? 'submerged' : surging ? 'lunge' : 'chase';
            setIgnoreWalls(true);
            moveTowards(target.x, target.z, cfg.chaseSpeed * (surging ? 1.22 : 1.0));
            if (insideWall) {
              emitHint(target, 'warning', 'sinal atravessando a parede', 18000);
            }
          }
        } else {
          doStandardPatrol(10, cfg.patrolSpeed);
        }
      } else {
        doStandardPatrol(10, cfg.patrolSpeed);
      }
      return true;
    }

    // 25. DEATHMOTH QUEEN: Paira e orbita em média distância; vibra asas ('windup') antes de cuspir ácido!
    case 'deathmoth_queen': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 3100;
          if (nearestVisible && nearestVisibleDist <= 9.0 && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
            const sensory = getPlayerSensory(nearestVisible.id);
            const playerSpd = Math.hypot(sensory.vx, sensory.vz);
            if (playerSpd < 7.2 || nearestVisibleDist < 4.0) {
              onDamagePlayer(nearestVisible, 16, kind);
            }
            triggerAttackAnim(520);
          }
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 8.2 && nearestVisibleDist > 3.2 && now >= rt.specialCooldownUntil && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 720;
          entity.state = 'windup';
        } else {
          entity.state = nearestVisibleDist < 4.5 ? 'lunge' : 'chase';
          const orbitBias = nearestVisibleDist > 4.5 && nearestVisibleDist < 8.0 ? 0.85 * rt.flankSign : 0.35 * rt.flankSign;
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, orbitBias);
        }
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 26. TINY LEVIATHAN: Chefe abissal — circula nas profundezas -> 'windup' com boca escancarada -> 'lunge'!
    case 'tiny_leviathan': {
      if (rt.locustPhase === 'windup') {
        entity.state = 'windup';
        setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
        setAttackTarget(null, Infinity);
        if (now >= rt.locustPhaseUntil) {
          rt.locustPhase = 'lunge';
          rt.locustPhaseUntil = now + 1150;
        }
      } else if (rt.locustPhase === 'lunge') {
        entity.state = 'lunge';
        moveTowards(entity.x + rt.chargeDirX * 7, entity.z + rt.chargeDirZ * 7, 13.6);
        if (now >= rt.locustPhaseUntil) {
          rt.locustPhase = 'ambush';
          rt.stunnedUntil = now + 900;
        }
      } else if (nearestVisible) {
        entity.state = 'chase';
        if (nearestVisibleDist <= 13.5 && now >= rt.specialCooldownUntil) {
          rt.locustPhase = 'windup';
          rt.locustPhaseUntil = now + 1650;
          rt.specialCooldownUntil = now + 5200;
          const inv = 1 / Math.max(0.1, nearestVisibleDist);
          rt.chargeDirX = (nearestVisible.x - entity.x) * inv;
          rt.chargeDirZ = (nearestVisible.z - entity.z) * inv;
          entity.state = 'windup';
        } else {
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, 0.35 * rt.flankSign);
        }
      } else {
        doStandardPatrol(14, cfg.patrolSpeed);
      }
      return true;
    }

    // 27. NINGEN: Criptídeo antártico — desliza em arcos amplos e dispara jato abissal sob pressão!
    case 'ningen': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 3400;
          if (nearestVisible && nearestVisibleDist <= 10.5 && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
            onDamagePlayer(nearestVisible, 16, kind);
            triggerAttackAnim(560);
          }
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 9.8 && nearestVisibleDist > 3.2 && now >= rt.specialCooldownUntil && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 850;
          entity.state = 'windup';
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, 0.28 * Math.sin(rt.phaseTimer * 2.2));
        }
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 28. ABYSSAL ANGLER: Imóvel no breu balançando a isca luminosa ('stalk'); explode em 'lunge' ao aproximar!
    case 'abyssal_angler': {
      if (nearestVisible && (nearestVisibleDist <= 10.5 || anyPlayerLookingAtMe || now < rt.rageUntil)) {
        rt.rageUntil = Math.max(rt.rageUntil, now + 7500);
        entity.state = nearestVisibleDist <= 6.2 ? 'lunge' : 'chase';
        moveTowards(nearestVisible.x, nearestVisible.z, 11.8);
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
      } else {
        entity.state = 'stalk';
        if (lookingPlayer) {
          setDesiredYaw(Math.atan2(lookingPlayer.x - entity.x, lookingPlayer.z - entity.z));
        }
        setAttackTarget(null, Infinity);
      }
      return true;
    }

    // 29. SCP-3199: Corrida errática de ave deformada + grito ensurdecedor que drena fôlego!
    case 'scp_3199': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'idle';
          rt.specialCooldownUntil = now + 4600;
          if (nearestVisible && nearestVisibleDist <= 11.5 && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
            onDamagePlayer(nearestVisible, 10, kind);
            nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 32);
            triggerAttackAnim(540);
          }
        }
      } else if (nearestVisible) {
        if (nearestVisibleDist <= 10.5 && nearestVisibleDist > 3.5 && now >= rt.specialCooldownUntil && hasLos(entity.x, entity.z, nearestVisible.x, nearestVisible.z)) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 850;
          entity.state = 'windup';
        } else {
          const frenzy = entity.hp <= cfg.maxHp * 0.5;
          entity.state = frenzy ? 'lunge' : 'chase';
          const erratic = Math.sin(rt.phaseTimer * 9.5) * 0.65;
          moveTowards(nearestVisible.x, nearestVisible.z, frenzy ? cfg.chaseSpeed * 1.16 : cfg.chaseSpeed, erratic);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.9);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 30. WENDIGO: Caçador paciente em espiral — circula de esquina em esquina a 13–22m
    // fechando o cerco a cada volta até sangrar ou você ficar sem fôlego, explodindo em frenesi!
    case 'wendigo': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 8000;
        }
      } else if (nearestVisible) {
        const missingRatio = Math.max(0, 1 - entity.hp / cfg.maxHp);
        const lowHp = entity.hp <= cfg.maxHp * 0.45;
        const preyExhausted = nearestVisible.stamina < 28;
        if (!lowHp && !preyExhausted && nearestVisibleDist > 10.5 && now >= rt.rageUntil && rt.stalkStage < 2) {
          entity.state = 'stalk';
          if (now >= rt.peekRetargetAt) {
            rt.peekRetargetAt = now + 3800;
            rt.stalkStage++;
            const corner = findCornerPeekSpot(
              map,
              nearestVisible.x,
              nearestVisible.z,
              entity.x,
              entity.z,
              11.0,
              19.0,
            );
            if (corner) {
              rt.peekX = corner.x;
              rt.peekZ = corner.z;
            }
          }
          if (Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z) > 1.2) {
            moveTowards(rt.peekX, rt.peekZ, 5.8);
          } else {
            setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          }
        } else {
          rt.rageUntil = Math.max(rt.rageUntil, now + 9000);
          entity.state = lowHp || rt.actionPhase === 'lunge' ? 'lunge' : 'chase';
          const freneticSpeed = cfg.chaseSpeed + missingRatio * 3.2;
          moveTowards(nearestVisible.x, nearestVisible.z, freneticSpeed);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    default:
      return runNewEntityBehavior(ctx);
  }
}
