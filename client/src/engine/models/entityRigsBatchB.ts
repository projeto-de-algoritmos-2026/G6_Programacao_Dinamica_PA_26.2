import * as THREE from 'three';
import {
  addEyePair,
  buildArticulatedBipedRig,
  createGLBEntityRig,
  defaultMonsterDeath,
  makeEntityMat,
} from './entityRigHelpers.js';
import type { EntityRig } from './entityRigs.js';

/** 11. The Animation (Nível 94): Boneco deformado de argila em stop-motion (levantado deitado -> +Z!) */
export function createAnimationHeadRig(): EntityRig {
  const glb = createGLBEntityRig('monster_animation_head', {
    height: 2.0,
    animMode: 'stopmotion',
    shaderMode: 'claymation_squash',
    pitchOffset: -Math.PI / 2,
    yawOffset: -Math.PI / 2,
    rigParams: { armDropRad: 0.5, shoulderY: 0.7, shoulderX: 0.125, armMinY: 0.34 },
    deathStyle: 'shatter_twitch',
    twitchRate: 1.6,
    emissiveColor: 0x3b2f1e,
    emissiveIntensity: 0.16,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.0,
      bodyHex: 0xd6b48a,
      limbHex: 0xc29b6e,
      headHex: 0xfde68a,
      eyeHex: 0x09090b,
      headRadius: 0.44,
      stopMotion: true,
      emissiveHex: 0x3b2f1e,
      emissiveIntensity: 0.16,
    },
    ({ head }) => {
      const smileMat = new THREE.MeshBasicMaterial({ color: 0x09090b });
      const smile = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 5, 12, Math.PI), smileMat);
      smile.rotation.z = Math.PI;
      smile.position.set(0, -0.05, 0.42);
      head.add(smile);
    },
  );
}

/** 12. Siren Head: Gigante mumificado de 10-12m com costelas expostas e duas sirenes na cabeça */
export function createSirenHeadRig(): EntityRig {
  const glb = createGLBEntityRig('monster_siren_head', {
    height: 9.2,
    animMode: 'giant',
    boneDriver: 'siren_head',
    deathStyle: 'heavy_topple',
    twitchRate: 0.9,
    emissiveColor: 0x1c0d09,
    emissiveIntensity: 0.14,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 9.2,
      bodyHex: 0x4a2c22,
      limbHex: 0x3b221a,
      headHex: 0x3b221a,
      torsoW: 0.42,
      torsoH: 1.5,
      legLen: 2.1,
      armLen: 2.05,
      headRadius: 0.12,
      emissiveHex: 0x1c0d09,
      emissiveIntensity: 0.14,
      bloodOnDeath: false,
    },
    ({ torso, head }) => {
      const sirenMat = makeEntityMat(0x78350f, 0x451a03, 0.2);
      const coneGeo = new THREE.ConeGeometry(0.26, 0.42, 8);
      for (const [sy, sx, rz] of [
        [0.42, -0.22, Math.PI / 2],
        [0.18, 0.22, -Math.PI / 2],
      ]) {
        const cone = new THREE.Mesh(coneGeo, sirenMat);
        cone.position.set(sx, sy, 0.05);
        cone.rotation.z = rz;
        head.add(cone);
      }
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.65, 6), sirenMat);
      post.position.y = 0.25;
      head.add(post);

      const ribMat = makeEntityMat(0xa89f91);
      for (let r = 0; r < 5; r++) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.28), ribMat);
        rib.position.y = 0.55 + r * 0.18;
        torso.add(rib);
      }
    },
  );
}

/** 13. Kitty / Entidade 974: Silhueta negra esguia de 3 metros sem rosto */
export function createKittyStalkerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_kitty_stalker', {
    height: 3.1,
    animMode: 'glide',
    boneDriver: 'kitty_stalker',
    deathStyle: 'melt_sink',
    twitchRate: 0.6,
    emissiveColor: 0x0a0612,
    emissiveIntensity: 0.14,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 3.1,
      bodyHex: 0x050508,
      limbHex: 0x050508,
      headHex: 0x050508,
      torsoW: 0.34,
      torsoH: 1.1,
      legLen: 1.25,
      armLen: 1.55,
      headRadius: 0.22,
      emissiveHex: 0x0a0612,
      emissiveIntensity: 0.12,
      bloodOnDeath: false,
    },
    ({ head }) => {
      const earMat = makeEntityMat(0x050508);
      const earGeo = new THREE.ConeGeometry(0.08, 0.22, 5);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, earMat);
        ear.position.set(s * 0.14, 0.24, 0);
        ear.rotation.z = -s * 0.2;
        head.add(ear);
      }
    },
  );
}

