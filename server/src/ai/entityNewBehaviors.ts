import { resolveCircleGridCollision } from '@spritebreach/shared';
import { playerLookDot } from './entityRegistry.js';
import type { BehaviorStepContext } from './entityExtraBehaviors.js';

/**
 * IAs 100% únicas de Analog Horror para as 9 espécies das 3 novas zonas (Nível 9, Nível 33 e Nível 150).
 * ZERO mecânica duplicada com o Manequim ou outras criaturas existentes!
 */
export function runNewEntityBehavior(ctx: BehaviorStepContext): boolean {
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
    anyPlayerLookingAtMe,
    getPlayerSensory,
    moveTowards,
    doStandardPatrol,
    onDamagePlayer,
    setAttackTarget,
    setDesiredYaw,
    triggerAttackAnim,
  } = ctx;

  switch (kind) {
    // 1. OPHANIM / ANJO BIBLICAMENTE PRECISO (weeping_angel — Nível 9, 13 Angels):
    // "Glória Ofuscante": paira lentamente; olhar diretamente para ele (< 18m) queima stamina e causa
    // dano psíquico contínuo — obriga o jogador a desviar o olhar / olhar para o lado para passar!
    case 'weeping_angel': {
      if (nearestVisible) {
        const look = playerLookDot(nearestVisible, entity.x, entity.z);
        if (look > 0.65 && nearestVisibleDist < 18) {
          entity.state = 'windup';
          rt.stareSec += dtSec;
          nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 22 * dtSec);
          if (rt.stareSec >= 0.85) {
            rt.stareSec = 0;
            onDamagePlayer(nearestVisible, 14, 'Ophanim');
          }
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        } else {
          rt.stareSec = Math.max(0, rt.stareSec - dtSec * 1.4);
          entity.state = 'stalk';
          // Flutua em ritmo solene aproximando-se devagar enquanto você desvia o olhar
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed, Math.sin(now * 0.0018) * 0.25);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'patrol';
        moveTowards(rt.targetX, rt.targetZ, cfg.patrolSpeed + 1.2);
      } else {
        rt.stareSec = 0;
        doStandardPatrol(14, cfg.patrolSpeed);
      }
      return true;
    }

    // 2. COUNTRY ROAD CREATURE — TREVOR HENDERSON (sleep_reaper — Nível 9, 13 Angels):
    // "Caçador da Escuridão Total": fica lento e cauteloso se o jogador mantiver a lanterna ACESA,
    // mas se a lanterna estiver apagada entra em caçada frenética com investidas pesadas!
    case 'sleep_reaper': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 1050;
          triggerAttackAnim(650);
        }
      } else if (rt.actionPhase === 'lunge') {
        entity.state = 'lunge';
        if (nearestVisible) {
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 1.52);
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'recover';
          rt.actionPhaseUntil = now + 950;
        }
      } else if (rt.actionPhase === 'recover') {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.actionPhaseUntil) rt.actionPhase = 'idle';
      } else if (nearestVisible) {
        const sensory = getPlayerSensory(nearestVisible.id);
        if (sensory.flashlightOn && nearestVisibleDist > 5.0 && now >= rt.rageUntil) {
          // Luz acesa mantém a criatura hesitante e lenta à distância
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.patrolSpeed * 1.15, rt.flankSign * 0.3);
        } else if (nearestVisibleDist < 7.8 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 520;
          rt.specialCooldownUntil = now + 5000;
        } else {
          entity.state = 'chase';
          const darkMul = sensory.flashlightOn ? 1.0 : 1.48;
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * darkMul);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed);
      } else {
        doStandardPatrol(14, cfg.patrolSpeed);
      }
      return true;
    }

    // 3. SKINWALKER SUBURBANO (night_ghoul — Nível 9, 13 Angels):
    // "Espelho de Movimento (Superhot Horror)": só se move no instante em que o jogador se move!
    // Se o jogador ficar totalmente parado, trava inclinando a cabeça ouvindo; se correr, sprinta mais rápido!
    case 'night_ghoul': {
      if (nearestVisible) {
        const sensory = getPlayerSensory(nearestVisible.id);
        const playerSpeed = Math.hypot(sensory.vx, sensory.vz);
        const forcedRage = now < rt.rageUntil;
        if (playerSpeed < 0.45 && !forcedRage && nearestVisibleDist > 2.4) {
          entity.state = 'frozen';
          setAttackTarget(null, Infinity);
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        } else {
          entity.state = playerSpeed > 6.5 || forcedRage ? 'lunge' : 'chase';
          const mirrorSpeed = Math.max(cfg.patrolSpeed, Math.min(cfg.chaseSpeed * 1.25, playerSpeed * 1.22));
          moveTowards(nearestVisible.x, nearestVisible.z, forcedRage ? cfg.chaseSpeed : mirrorSpeed, rt.flankSign * 0.18);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.85);
      } else {
        doStandardPatrol(11, cfg.patrolSpeed);
      }
      return true;
    }

    // 4. THE ROLLING GIANT — KANE PIXELS (memory_phantom — Nível 33, Shopping Infinito):
    // "Inércia Imparável Sobre Rodas": ganha momento em retas nos corredores largos do shopping e
    // derrapa / desacelera drasticamente ao tentar fazer curvas fechadas em esquinas e pilares!
    case 'memory_phantom': {
      if (nearestVisible) {
        const dx = nearestVisible.x - entity.x;
        const dz = nearestVisible.z - entity.z;
        const len = Math.max(0.01, Math.hypot(dx, dz));
        const wantX = dx / len;
        const wantZ = dz / len;

        if (Math.hypot(rt.chargeDirX, rt.chargeDirZ) < 0.1) {
          rt.chargeDirX = wantX;
          rt.chargeDirZ = wantZ;
        }
        // Giro pesado sobre rodinhas: curva devagar, perdendo momento quando o ângulo muda bruscamente
        const align = rt.chargeDirX * wantX + rt.chargeDirZ * wantZ;
        const turnRate = Math.min(1, dtSec * 1.65);
        rt.chargeDirX += (wantX - rt.chargeDirX) * turnRate;
        rt.chargeDirZ += (wantZ - rt.chargeDirZ) * turnRate;
        const nLen = Math.max(0.01, Math.hypot(rt.chargeDirX, rt.chargeDirZ));
        rt.chargeDirX /= nLen;
        rt.chargeDirZ /= nLen;

        if (align > 0.82) {
          rt.stareSec = Math.min(1.0, rt.stareSec + dtSec * 0.65);
        } else {
          rt.stareSec = Math.max(0.0, rt.stareSec - dtSec * 1.3);
        }
        const rollSpeed = 3.2 + rt.stareSec * (cfg.chaseSpeed - 3.2);
        entity.state = rt.stareSec > 0.65 ? 'lunge' : 'chase';
        const step = rollSpeed * dtSec;
        const res = resolveCircleGridCollision(
          map,
          entity.x + rt.chargeDirX * step,
          entity.z + rt.chargeDirZ * step,
          0.55,
        );
        entity.x = res.x;
        entity.z = res.z;
        setDesiredYaw(Math.atan2(rt.chargeDirX, rt.chargeDirZ));
      } else if (now < rt.alertedUntil) {
        rt.stareSec = Math.max(0, rt.stareSec - dtSec);
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.65);
      } else {
        rt.stareSec = 0;
        doStandardPatrol(14, cfg.patrolSpeed);
      }
      return true;
    }

    // 5. MANEQUIM DE VITRINE ESQUECIDO (mall_skeleton — Nível 33, Shopping Infinito):
    // "Eco de Memória em Delay": grava a posição do jogador a cada 2.4s e persegue onde você ESTEVE,
    // fechando rotas de retorno como uma memória atrasada (só avança direto se encurralar < 4.8m)!
    case 'mall_skeleton': {
      if (nearestVisible) {
        if (now >= rt.peekRetargetAt || Math.hypot(rt.peekX, rt.peekZ) < 0.1) {
          rt.peekRetargetAt = now + 2400;
          rt.peekX = nearestVisible.x;
          rt.peekZ = nearestVisible.z;
        }
        if (nearestVisibleDist < 4.8) {
          entity.state = 'lunge';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        } else {
          entity.state = 'chase';
          const dEcho = Math.hypot(rt.peekX - entity.x, rt.peekZ - entity.z);
          if (dEcho > 1.0) {
            moveTowards(rt.peekX, rt.peekZ, cfg.chaseSpeed * 0.92);
          } else {
            entity.state = 'stalk';
            setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
          }
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.8);
      } else {
        doStandardPatrol(10, cfg.patrolSpeed);
      }
      return true;
    }

    // 6. PSX CONE ZONE — DOCTOR NOWHERE (atrium_mimic — Nível 33, Shopping Infinito):
    // "Pulso de Distorção / Lobotomia": aproxima-se emitindo estática; entra em windup (1.0s)
    // carregando um pulso mental de 9.5m que drena stamina e fere (interrompível com tiro crítico!).
    case 'atrium_mimic': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          setDesiredYaw(Math.atan2(nearestVisible.x - entity.x, nearestVisible.z - entity.z));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'recover';
          rt.actionPhaseUntil = now + 1100;
          triggerAttackAnim(600);
          if (nearestVisible && nearestVisibleDist <= 9.5) {
            nearestVisible.stamina = Math.max(0, nearestVisible.stamina - 45);
            onDamagePlayer(nearestVisible, 18, 'Cone Zone');
          }
        }
      } else if (rt.actionPhase === 'recover') {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.actionPhaseUntil) rt.actionPhase = 'idle';
      } else if (nearestVisible) {
        if (nearestVisibleDist < 8.8 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 1000;
          rt.specialCooldownUntil = now + 5600;
        } else {
          entity.state = 'chase';
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.85);
      } else {
        doStandardPatrol(11, cfg.patrolSpeed);
      }
      return true;
    }

    // 7. ESPANTALHO MACABRO DA ESTUFA (sun_scarecrow — Nível 150, Living in the Sunlight):
    // "Guardião de Território Sanguíneo": vigia um raio de 16m do seu posto; entra em corridas em
    // zigue-zague contra invasores e fica muito mais rápido contra jogadores feridos (hp < 65),
    // recuando ao posto se a presa escapar do seu território!
    case 'sun_scarecrow': {
      const distHome = Math.hypot(entity.x - rt.homeX, entity.z - rt.homeZ);
      if (nearestVisible && (distHome < 17 || now < rt.rageUntil)) {
        const preyWounded = nearestVisible.hp < 65;
        entity.state = preyWounded ? 'lunge' : 'chase';
        const zig = Math.sin(now * 0.0075) * 0.42 * rt.flankSign;
        const spd = preyWounded ? cfg.chaseSpeed * 1.2 : cfg.chaseSpeed;
        moveTowards(nearestVisible.x, nearestVisible.z, spd, zig);
      } else if (distHome > 1.4) {
        entity.state = 'patrol';
        moveTowards(rt.homeX, rt.homeZ, 4.4);
      } else {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
      }
      return true;
    }

    // 8. O SORRISO DA LUZ — SMILY HORROR MONSTER (venus_maw — Nível 150, Living in the Sunlight):
    // "Predador de Fuga (Não Dê as Costas!)": quanto mais você foge virando as costas, mais rápido
    // ele dispara (12.2 m/s); mas se você recuar encarando ele de frente, ele hesita e desacelera!
    case 'venus_maw': {
      if (nearestVisible) {
        const look = playerLookDot(nearestVisible, entity.x, entity.z);
        if (look > 0.65 && anyPlayerLookingAtMe) {
          entity.state = 'stalk';
          moveTowards(nearestVisible.x, nearestVisible.z, 3.4, rt.flankSign * 0.25);
        } else {
          entity.state = look < 0.15 ? 'lunge' : 'chase';
          const fearMul = look < 0.15 ? 1.45 : 1.05;
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * fearMul);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.9);
      } else {
        doStandardPatrol(12, cfg.patrolSpeed);
      }
      return true;
    }

    // 9. MOTHMAN PSX (sun_mantis — Nível 150, Living in the Sunlight):
    // "Mergulho Aéreo em Órbita": orbita em distância média (9–14m) trocando de flanco; entra em
    // windup travando a direção e mergulha em linha reta fulminante a 14.5 m/s!
    case 'sun_mantis': {
      if (rt.actionPhase === 'windup') {
        entity.state = 'windup';
        setAttackTarget(null, Infinity);
        if (nearestVisible) {
          const dx = nearestVisible.x - entity.x;
          const dz = nearestVisible.z - entity.z;
          const len = Math.max(0.01, Math.hypot(dx, dz));
          rt.chargeDirX = dx / len;
          rt.chargeDirZ = dz / len;
          setDesiredYaw(Math.atan2(dx, dz));
        }
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'lunge';
          rt.actionPhaseUntil = now + 760;
          triggerAttackAnim(600);
        }
      } else if (rt.actionPhase === 'lunge') {
        entity.state = 'lunge';
        const step = cfg.chaseSpeed * 1.58 * dtSec;
        const resolved = resolveCircleGridCollision(
          map,
          entity.x + rt.chargeDirX * step,
          entity.z + rt.chargeDirZ * step,
          0.48,
        );
        entity.x = resolved.x;
        entity.z = resolved.z;
        if (now >= rt.actionPhaseUntil) {
          rt.actionPhase = 'recover';
          rt.actionPhaseUntil = now + 900;
          rt.flankSign = -rt.flankSign;
        }
      } else if (rt.actionPhase === 'recover') {
        entity.state = 'stalk';
        setAttackTarget(null, Infinity);
        if (now >= rt.actionPhaseUntil) rt.actionPhase = 'idle';
      } else if (nearestVisible) {
        if (nearestVisibleDist < 12.5 && nearestVisibleDist > 3.2 && now >= rt.specialCooldownUntil) {
          rt.actionPhase = 'windup';
          rt.actionPhaseUntil = now + 560;
          rt.specialCooldownUntil = now + 4800;
        } else {
          entity.state = 'stalk';
          const orbitStrafe = nearestVisibleDist < 9.0 ? rt.flankSign * 0.95 : rt.flankSign * 0.55;
          moveTowards(nearestVisible.x, nearestVisible.z, cfg.chaseSpeed * 0.82, orbitStrafe);
        }
      } else if (now < rt.alertedUntil) {
        entity.state = 'chase';
        moveTowards(rt.targetX, rt.targetZ, cfg.chaseSpeed * 0.85);
      } else {
        doStandardPatrol(13, cfg.patrolSpeed);
      }
      return true;
    }

    default:
      return false;
  }
}
