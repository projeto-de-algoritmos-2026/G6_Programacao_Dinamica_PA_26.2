import * as THREE from 'three';
import {
  addEyePair,
  buildArticulatedBipedRig,
  createGLBEntityRig,
  defaultMonsterDeath,
  makeEntityMat,
} from './entityRigHelpers.js';
import type { EntityRig } from './entityRigs.js';

/** 1. Skin-Stealer: Cadáver pálido vestindo pele humana frouxa e sangrenta */
export function createSkinStealerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_skin_stealer', {
    height: 2.15,
    animMode: 'biped',
    boneDriver: 'skin_stealer',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.6,
    emissiveColor: 0x3b1212,
    emissiveIntensity: 0.16,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.15,
      bodyHex: 0xd6b49c,
      limbHex: 0xc2937b,
      headHex: 0xe7d3c1,
      eyeHex: 0xfef08a,
      emissiveHex: 0x3b1212,
      emissiveIntensity: 0.16,
    },
    ({ torso, head }) => {
      const bloodMat = makeEntityMat(0x991b1b, 0x450a0a, 0.25);
      const tear = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.45, 0.28), bloodMat);
      tear.position.set(0.04, 0.48, 0.02);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.18), bloodMat);
      jaw.position.set(0, -0.14, 0.08);
      torso.add(tear);
      head.add(jaw);
    },
  );
}