/** 14. Boneca Aranha: Cabeça de boneca de porcelana sobre 8 pernas de aranha */
export function createPorcelainSpiderRig(): EntityRig {
  const glb = createGLBEntityRig('monster_porcelain_spider', {
    height: 0.95,
    animMode: 'crawler',
    shaderMode: 'spider_skitter',
    deathStyle: 'shatter_twitch',
    twitchRate: 1.8,
    emissiveColor: 0x3b2f2f,
    emissiveIntensity: 0.16,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const dollMat = makeEntityMat(0xf5ebe0, 0x3b2f2f, 0.16);
  const legMat = makeEntityMat(0x27272a);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 9, 8), dollMat);
  head.position.y = 0.52;
  pivot.add(head);
  addEyePair(head, 0.1, 0.04, 0.24, 0.05, 0x18181b);

  const legs: THREE.Group[] = [];
  const segGeo = new THREE.CylinderGeometry(0.025, 0.015, 0.65, 5);
  for (let i = 0; i < 8; i++) {
    const side = i < 4 ? -1 : 1;
    const idxSide = i % 4;
    const g = new THREE.Group();
    g.position.set(side * 0.18, 0.44, (idxSide - 1.5) * 0.14);
    const l = new THREE.Mesh(segGeo, legMat);
    l.rotation.z = side * 0.85;
    l.position.set(side * 0.24, -0.18, 0);
    g.add(l);
    pivot.add(g);
    legs.push(g);
  }

  return {
    root,
    deathDuration: 1.2,
    update(_dtSec, timeSec, state, speed) {
      const f = state === 'chase' ? 14.0 : 4.0;
      const amp = speed > 0.2 ? 0.35 : 0.05;
      for (let i = 0; i < legs.length; i++) {
        legs[i].rotation.y = Math.sin(timeSec * f + i * 1.3) * amp;
      }
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, false);
    },
  };
}

/** 15. Pelúcia Esfolada: Urso gigante costurado com barriga rasgada (orientado -X -> +Z + de-A-posed GPU!) */
export function createStitchedPlushRig(): EntityRig {
  const glb = createGLBEntityRig('monster_stitched_plush', {
    height: 2.05,
    animMode: 'biped',
    shaderMode: 'plush_collapse',
    yawOffset: Math.PI / 2,
    rigParams: { armDropRad: 0.7, shoulderY: 0.64, shoulderX: 0.15, armMinY: 0.3 },
    deathStyle: 'shatter_twitch',
    twitchRate: 1.6,
    emissiveColor: 0x3b1216,
    emissiveIntensity: 0.16,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.05,
      bodyHex: 0x78553a,
      limbHex: 0x61432c,
      headHex: 0x856042,
      eyeHex: 0xef4444,
      torsoW: 0.66,
      torsoD: 0.48,
      headRadius: 0.3,
    },
    ({ torso, head }) => {
      const earMat = makeEntityMat(0x78553a);
      const earGeo = new THREE.SphereGeometry(0.11, 6, 5);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, earMat);
        ear.position.set(s * 0.24, 0.24, 0);
        head.add(ear);
      }
      const mawMat = makeEntityMat(0x991b1b, 0x7f1d1d, 0.35);
      const belly = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.14), mawMat);
      belly.position.set(0, 0.42, 0.22);
      torso.add(belly);
    },
  );
}

