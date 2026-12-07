import * as THREE from 'three';
import {
  addEyePair,
  buildArticulatedBipedRig,
  createGLBEntityRig,
  defaultMonsterDeath,
  makeEntityMat,
} from './entityRigHelpers.js';
import type { EntityRig } from './entityRigs.js';

/** 22. The Rake: Humanoide esquelético com olhos brancos leitosos e garras longas */
export function createTheRakeRig(): EntityRig {
  const glb = createGLBEntityRig('monster_the_rake', {
    height: 1.85,
    animMode: 'crawler',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.2,
    clipMap: {
      idle: /\|search$/i,
      stalk: /\|search$/i,
      walk: /\|walk$/i,
      run: /\|run$/i,
      lunge: /\|standing run$/i,
      attack: [/\|screech$/i, /\|standing run$/i],
      special: /\|screech$/i,
      die: null,
    },
    emissiveColor: 0x26221e,
    emissiveIntensity: 0.16,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 1.85,
      bodyHex: 0xa89f91,
      limbHex: 0x8c8275,
      headHex: 0xc2b8a8,
      eyeHex: 0xffffff,
      torsoW: 0.34,
      armLen: 1.1,
    },
    ({ armL, armR }) => {
      const clawMat = makeEntityMat(0x27272a);
      const clawGeo = new THREE.ConeGeometry(0.03, 0.28, 4);
      const cL = new THREE.Mesh(clawGeo, clawMat);
      cL.rotation.x = Math.PI;
      cL.position.y = -1.2;
      const cR = cL.clone();
      armL.add(cL);
      armR.add(cR);
    },
  );
}

/** 23. SCP-610 (A Carne Que Odeia): Abominação esfolada "Devitalizer" de analog horror */
export function createScp610Rig(): EntityRig {
  const glb = createGLBEntityRig('monster_scp_610', {
    height: 2.45,
    animMode: 'giant',
    shaderMode: 'flesh_hulk',
    rigParams: { armDropRad: 0.24, shoulderY: 0.72, shoulderX: 0.13, armMinY: 0.24 },
    deathStyle: 'heavy_topple',
    twitchRate: 1.2,
    emissiveColor: 0x450a0a,
    emissiveIntensity: 0.24,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.35,
      bodyHex: 0x991b1b,
      limbHex: 0x7f1d1d,
      headHex: 0xb91c1c,
      eyeHex: 0xfef08a,
      torsoW: 0.72,
      torsoD: 0.52,
      emissiveHex: 0x450a0a,
      emissiveIntensity: 0.24,
    },
    ({ torso }) => {
      const tumorMat = makeEntityMat(0xdc2626, 0x7f1d1d, 0.25);
      for (const [tx, ty, tz, tr] of [
        [0.24, 0.55, 0.24, 0.22],
        [-0.22, 0.35, 0.22, 0.18],
        [0.12, 0.72, -0.2, 0.2],
      ]) {
        const t = new THREE.Mesh(new THREE.SphereGeometry(tr, 6, 5), tumorMat);
        t.position.set(tx, ty, tz);
        torso.add(t);
      }
    },
  );
}

/** 25. Deathmoth Fêmea: Mariposa colossal voadora (orientada -Z -> +Z!) */
export function createDeathmothQueenRig(): EntityRig {
  const glb = createGLBEntityRig('monster_deathmoth_queen', {
    height: 1.95,
    animMode: 'floating',
    shaderMode: 'moth_wings',
    yawOffset: Math.PI,
    deathStyle: 'aerial_plummet',
    twitchRate: 1.1,
    yOffset: 1.15,
    emissiveColor: 0x365314,
    emissiveIntensity: 0.26,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const bodyMat = makeEntityMat(0x3f2e22, 0x1c120b, 0.16);
  const acidMat = makeEntityMat(0xa3e635, 0x65a30d, 0.5);
  const wingMat = makeEntityMat(0x9ca3af, 0x374151, 0.18);
  wingMat.side = THREE.DoubleSide;

  const thorax = new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 0.55, 5, 7), bodyMat);
  thorax.position.y = 2.1;
  const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 7), acidMat);
  abdomen.scale.set(0.9, 1.35, 0.9);
  abdomen.position.set(0, 1.45, -0.18);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), bodyMat);
  head.position.set(0, 2.55, 0.14);
  addEyePair(head, 0.1, 0.04, 0.18, 0.055, 0xef4444);

  const wingGeo = new THREE.PlaneGeometry(1.35, 0.95);
  wingGeo.translate(0.68, 0, 0);
  const wingL = new THREE.Mesh(wingGeo, wingMat);
  wingL.position.set(0.2, 2.25, -0.1);
  const wingR = new THREE.Mesh(wingGeo, wingMat);
  wingR.scale.x = -1;
  wingR.position.set(-0.2, 2.25, -0.1);

  pivot.add(thorax, abdomen, head, wingL, wingR);

  return {
    root,
    deathDuration: 1.6,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 14.0 : 8.5;
      const flap = Math.sin(timeSec * f) * 0.65;
      wingL.rotation.y = flap;
      wingR.rotation.y = -flap;
      pivot.position.y = Math.sin(timeSec * 3.5) * 0.2;
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, false);
    },
  };
}

