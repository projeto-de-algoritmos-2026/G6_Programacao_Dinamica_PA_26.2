import * as THREE from 'three';
import {
  addEyePair,
  buildArticulatedBipedRig,
  createGLBEntityRig,
  defaultMonsterDeath,
  makeEntityMat,
} from './entityRigHelpers.js';
import type { EntityRig } from './entityRigs.js';

/** 31. Ophanim / Anjo Biblicamente Preciso (Nível 9 — 13 Angels): anéis alados com olho central! */
export function createWeepingAngelRig(): EntityRig {
  const glb = createGLBEntityRig('monster_weeping_angel', {
    height: 2.4,
    animMode: 'floating',
    yawOffset: Math.PI / 2,
    yOffset: 0.6,
    deathStyle: 'shatter_twitch',
    twitchRate: 1.0,
    clipMap: {
      idle: /Empty/i,
      stalk: /Empty/i,
      walk: /Empty/i,
      run: /Empty/i,
      lunge: /Empty/i,
      die: null,
    },
    emissiveColor: 0x5c4714,
    emissiveIntensity: 0.32,
    bloodOnDeath: false,
  });
  if (glb) {
    // Anima os anéis/asas concêntricos do Ophanim (nós Cube.*) girando em eixos ortogonais suaves!
    const wingNodes: Array<{ obj: THREE.Object3D; baseRot: THREE.Euler }> = [];
    const rootNode = glb.root.getObjectByName('RootNode');
    if (rootNode) {
      rootNode.children.forEach((ch) => {
        wingNodes.push({ obj: ch, baseRot: ch.rotation.clone() });
      });
    }
    const baseUpdate = glb.update;
    return {
      root: glb.root,
      deathDuration: glb.deathDuration,
      update(dtSec, timeSec, state, speed, distToPlayer) {
        baseUpdate(dtSec, timeSec, state, speed, distToPlayer);
        const aggro = state === 'chase' || state === 'lunge' || state === 'attack' || state === 'windup';
        const spin = aggro ? 2.1 : 0.75;
        for (let i = 0; i < wingNodes.length; i++) {
          const w = wingNodes[i];
          const dir = i % 2 === 0 ? 1 : -1;
          w.obj.rotation.x = w.baseRot.x + Math.sin(timeSec * spin + i * 0.7) * 0.22 * dir;
          w.obj.rotation.y = w.baseRot.y + Math.cos(timeSec * spin * 0.8 + i * 0.5) * 0.18;
        }
      },
      updateDeath: glb.updateDeath,
    };
  }

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  const goldMat = makeEntityMat(0xd4a13e, 0x713f12, 0.35);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.08, 6, 16), goldMat);
  ring1.position.y = 1.6;
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.07, 6, 16), goldMat);
  ring2.position.y = 1.6;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.32, 9, 8), new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
  eye.position.y = 1.6;
  pivot.add(ring1, ring2, eye);
  return {
    root,
    deathDuration: 1.6,
    update(_dtSec, timeSec) {
      ring1.rotation.set(timeSec * 1.1, timeSec * 0.7, 0);
      ring2.rotation.set(-timeSec * 0.9, timeSec * 1.3, 0.6);
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, false);
    },
  };
}

/** 32. Country Road Creature (Nível 9 — Trevor Henderson, 9 animações reais!) */
export function createSleepReaperRig(): EntityRig {
  const glb = createGLBEntityRig('monster_sleep_reaper', {
    height: 2.65,
    animMode: 'biped',
    deathStyle: 'heavy_topple',
    twitchRate: 1.25,
    clipMap: {
      idle: /\|Idle$/i,
      stalk: /\|Walk$/i,
      walk: /\|Walk$/i,
      run: /\|Run$/i,
      lunge: /\|Attack$/i,
      attack: [/\|Attack$/i, /\|grabA$/i],
      die: null,
    },
    emissiveColor: 0x161922,
    emissiveIntensity: 0.2,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.65,
    bodyHex: 0x272a32,
    limbHex: 0x1c1e24,
    headHex: 0x363a45,
    eyeHex: 0xfcd34d,
  });
}

/** 33. Living House / House Head (Nível 9 — Trevor Henderson com 9 animações reais!) */
export function createNightGhoulRig(): EntityRig {
  const glb = createGLBEntityRig('monster_night_ghoul', {
    height: 2.35,
    animMode: 'crawler',
    deathStyle: 'heavy_topple',
    twitchRate: 1.0,
    clipMap: {
      idle: /\|idle$/i,
      stalk: /\|walk$/i,
      walk: /\|walk$/i,
      run: /\|run$/i,
      lunge: /\|reveal$/i,
      attack: [/\|attack1$/i, /\|attack2$/i, /\|attack3$/i, /\|attack4$/i],
      special: /\|reveal$/i,
      die: null,
    },
    emissiveColor: 0x2a1f10,
    emissiveIntensity: 0.24,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.15,
    bodyHex: 0x5c4b3c,
    limbHex: 0x45372b,
    headHex: 0x736150,
    eyeHex: 0xfef08a,
    torsoW: 0.36,
    armLen: 1.15,
  });
}