/** 16. Hollow Faceling (Nível 11 — Trevor Henderson 'The Angel' esquelético com galhos ósseos e 4 animações!) */
export function createHollowFacelingRig(): EntityRig {
  const glb = createGLBEntityRig('monster_hollow_faceling', {
    height: 2.75,
    animMode: 'biped',
    deathStyle: 'shatter_twitch',
    twitchRate: 1.2,
    clipMap: {
      idle: /Idle$/i,
      stalk: /Walk$/i,
      walk: /Walk$/i,
      run: /Run$/i,
      lunge: /Run$/i,
      attack: /Melee$/i,
      die: null,
    },
    emissiveColor: 0x201c1a,
    emissiveIntensity: 0.2,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 1.95,
      bodyHex: 0x475569,
      limbHex: 0x334155,
      headHex: 0xe5d3c5,
      emissiveHex: 0x1e293b,
      emissiveIntensity: 0.14,
    },
    ({ head }) => {
      head.rotation.z = 0.68;
      head.rotation.x = 0.25;
    },
  );
}

/** 17. The Alternate: Figura alongada negra (oculta duplicatas do pacote e anima silhueta Mandela!) */
export function createAlternateStalkerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_alternate_stalker', {
    height: 2.65,
    animMode: 'glide',
    shaderMode: 'analog_stretch',
    hideNodeNames: ['Alternate_Alternate_0'],
    rigParams: { armDropRad: 0.3, shoulderY: 0.76, shoulderX: 0.11, armMinY: 0.12 },
    deathStyle: 'melt_sink',
    twitchRate: 2.0,
    emissiveColor: 0x09090c,
    emissiveIntensity: 0.16,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.65,
      bodyHex: 0x09090c,
      limbHex: 0x09090c,
      headHex: 0x09090c,
      eyeHex: 0xffffff,
      torsoW: 0.34,
      armLen: 1.45,
      emissiveHex: 0x09090c,
      emissiveIntensity: 0.14,
      bloodOnDeath: false,
    },
    ({ head }) => {
      const jawMat = makeEntityMat(0x050507);
      const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.36, 0.14), jawMat);
      jaw.position.set(0, -0.24, 0.1);
      head.add(jaw);
    },
  );
}

/** 18. SCP-1471 (MalO): Lobimulher provocadora de 4 (Bom39 125 ossos) que espreita, faz play-bow e caça a presa */
export function createMaloEntityRig(): EntityRig {
  const glb = createGLBEntityRig('monster_malo_entity', {
    height: 2.25,
    animMode: 'crawler',
    boneDriver: 'malo_entity',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.15,
    emissiveColor: 0x18141c,
    emissiveIntensity: 0.18,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig(
    {
      height: 2.45,
      bodyHex: 0x141418,
      limbHex: 0x141418,
      headHex: 0xe7e5e4,
      eyeHex: 0xef4444,
      emissiveHex: 0x111116,
      emissiveIntensity: 0.15,
    },
    ({ head }) => {
      const snoutMat = makeEntityMat(0xe7e5e4);
      const snout = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.36, 6), snoutMat);
      snout.rotation.x = Math.PI / 2;
      snout.position.set(0, -0.02, 0.24);
      const earMat = makeEntityMat(0x141418);
      const earGeo = new THREE.ConeGeometry(0.07, 0.24, 5);
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(earGeo, earMat);
        ear.position.set(s * 0.14, 0.26, -0.02);
        head.add(ear);
      }
      head.add(snout);
    },
  );
}