/** 26. Tiny (A Coisa do Nível 7): Leviatã abissal gigantesco (orientado -Z -> +Z boca pra frente!) */
export function createTinyLeviathanRig(): EntityRig {
  const glb = createGLBEntityRig('monster_tiny_leviathan', {
    height: 4.8,
    animMode: 'aquatic',
    shaderMode: 'serpent_slither',
    yawOffset: Math.PI,
    deathStyle: 'heavy_topple',
    twitchRate: 0.8,
    emissiveColor: 0x0f172a,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const paleMat = makeEntityMat(0xcbd5e1, 0x0f172a, 0.2);
  const mawMat = makeEntityMat(0x7f1d1d, 0x991b1b, 0.35);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const body = new THREE.Mesh(new THREE.ConeGeometry(1.15, 4.4, 8), paleMat);
  body.position.y = 2.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(1.05, 9, 8), paleMat);
  head.position.set(0, 4.15, 0.25);
  const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.68, 8, 7), mawMat);
  mouth.position.set(0, 3.85, 0.85);
  pivot.add(body, head, mouth);

  const eyeGeo = new THREE.SphereGeometry(0.12, 6, 5);
  for (const [ex, ey, ez] of [
    [-0.45, 4.45, 1.0],
    [0.45, 4.45, 1.0],
    [-0.65, 4.15, 0.88],
    [0.65, 4.15, 0.88],
    [0, 4.68, 0.92],
  ]) {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(ex, ey, ez);
    pivot.add(e);
  }

  return {
    root,
    deathDuration: 2.2,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 4.5 : 1.6;
      pivot.rotation.z = Math.sin(timeSec * f) * 0.08;
      pivot.position.y = Math.sin(timeSec * f * 1.3) * 0.22;
      mouth.scale.setScalar(state === 'chase' ? 1.2 : 0.9);
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 27. Ningen: Criptídeo antártico gigante branco (orientado +Z de frente com braços abertos!) */
export function createNingenRig(): EntityRig {
  const glb = createGLBEntityRig('monster_ningen', {
    height: 3.8,
    animMode: 'aquatic',
    shaderMode: 'serpent_slither',
    deathStyle: 'serpent_coil',
    twitchRate: 0.7,
    emissiveColor: 0x1e3a5f,
    emissiveIntensity: 0.2,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const whiteMat = makeEntityMat(0xe2e8f0, 0x38bdf8, 0.18);
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.68, 2.1, 6, 9), whiteMat);
  torso.position.y = 2.1;
  const tail = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.18, 0.8), whiteMat);
  tail.position.set(0, 0.25, -0.55);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.66, 9, 8), whiteMat);
  head.position.set(0, 3.35, 0.15);
  addEyePair(head, 0.28, 0.12, 0.56, 0.075, 0x09090b);

  const armGeo = new THREE.CylinderGeometry(0.11, 0.07, 1.9, 6);
  const armL = new THREE.Mesh(armGeo, whiteMat);
  armL.position.set(-0.95, 2.3, 0.25);
  armL.rotation.z = 0.45;
  const armR = new THREE.Mesh(armGeo, whiteMat);
  armR.position.set(0.95, 2.3, 0.25);
  armR.rotation.z = -0.45;

  pivot.add(torso, tail, head, armL, armR);

  return {
    root,
    deathDuration: 1.8,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 5.2 : 2.0;
      armL.rotation.x = Math.sin(timeSec * f) * 0.55;
      armR.rotation.x = -Math.sin(timeSec * f) * 0.55;
      pivot.position.y = Math.sin(timeSec * 2.2) * 0.16;
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, false);
    },
  };
}