/** 34. The Rolling Giant (Nível 33 — Kane Pixels: The Oldest View!) */
export function createMemoryPhantomRig(): EntityRig {
  const glb = createGLBEntityRig('monster_memory_phantom', {
    height: 2.85,
    animMode: 'glide',
    shaderMode: 'corpse_sway',
    deathStyle: 'heavy_topple',
    twitchRate: 0.6,
    emissiveColor: 0x241e18,
    emissiveIntensity: 0.16,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.2, 0.7), makeEntityMat(0x27272a));
  body.position.y = 1.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 8), makeEntityMat(0xe5d3c5));
  head.position.y = 2.45;
  addEyePair(head, 0.14, 0.05, 0.36, 0.055, 0x09090b);
  pivot.add(body, head);
  return {
    root,
    deathDuration: 1.8,
    update(_dtSec, timeSec, state) {
      pivot.rotation.z = state === 'chase' ? Math.sin(timeSec * 8) * 0.04 : 0;
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, false);
    },
  };
}

/** 35. Bonesworth (Nível 33 — Trevor Henderson esqueleto de rosto partido com 8 animações reais!) */
export function createMallSkeletonRig(): EntityRig {
  const glb = createGLBEntityRig('monster_mall_skeleton', {
    height: 2.3,
    animMode: 'biped',
    deathStyle: 'shatter_twitch',
    twitchRate: 1.1,
    clipMap: {
      idle: /\|0000$/i,
      stalk: /\|0200$/i,
      walk: /\|0200$/i,
      run: /\|0500$/i,
      lunge: /\|grabA$/i,
      attack: [/\|3000$/i, /\|3001$/i, /\|grabB$/i],
      special: /\|grabC$/i,
      die: null,
    },
    emissiveColor: 0x26201a,
    emissiveIntensity: 0.2,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.1,
    bodyHex: 0xc2b29b,
    limbHex: 0xa89882,
    headHex: 0xd6c8b2,
    torsoW: 0.34,
    bloodOnDeath: false,
  });
}

/** 36. Milkwalker Ambassador (Nível 33 — Trevor Henderson com 12 animações reais!) */
export function createAtriumMimicRig(): EntityRig {
  const glb = createGLBEntityRig('monster_atrium_mimic', {
    height: 2.75,
    animMode: 'biped',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.0,
    clipMap: {
      idle: /\|idle$/i,
      stalk: /\|walk$/i,
      walk: /\|walk$/i,
      run: /\|run$/i,
      lunge: /\|grab$/i,
      attack: [/\|attack1$/i, /\|attack2$/i, /\|fast_combo$/i, /\|stomp1$/i],
      special: /\|lost_helmet$/i,
      die: null,
    },
    emissiveColor: 0x2c1010,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.55,
    bodyHex: 0x09090b,
    limbHex: 0x09090b,
    headHex: 0x18181b,
    eyeHex: 0xf8fafc,
    torsoW: 0.3,
    armLen: 1.35,
    bloodOnDeath: false,
  });
}

/** 37. Espantalho Macabro da Estufa (Nível 150 — Creepy Horror Scarecrow animado!) */
export function createSunScarecrowRig(): EntityRig {
  const glb = createGLBEntityRig('monster_sun_scarecrow', {
    height: 2.4,
    animMode: 'biped',
    deathStyle: 'heavy_topple',
    twitchRate: 1.7,
    clipMap: {
      idle: /Unsteady_Walk/i,
      stalk: /Unsteady_Walk/i,
      walk: /Unsteady_Walk/i,
      run: /Unsteady_Walk/i,
      lunge: /Unsteady_Walk/i,
      die: null,
    },
    emissiveColor: 0x382810,
    emissiveIntensity: 0.2,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.4,
    bodyHex: 0x5c4628,
    limbHex: 0x45321a,
    headHex: 0x856d49,
    eyeHex: 0x18181b,
    bloodOnDeath: false,
  });
}

/** 38. O Sorriso da Luz (Nível 150 — Smily Horror Monster animado!) */
export function createVenusMawRig(): EntityRig {
  const glb = createGLBEntityRig('monster_venus_maw', {
    height: 2.15,
    animMode: 'crawler',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.9,
    clipMap: {
      idle: /ArmatureAction/i,
      stalk: /ArmatureAction/i,
      walk: /ArmatureAction/i,
      run: /ArmatureAction/i,
      lunge: /ArmatureAction/i,
      die: null,
    },
    emissiveColor: 0x3b1214,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.15,
    bodyHex: 0xc29892,
    limbHex: 0xa67c76,
    headHex: 0xd4aaa4,
    eyeHex: 0x09090b,
    torsoW: 0.42,
  });
}

/** 39. Dread Roach (Nível 150 — Trevor Henderson barata colossal com 10 animações reais!) */
export function createSunMantisRig(): EntityRig {
  const glb = createGLBEntityRig('monster_sun_mantis', {
    height: 2.15,
    animMode: 'crawler',
    deathStyle: 'shatter_twitch',
    twitchRate: 1.1,
    clipMap: {
      idle: /\|idle$/i,
      stalk: /\|walk$/i,
      walk: /\|walk$/i,
      run: /\|fly$/i,
      lunge: /\|grab$/i,
      attack: [/\|attack1$/i, /\|attack2$/i, /\|attack3$/i, /\|attack_acid$/i],
      special: /\|attack_acid$/i,
      die: null,
    },
    emissiveColor: 0x261408,
    emissiveIntensity: 0.2,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.35,
    bodyHex: 0x18181b,
    limbHex: 0x09090b,
    headHex: 0x18181b,
    eyeHex: 0xef4444,
    torsoW: 0.42,
    bloodOnDeath: false,
  });
}