/** 2. The Clump: Massa contorcida de dezenas de braços e mãos humanas */
export function createClumpRig(): EntityRig {
  const glb = createGLBEntityRig('monster_clump', {
    height: 1.75,
    animMode: 'ceiling',
    shaderMode: 'writhing_mass',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.4,
    emissiveColor: 0x2b1010,
    emissiveIntensity: 0.18,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const fleshMat = makeEntityMat(0x8c5a4f, 0x2b1010, 0.18);
  const coreMat = makeEntityMat(0x450a0a, 0x7f1d1d, 0.3);
  const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55, 1), coreMat);
  core.position.y = 1.05;
  pivot.add(core);

  const arms: THREE.Group[] = [];
  const armGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.85, 5);
  const handGeo = new THREE.SphereGeometry(0.09, 5, 4);
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const ang = (i / 14) * Math.PI * 2;
    const h = 0.7 + (i % 3) * 0.35;
    g.position.set(Math.cos(ang) * 0.42, h, Math.sin(ang) * 0.42);
    g.rotation.set((i % 2 === 0 ? 0.6 : -0.4), ang, 0.75);
    const m = new THREE.Mesh(armGeo, fleshMat);
    m.position.y = 0.4;
    const hand = new THREE.Mesh(handGeo, fleshMat);
    hand.position.y = 0.84;
    g.add(m, hand);
    pivot.add(g);
    arms.push(g);
  }

  return {
    root,
    deathDuration: 1.5,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 7.5 : 2.5;
      pivot.position.y = state === 'chase' ? Math.abs(Math.sin(timeSec * f)) * 0.22 : 0;
      for (let i = 0; i < arms.length; i++) {
        arms[i].rotation.x = Math.sin(timeSec * f + i * 1.1) * 0.45;
      }
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 3. Drowned Husk (Poolrooms — Backrooms Entity 38 Needlelimbs com animação!) */
export function createDrownedHuskRig(): EntityRig {
  const glb = createGLBEntityRig('monster_drowned_husk', {
    height: 2.35,
    animMode: 'aquatic',
    deathStyle: 'melt_sink',
    twitchRate: 1.45,
    clipMap: {
      idle: /mixamo/i,
      stalk: /mixamo/i,
      walk: /mixamo/i,
      run: /mixamo/i,
      lunge: /mixamo/i,
      die: null,
    },
    emissiveColor: 0x102826,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 1.9,
    bodyHex: 0x4d6b57,
    limbHex: 0x3b5446,
    headHex: 0x62806c,
    eyeHex: 0xd9f99d,
    torsoW: 0.56,
    torsoD: 0.38,
    emissiveHex: 0x132a24,
    emissiveIntensity: 0.2,
  });
}

/** 4. False Hydra (Poolrooms — Doctor Nowhere PSX Headless Macrocosm com 3 clips!) */
export function createFalseHydraRig(): EntityRig {
  const glb = createGLBEntityRig('monster_false_hydra', {
    height: 2.85,
    animMode: 'glide',
    yawOffset: Math.PI,
    deathStyle: 'melt_sink',
    twitchRate: 1.25,
    clipMap: {
      idle: /Idle\/Breath/i,
      stalk: /Idle\/Breath/i,
      walk: /Idle\/Breath/i,
      run: /Attack/i,
      lunge: /Attack/i,
      attack: /Attack/i,
      die: null,
    },
    emissiveColor: 0x262420,
    emissiveIntensity: 0.2,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const paleMat = makeEntityMat(0xd6cfc7, 0x2e2926, 0.16);
  const mouthMat = makeEntityMat(0x450a0a, 0x7f1d1d, 0.3);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.82, 0.75, 9), paleMat);
  base.position.y = 0.375;
  pivot.add(base);

  const necks: THREE.Group[] = [];
  const neckOffsets = [
    [0, 0.65, 0.1],
    [-0.4, 0.6, -0.1],
    [0.42, 0.6, -0.05],
    [0.05, 0.65, -0.35],
  ];
  neckOffsets.forEach(([nx, ny, nz], i) => {
    const g = new THREE.Group();
    g.position.set(nx, ny, nz);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 1.35 + (i % 2) * 0.35, 7), paleMat);
    neck.position.y = 0.68;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 7), paleMat);
    head.position.set(0, 1.4, 0.12);
    const maw = new THREE.Mesh(new THREE.SphereGeometry(0.16, 6, 5), mouthMat);
    maw.position.set(0, 1.34, 0.3);
    g.add(neck, head, maw);
    pivot.add(g);
    necks.push(g);
  });

  return {
    root,
    deathDuration: 1.7,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 4.2 : 1.6;
      for (let i = 0; i < necks.length; i++) {
        necks[i].rotation.x = Math.sin(timeSec * f + i * 1.4) * 0.25 + (state === 'chase' ? 0.25 : 0);
        necks[i].rotation.z = Math.cos(timeSec * (f * 0.8) + i * 2.0) * 0.22;
      }
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 5. Wretch (Nível ! — SCP-096 pálido esquelético com 27 animações reais!) */
export function createWretchRig(): EntityRig {
  const glb = createGLBEntityRig('monster_wretch', {
    height: 2.3,
    animMode: 'biped',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.9,
    clipMap: {
      idle: /DIdle/i,
      stalk: /ACalm/i,
      walk: /DWlk.*Forward$/i,
      run: /ARun.*Forward$/i,
      lunge: /AChrge/i,
      attack: [/ASwp1/i, /AGrpl/i],
      special: /AGate/i,
      die: null,
    },
    emissiveColor: 0x281e1e,
    emissiveIntensity: 0.18,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 1.95,
      bodyHex: 0x991b1b,
      limbHex: 0x7f1d1d,
      headHex: 0xb91c1c,
      eyeHex: 0xfef08a,
      torsoW: 0.34,
      emissiveHex: 0x3b0808,
      emissiveIntensity: 0.2,
    },
    ({ torso }) => {
      const boneMat = makeEntityMat(0xe7e5e4);
      for (let r = 0; r < 4; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.3), boneMat);
        rib.position.y = 0.25 + r * 0.14;
        torso.add(rib);
      }
    },
  );
}