/** 28. Abyssal Stalker (Nível 7 — Trevor Henderson 'Day 17 / The Wandering Faith Rig' com 10 animações!) */
export function createAbyssalAnglerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_abyssal_angler', {
    height: 3.1,
    animMode: 'giant',
    deathStyle: 'melt_sink',
    twitchRate: 1.0,
    clipMap: {
      idle: /\|0000$/i,
      stalk: /\|0200$/i,
      walk: /\|0200$/i,
      run: /\|0200$/i,
      lunge: /\|grabA$/i,
      attack: [/\|3000$/i, /\|3001$/i, /\|3002$/i, /\|grabB$/i],
      special: /\|3003$/i,
      die: null,
    },
    emissiveColor: 0x0e182a,
    emissiveIntensity: 0.24,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const darkMat = makeEntityMat(0x0f172a, 0x090d16, 0.16);
  const lureMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.62, 9, 8), darkMat);
  body.scale.set(1.0, 0.85, 1.35);
  body.position.y = 0.72;
  const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.035, 0.75, 5), darkMat);
  stalk.position.set(0, 1.35, 0.55);
  stalk.rotation.x = 0.7;
  const lure = new THREE.Mesh(new THREE.SphereGeometry(0.11, 7, 6), lureMat);
  lure.position.set(0, 1.62, 0.92);
  addEyePair(body, 0.24, 0.16, 0.54, 0.06, 0x38bdf8);

  pivot.add(body, stalk, lure);

  return {
    root,
    deathDuration: 1.4,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 9.0 : 2.2;
      pivot.position.y = Math.sin(timeSec * f) * 0.1;
      lure.scale.setScalar(0.85 + Math.sin(timeSec * 6.0) * 0.25);
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, false);
    },
  };
}

/** 29. SCP-3199: Híbrido grotesco e depenado de humano e ave */
export function createScp3199Rig(): EntityRig {
  const glb = createGLBEntityRig('monster_scp_3199', {
    height: 1.95,
    animMode: 'biped',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.2,
    clipMap: {
      idle: /3199_Idle/i,
      stalk: /3199_Walk/i,
      walk: /3199_Walk/i,
      run: /3199_Run/i,
      lunge: /3199_Run/i,
      attack: /3199_Attack/i,
      special: /3199_Hurt/i,
      die: /3199_Die/i,
    },
    emissiveColor: 0x292524,
    emissiveIntensity: 0.16,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 1.95,
      bodyHex: 0xe5d3c5,
      limbHex: 0xd6bfa9,
      headHex: 0xe5d3c5,
      eyeHex: 0x09090b,
      torsoW: 0.48,
      armLen: 0.65,
    },
    ({ head }) => {
      const beakMat = makeEntityMat(0x9ca3af);
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.28, 5), beakMat);
      beak.rotation.x = Math.PI / 2;
      beak.position.set(0, -0.02, 0.25);
      head.add(beak);
    },
  );
}

/** 30. Wendigo: Cadáver esquelético de 2.5m com costelas expostas e crânio de cervo (de-A-posed GPU!) */
export function createWendigoRig(): EntityRig {
  const glb = createGLBEntityRig('monster_wendigo', {
    height: 2.55,
    animMode: 'biped',
    shaderMode: 'broken_limp',
    rigParams: { armDropRad: 0.64, shoulderY: 0.67, shoulderX: 0.105, armMinY: 0.2 },
    deathStyle: 'convulse_collapse',
    twitchRate: 1.8,
    emissiveColor: 0x2b1212,
    emissiveIntensity: 0.18,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.55,
      bodyHex: 0x3f2e28,
      limbHex: 0x2b1e19,
      headHex: 0xe7e5e4,
      eyeHex: 0xef4444,
      torsoW: 0.36,
      armLen: 1.35,
      legLen: 1.25,
    },
    ({ torso, head }) => {
      const boneMat = makeEntityMat(0xe7e5e4);
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.04, 0.28), boneMat);
        rib.position.y = 0.28 + r * 0.15;
        torso.add(rib);
      }
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.36, 5), boneMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, -0.02, 0.24);
      head.add(snout);

      const antlerGeo = new THREE.CylinderGeometry(0.025, 0.04, 0.55, 5);
      for (const s of [-1, 1]) {
        const ant = new THREE.Mesh(antlerGeo, boneMat);
        ant.position.set(s * 0.22, 0.36, -0.02);
        ant.rotation.z = -s * 0.52;
        head.add(ant);
      }
    },
  );
}