/** 19. Teke Teke: Metade superior decepada correndo nos cotovelos com foice */
export function createTekeTekeRig(): EntityRig {
  const glb = createGLBEntityRig('monster_teke_teke', {
    height: 1.15,
    yOffset: 0.97,
    animMode: 'crawler',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.1,
    clipMap: {
      idle: [/Idle01$/i, /Idle02$/i],
      stalk: /Idle02$/i,
      walk: /crawl$/i,
      run: /crawl$/i,
      lunge: /crawl$/i,
      attack: /attack$/i,
      special: /releasecrab$/i,
      die: /fall$/i,
    },
    emissiveColor: 0x262220,
    emissiveIntensity: 0.18,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const skinMat = makeEntityMat(0xd6cfc7, 0x262220, 0.16);
  const bloodMat = makeEntityMat(0x991b1b, 0x450a0a, 0.28);
  const hairMat = makeEntityMat(0x09090b);
  const metalMat = makeEntityMat(0x94a3b8);

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.65, 0.26), skinMat);
  torso.position.y = 0.42;
  torso.rotation.x = 0.38;
  const stump = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), bloodMat);
  stump.position.set(0, 0.18, -0.1);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 7), skinMat);
  head.position.set(0, 0.84, 0.18);
  const hair = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.5, 7), hairMat);
  hair.position.set(0, 0.82, 0.04);
  addEyePair(head, 0.08, 0.04, 0.19, 0.04, 0xffffff);

  const armGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.6, 5);
  const armL = new THREE.Mesh(armGeo, skinMat);
  armL.position.set(-0.28, 0.36, 0.18);
  const armR = new THREE.Mesh(armGeo, skinMat);
  armR.position.set(0.28, 0.36, 0.18);

  const scythe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.9, 0.18), metalMat);
  scythe.position.set(0.32, 0.48, 0.45);
  scythe.rotation.x = Math.PI / 2;
  pivot.add(torso, stump, head, hair, armL, armR, scythe);

  return {
    root,
    deathDuration: 1.4,
    update(_dtSec, timeSec, state) {
      const f = state === 'chase' ? 12.0 : 4.0;
      armL.rotation.x = Math.sin(timeSec * f) * 0.7;
      armR.rotation.x = -Math.sin(timeSec * f) * 0.7;
      pivot.position.y = Math.abs(Math.sin(timeSec * f)) * 0.08;
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, true);
    },
  };
}

/** 20. Duller (Trevor Henderson — Funny Fear P2 Rig com 12 animações reais!) */
export function createDullerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_duller', {
    height: 2.3,
    animMode: 'biped',
    deathStyle: 'melt_sink',
    twitchRate: 1.1,
    clipMap: {
      idle: /\|idle$/i,
      stalk: /\|walk$/i,
      walk: /\|walk$/i,
      run: /\|run$/i,
      lunge: /\|grab$/i,
      attack: [/\|attack$/i, /\|magic_attack$/i],
      special: /\|scream$/i,
      die: null,
    },
    emissiveColor: 0x26080a,
    emissiveIntensity: 0.24,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  return buildArticulatedBipedRig({
    height: 2.0,
    bodyHex: 0x71717a,
    limbHex: 0x52525b,
    headHex: 0x71717a,
    torsoW: 0.32,
    armLen: 0.35,
    emissiveHex: 0x18181b,
    emissiveIntensity: 0.16,
  });
}

/** 21. SCP-939: Predador quadrúpede vermelho sem pele e sem olhos */
export function createScp939Rig(): EntityRig {
  const glb = createGLBEntityRig('monster_scp_939', {
    height: 1.45,
    animMode: 'crawler',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.0,
    clipMap: {
      idle: [/^Idle 1$/i, /^Idle 2$/i],
      stalk: /^Walk$/i,
      walk: /^Walk$/i,
      run: /^Run$/i,
      lunge: /^Leap$/i,
      attack: [/^Attack 1$/i, /^Attack 2$/i],
      special: /^Vocal$/i,
      die: null,
    },
    emissiveColor: 0x450a0a,
    emissiveIntensity: 0.24,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const redMat = makeEntityMat(0xb91c1c, 0x450a0a, 0.26);
  const boneMat = makeEntityMat(0xe7e5e4);
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.46, 1.35), redMat);
  body.position.y = 0.85;
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 1.25), boneMat);
  spine.position.y = 1.12;
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.58), redMat);
  head.position.set(0, 0.96, 0.85);
  const fangs = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.24, 5), boneMat);
  fangs.rotation.x = Math.PI;
  fangs.position.set(0, 0.72, 1.05);

  const legGeo = new THREE.CylinderGeometry(0.08, 0.06, 0.82, 5);
  const legs: THREE.Mesh[] = [];
  for (const [lx, lz] of [
    [-0.26, 0.52],
    [0.26, 0.52],
    [-0.26, -0.52],
    [0.26, -0.52],
  ]) {
    const leg = new THREE.Mesh(legGeo, redMat);
    leg.position.set(lx, 0.41, lz);
    pivot.add(leg);
    legs.push(leg);
  }
  pivot.add(body, spine, head, fangs);

  return {
    root,
    deathDuration: 1.5,
    update(_dtSec, timeSec, state, speed) {
      const f = state === 'chase' ? 10.0 : 3.5;
      const amp = speed > 0.2 ? 0.6 : 0.05;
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