/** 6. Hound: Humanoide quadrúpede esquelético com presas e cabelo negro (orientado +Z + cabeça presa ao pescoço!) */
export function createHoundRig(): EntityRig {
  const glb = createGLBEntityRig('monster_hound', {
    height: 1.4,
    animMode: 'crawler',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.0,
    yawOffset: -Math.PI / 2,
    attachNodes: [{ nodeName: 'FBHead', targetBoneName: 'Head_027' }],
    clipMap: {
      idle: [/idle smell air_BLODHUND$/i, /idle shake_BLODHUND$/i],
      stalk: /sneak fwd_BLODHUND$/i,
      walk: /trot fwd_BLODHUND$|walk fwd sniff_BLODHUND$/i,
      run: /sprint fwd_BLODHUND$|run fwd_BLODHUND$/i,
      lunge: /^BLODHUND\|jump_BLODHUND$/i,
      attack: [/^BLODHUND\|jump_BLODHUND$/i, /sprint fwd_BLODHUND$/i],
      special: /got scent harvest bark jump_BLODHUND$/i,
      die: null,
    },
    emissiveColor: 0x1c1917,
    emissiveIntensity: 0.14,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const skinMat = makeEntityMat(0x57534e, 0x1c1917, 0.14);
  const hairMat = makeEntityMat(0x09090b);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.36, 1.15), skinMat);
  body.position.y = 0.82;
  const head = new THREE.Group();
  head.position.set(0, 0.94, 0.68);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 7), skinMat);
  const mane = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.45, 7), hairMat);
  mane.rotation.x = -0.7;
  mane.position.set(0, 0.14, -0.06);
  head.add(skull, mane);
  addEyePair(head, 0.1, 0.04, 0.2, 0.045, 0xef4444);

  const legGeo = new THREE.CylinderGeometry(0.065, 0.045, 0.8, 5);
  const legs: THREE.Mesh[] = [];
  for (const [lx, lz] of [
    [-0.22, 0.44],
    [0.22, 0.44],
    [-0.22, -0.44],
    [0.22, -0.44],
  ]) {
    const leg = new THREE.Mesh(legGeo, skinMat);
    leg.position.set(lx, 0.4, lz);
    pivot.add(leg);
    legs.push(leg);
  }
  pivot.add(body, head);

  return {
    root,
    deathDuration: 1.4,
    update(_dtSec, timeSec, state, speed) {
      const f = state === 'chase' ? 11.0 : 4.0;
      const amp = speed > 0.3 ? 0.65 : 0.05;
      legs[0].rotation.x = Math.sin(timeSec * f) * amp;
      legs[1].rotation.x = -Math.sin(timeSec * f) * amp;
      legs[2].rotation.x = -Math.sin(timeSec * f) * amp;
      legs[3].rotation.x = Math.sin(timeSec * f) * amp;
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 7. Party Host: Massa tumoral gigante de carne fundida com sorrisos e tentáculos */
export function createPartyHostRig(): EntityRig {
  const glb = createGLBEntityRig('monster_party_host', {
    height: 2.8,
    animMode: 'giant',
    boneDriver: 'party_host',
    deathStyle: 'heavy_topple',
    twitchRate: 1.0,
    emissiveColor: 0x500724,
    emissiveIntensity: 0.24,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const fleshMat = makeEntityMat(0xbe185d, 0x500724, 0.26);
  const body = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 9), fleshMat);
  body.scale.set(1.1, 1.35, 1.0);
  body.position.y = 1.4;
  pivot.add(body);
  addEyePair(pivot, 0.34, 1.95, 1.02, 0.1, 0xfef08a);

  const tentGeo = new THREE.CylinderGeometry(0.08, 0.03, 1.35, 6);
  const tents: THREE.Mesh[] = [];
  for (let i = 0; i < 6; i++) {
    const t = new THREE.Mesh(tentGeo, fleshMat);
    const ang = (i / 6) * Math.PI * 2;
    t.position.set(Math.cos(ang) * 0.95, 1.15, Math.sin(ang) * 0.95);
    t.rotation.z = Math.cos(ang) * 0.55;
    pivot.add(t);
    tents.push(t);
  }

  return {
    root,
    deathDuration: 2.0,
    update(_dtSec, timeSec, state) {
      const pulse = 1 + Math.sin(timeSec * (state === 'chase' ? 5.0 : 2.0)) * 0.06;
      body.scale.set(1.1 * pulse, 1.35 / pulse, 1.0 * pulse);
      for (let i = 0; i < tents.length; i++) {
        tents[i].rotation.x = Math.sin(timeSec * 3.5 + i) * 0.35;
      }
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 8. Cartoon Cat: Criatura elástica escura estilo desenho antigo com braços longos */
export function createCartoonCatRig(): EntityRig {
  const glb = createGLBEntityRig('monster_cartoon_cat', {
    height: 2.55,
    animMode: 'biped',
    deathStyle: 'melt_sink',
    twitchRate: 1.0,
    clipMap: {
      idle: [/\|idle$/i, /\|taunt1$/i],
      stalk: /\|walk$/i,
      walk: /\|walk_angry$/i,
      run: /\|run_angry$/i,
      lunge: /\|run$/i,
      attack: [/\|slap1$/i, /\|slap2$/i, /\|attack1$/i, /\|attack2$/i, /\|attack3$/i],
      special: [/\|taunt1$/i, /\|execution1$/i, /\|execution5$/i],
      die: /\|fall$/i,
    },
    emissiveColor: 0x141418,
    emissiveIntensity: 0.16,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.55,
      bodyHex: 0x09090d,
      limbHex: 0x09090d,
      headHex: 0x09090d,
      eyeHex: 0xffffff,
      torsoW: 0.32,
      armLen: 1.55,
      emissiveHex: 0x09090d,
      emissiveIntensity: 0.15,
    },
    ({ head, armL, armR }) => {
      const earMat = makeEntityMat(0x09090d);
      const grinMat = new THREE.MeshBasicMaterial({ color: 0xfef2f2 });
      const earGeo = new THREE.ConeGeometry(0.1, 0.22, 5);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, earMat);
        ear.position.set(s * 0.16, 0.26, 0);
        ear.rotation.z = -s * 0.25;
        head.add(ear);
      }
      const grin = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.025, 5, 10, Math.PI), grinMat);
      grin.rotation.z = Math.PI;
      grin.position.set(0, -0.05, 0.2);
      head.add(grin);

      const gloveMat = makeEntityMat(0xf8fafc, 0xcbd5e1, 0.2);
      const gloveGeo = new THREE.SphereGeometry(0.11, 6, 5);
      const gL = new THREE.Mesh(gloveGeo, gloveMat);
      gL.position.y = -1.55;
      const gR = gL.clone();
      armL.add(gL);
      armR.add(gR);
    },
  );
}

/** 9. Bridge Worm: Verme pálido com película facial triste que precisa rasgar/abrir para revelar o crânio sangrento antes de avançar */
export function createBridgeWormRig(): EntityRig {
  const glb = createGLBEntityRig('monster_bridge_worm', {
    height: 2.2,
    animMode: 'crawler',
    shaderMode: 'serpent_slither',
    deathStyle: 'serpent_coil',
    twitchRate: 1.5,
    emissiveColor: 0x3b1818,
    emissiveIntensity: 0.2,
  });
  if (glb) {
    // Object_3 (`bridge_worm_cover`) é exatamente a película facial pálida sobre o rosto real (`Object_4`)!
    // Envolvemos num pivô na nuca/topo da película para ela abrir/dobrar para trás durante o 'windup' antes do avanço.
    const coverObj = glb.root.getObjectByName('Object_3');
    let coverHinge: THREE.Group | null = null;
    if (coverObj && coverObj.parent) {
      if ((coverObj as THREE.Mesh).isMesh) {
        const mats = Array.isArray((coverObj as THREE.Mesh).material)
          ? ((coverObj as THREE.Mesh).material as THREE.Material[])
          : [(coverObj as THREE.Mesh).material as THREE.Material];
        for (let i = 0; i < mats.length; i++) {
          if (mats[i]) mats[i].side = THREE.DoubleSide;
        }
      }
      const parent = coverObj.parent;
      coverHinge = new THREE.Group();
      coverHinge.name = 'bridge_worm_flap_hinge';
      // Espaço local do OBJ (-Y = frente do focinho, +Y = pescoço, +Z = topo da cabeça)
      coverHinge.position.set(0, -6.2, 13.4);
      parent.add(coverHinge);
      coverHinge.add(coverObj);
      coverObj.position.set(0, 6.2, -13.4);
    }

    let flapOpen = 0;
    const baseUpdate = glb.update;
    const baseDeath = glb.updateDeath;
    return {
      root: glb.root,
      deathDuration: glb.deathDuration,
      update(dtSec, timeSec, state, speed, distToPlayer) {
        baseUpdate(dtSec, timeSec, state, speed, distToPlayer);
        if (!coverHinge) return;

        const isWindup = state === 'windup';
        const isOpenState = state === 'chase' || state === 'lunge' || state === 'attack';
        const target = isOpenState ? 1.0 : isWindup ? 0.92 : 0.0;
        const rate = isWindup ? 2.6 : isOpenState ? 7.5 : 3.2;
        flapOpen = THREE.MathUtils.lerp(flapOpen, target, Math.min(1, dtSec * rate));

        const peelJitter = isWindup
          ? Math.sin(timeSec * 46) * 0.14 * (1 - flapOpen * 0.35)
          : isOpenState
            ? Math.sin(timeSec * 14) * 0.04
            : 0;

        // Dobra e retrai a película pálida para cima e para trás sobre o pescoço, escancarando a boca sangrenta!
        coverHinge.rotation.x = -flapOpen * 1.98 + peelJitter;
        coverHinge.rotation.z = isWindup ? Math.sin(timeSec * 33) * 0.08 : 0;
        coverHinge.position.set(0, -6.2 + flapOpen * 4.4, 13.4 + flapOpen * 1.1);
        coverHinge.scale.set(
          1 + flapOpen * 0.14,
          1 - flapOpen * 0.44,
          1 - flapOpen * 0.36,
        );
      },
      updateDeath(dtSec, timeSec, ctx) {
        baseDeath?.(dtSec, timeSec, ctx);
        if (coverHinge) {
          const prog = ctx.elapsed / Math.max(0.01, ctx.duration);
          const limp = Math.min(1, prog * 1.6);
          const open = THREE.MathUtils.lerp(flapOpen, 0.35, limp);
          coverHinge.rotation.x = -open * 1.98;
          coverHinge.position.set(0, -6.2 + open * 4.4, 13.4 + open * 1.1);
          coverHinge.scale.set(1 + open * 0.14, 1 - open * 0.44, 1 - open * 0.36);
        }
      },
    };
  }

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const skinMat = makeEntityMat(0xe5ddd5, 0x3b332d, 0.18);
  const mawMat = makeEntityMat(0x7f1d1d, 0x991b1b, 0.35);
  const segs: THREE.Mesh[] = [];
  for (let i = 0; i < 5; i++) {
    const r = 0.34 - i * 0.03;
    const s = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 7), skinMat);
    s.position.set(0, 0.42 + i * 0.36, -i * 0.14);
    pivot.add(s);
    segs.push(s);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.36, 9, 8), mawMat);
  head.position.set(0, 1.95, 0.12);
  pivot.add(head);
  addEyePair(head, 0.14, 0.08, 0.31, 0.06, 0xfef08a);

  return {
    root,
    deathDuration: 1.5,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 9.0 : 2.5;
      for (let i = 0; i < segs.length; i++) {
        segs[i].position.x = Math.sin(timeSec * f + i * 0.8) * 0.14;
      }
      head.position.x = Math.sin(timeSec * f) * 0.14;
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 10. Elder Mimic (Vita Carnis): Humanoide sem pele, puro músculo vermelho brilhante */
export function createVitaMimicRig(): EntityRig {
  const glb = createGLBEntityRig('monster_vita_mimic', {
    height: 2.3,
    animMode: 'biped',
    boneDriver: 'vita_mimic',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.7,
    emissiveColor: 0x450a0a,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.3,
    bodyHex: 0xb91c1c,
    limbHex: 0x991b1b,
    headHex: 0xdc2626,
    eyeHex: 0xffffff,
    torsoW: 0.36,
    armLen: 1.2,
    legLen: 1.15,
    emissiveHex: 0x450a0a,
    emissiveIntensity: 0.22,
  });
}
