import * as THREE from 'three';
import type { SpriteType } from '@spritebreach/shared';
import { applyPS1Material } from '../PS1Renderer.js';
import { getCachedPS1Lambert } from './assetCache.js';

export type AccessoryUpdater = (timeSec: number, phaseOffset: number, isCarried: boolean) => void;

// ============================================================================
// ACESSÓRIOS 3D EXCLUSIVOS DOS 14 SPRITES (ZERO PointLight, ZERO GC NO LOOP!)
// ============================================================================

const sharedBubbleGeo = new THREE.SphereGeometry(0.036, 7, 6);
const sharedSparkleGeo = new THREE.OctahedronGeometry(0.038, 0);
const sharedFloatieGeo = new THREE.TorusGeometry(0.232, 0.052, 7, 16);
const sharedGoggleRingGeo = new THREE.TorusGeometry(0.05, 0.014, 5, 10);
const sharedHaloGeo = new THREE.TorusGeometry(0.18, 0.018, 6, 16);
const sharedConeEarGeo = new THREE.ConeGeometry(0.072, 0.145, 5);
const sharedSmallBoxGeo = new THREE.BoxGeometry(0.08, 0.08, 0.02);

const sharedTexCache = new Map<string, THREE.CanvasTexture>();

function makeMat(hex: number, emissiveHex = 0x000000, emissiveIntensity = 0): THREE.MeshLambertMaterial {
  if (emissiveIntensity <= 0) return getCachedPS1Lambert(hex);
  return applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: hex,
      emissive: emissiveHex,
      emissiveIntensity,
    }),
  );
}

function getStripedFloatieTexture(): THREE.CanvasTexture {
  const key = 'floatie_stripe';
  if (sharedTexCache.has(key)) return sharedTexCache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(0, 0, 128, 32);
  ctx.fillStyle = '#ffffff';
  for (let i = 0; i < 4; i++) ctx.fillRect(i * 32, 0, 12, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedTexCache.set(key, tex);
  return tex;
}

export function attachSpriteAccessories(
  spriteType: SpriteType,
  bodyPivot: THREE.Group,
): AccessoryUpdater {
  // ---------------------------------------------------------------------------
  // 0) LOBBY — Auréola de tubo fluorescente + crachá A-Sync
  // ---------------------------------------------------------------------------
  if (spriteType === 'lobby') {
    const tubeMat = makeMat(0xfef9c3, 0xfde047, 0.85);
    const capMat = getCachedPS1Lambert(0x3f3f46);
    const tubeGroup = new THREE.Group();
    tubeGroup.position.set(0, 0.59, 0);

    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.32, 8), tubeMat);
    tube.rotation.z = Math.PI / 2;
    const capL = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.04, 8), capMat);
    capL.rotation.z = Math.PI / 2;
    capL.position.x = -0.17;
    const capR = capL.clone();
    capR.position.x = 0.17;
    tubeGroup.add(tube, capL, capR);
    bodyPivot.add(tubeGroup);

    // Crachá A-Sync no peito
    const badge = new THREE.Mesh(
      new THREE.BoxGeometry(0.075, 0.095, 0.014),
      makeMat(0xfef08a, 0xeab308, 0.35),
    );
    badge.position.set(0.115, 0.23, 0.172);
    badge.rotation.set(0.12, 0.38, -0.1);
    bodyPivot.add(badge);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 4.5 + phaseOffset;
      tubeGroup.position.y = 0.59 + Math.sin(t) * 0.025;
      tubeGroup.rotation.z = Math.sin(t * 0.6) * 0.08;
      tubeMat.emissiveIntensity = 0.65 + (Math.sin(timeSec * 19 + phaseOffset) > 0.85 ? -0.35 : 0.25);
    };
  }

  // ---------------------------------------------------------------------------
  // 1) WAREHOUSE — Capacete M.E.G. com lanterna frontal + válvula giratória
  // ---------------------------------------------------------------------------
  if (spriteType === 'warehouse') {
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.465, 0);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
      makeMat(0xf97316, 0xea580c, 0.25),
    );
    const brim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205, 0.215, 0.022, 10),
      getCachedPS1Lambert(0xea580c),
    );
    brim.position.set(0, 0.01, 0.025);
    const lampCase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.04, 0.05, 8),
      getCachedPS1Lambert(0x1e293b),
    );
    lampCase.rotation.x = Math.PI / 2;
    lampCase.position.set(0, 0.08, 0.168);
    const lampLens = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.014, 8),
      makeMat(0xfef9c3, 0xfef08a, 0.9),
    );
    lampLens.rotation.x = Math.PI / 2;
    lampLens.position.set(0, 0.08, 0.195);
    hatGroup.add(dome, brim, lampCase, lampLens);
    bodyPivot.add(hatGroup);

    // Válvula de vapor na lateral
    const valve = new THREE.Mesh(
      new THREE.TorusGeometry(0.064, 0.014, 5, 8),
      makeMat(0xfacc15, 0xca8a04, 0.28),
    );
    valve.rotation.y = Math.PI / 2;
    valve.position.set(-0.22, 0.3, 0);
    bodyPivot.add(valve);

    return (timeSec, phaseOffset) => {
      valve.rotation.x = timeSec * 3.8 + phaseOffset;
      hatGroup.rotation.z = Math.sin(timeSec * 3.2 + phaseOffset) * 0.04;
    };
  }

  // ---------------------------------------------------------------------------
  // 2) KITTY — Orelhas 3D de gato pastel + laço rosa + estrela dourada orbitando
  // ---------------------------------------------------------------------------
  if (spriteType === 'kitty') {
    const outerEarMat = makeMat(0xf9a8d4, 0xf472b6, 0.28);
    const innerEarMat = makeMat(0xfdf2f8, 0xfbcfe8, 0.35);
    const earL = new THREE.Group();
    earL.position.set(-0.115, 0.49, 0.01);
    earL.rotation.z = 0.28;
    const earLOuter = new THREE.Mesh(sharedConeEarGeo, outerEarMat);
    const earLInner = new THREE.Mesh(sharedConeEarGeo, innerEarMat);
    earLInner.scale.set(0.58, 0.65, 0.55);
    earLInner.position.set(0, -0.01, 0.025);
    earL.add(earLOuter, earLInner);

    const earR = earL.clone();
    earR.position.x = 0.115;
    earR.rotation.z = -0.28;
    bodyPivot.add(earL, earR);

    // Laço de fita rosa na orelha direita
    const bowMat = makeMat(0xec4899, 0xdb2777, 0.35);
    const bow = new THREE.Group();
    bow.position.set(0.1, 0.48, 0.095);
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.042, 0.024), bowMat);
    bowL.position.x = -0.036;
    bowL.rotation.z = 0.22;
    const bowR = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.042, 0.024), bowMat);
    bowR.position.x = 0.036;
    bowR.rotation.z = -0.22;
    const bowCenter = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), makeMat(0xfef08a, 0xfacc15, 0.5));
    bow.add(bowL, bowR, bowCenter);
    bodyPivot.add(bow);

    const star = new THREE.Mesh(sharedSparkleGeo, makeMat(0xfef08a, 0xfacc15, 0.85));
    bodyPivot.add(star);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.8 + phaseOffset;
      earL.rotation.z = 0.28 + Math.sin(t * 2.2) * 0.08;
      earR.rotation.z = -0.28 - Math.sin(t * 2.2 + 0.5) * 0.08;
      star.position.set(Math.cos(t) * 0.26, 0.5 + Math.sin(t * 2) * 0.045, Math.sin(t) * 0.22);
      star.rotation.y = t * 2.5;
    };
  }

  // ---------------------------------------------------------------------------
  // 3) POOL — Boia listrada na cintura + óculos de mergulho + 3 bolhas subindo
  // ---------------------------------------------------------------------------
  if (spriteType === 'pool') {
    const floatie = new THREE.Mesh(
      sharedFloatieGeo,
      applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: getStripedFloatieTexture(),
          emissive: 0xf472b6,
          emissiveIntensity: 0.22,
        }),
      ),
    );
    floatie.rotation.x = Math.PI / 2;
    floatie.position.set(0, 0.21, 0);
    bodyPivot.add(floatie);

    // Óculos de mergulho na testa
    const goggleMat = makeMat(0xfacc15, 0xeab308, 0.28);
    const lensMat = applyPS1Material(
      new THREE.MeshLambertMaterial({
        color: 0x38bdf8,
        emissive: 0x7dd3fc,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.78,
      }),
    );
    for (const side of [-1, 1]) {
      const ring = new THREE.Mesh(sharedGoggleRingGeo, goggleMat);
      ring.position.set(side * 0.068, 0.455, 0.132);
      ring.rotation.set(-0.35, side * 0.22, 0);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 8), lensMat);
      lens.position.set(side * 0.068, 0.455, 0.136);
      lens.rotation.set(-0.35, side * 0.22, 0);
      bodyPivot.add(ring, lens);
    }

    const bubbleMat = applyPS1Material(
      new THREE.MeshLambertMaterial({
        color: 0xe0f2fe,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.75,
      }),
    );
    const bubbles: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const b = new THREE.Mesh(sharedBubbleGeo, bubbleMat);
      bodyPivot.add(b);
      bubbles.push(b);
    }

    return (timeSec, phaseOffset) => {
      floatie.rotation.z = Math.sin(timeSec * 3.0 + phaseOffset) * 0.14;
      for (let i = 0; i < bubbles.length; i++) {
        const cyc = (timeSec * 0.8 + i * 0.33 + phaseOffset * 0.2) % 1;
        const a = timeSec * 1.8 + i * 2.1;
        bubbles[i].position.set(Math.cos(a) * 0.23, 0.28 + cyc * 0.42, Math.sin(a) * 0.2);
        const s = 0.5 + Math.sin(cyc * Math.PI) * 0.75;
        bubbles[i].scale.setScalar(s);
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 4) FUN — Chapéu cônico de festa + balão vermelho balançando + gravatinha
  // ---------------------------------------------------------------------------
  if (spriteType === 'fun') {
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.5, 0);
    hatGroup.rotation.z = -0.14;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(0.105, 0.21, 8),
      makeMat(0xec4899, 0xdb2777, 0.35),
    );
    cone.position.y = 0.095;
    const pompom = new THREE.Mesh(
      new THREE.SphereGeometry(0.036, 6, 5),
      makeMat(0xfef08a, 0xfacc15, 0.6),
    );
    pompom.position.y = 0.205;
    hatGroup.add(cone, pompom);
    bodyPivot.add(hatGroup);

    // Balão vermelho flutuando preso por um fio
    const balloonPivot = new THREE.Group();
    balloonPivot.position.set(0.21, 0.28, 0.02);
    const stringMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.34, 4),
      getCachedPS1Lambert(0xf8fafc),
    );
    stringMesh.position.y = 0.17;
    const balloon = new THREE.Mesh(
      new THREE.SphereGeometry(0.095, 8, 7),
      makeMat(0xef4444, 0xdc2626, 0.4),
    );
    balloon.scale.set(0.92, 1.18, 0.92);
    balloon.position.y = 0.39;
    balloonPivot.add(stringMesh, balloon);
    bodyPivot.add(balloonPivot);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 3.4 + phaseOffset;
      balloonPivot.rotation.z = -0.15 + Math.sin(t) * 0.22;
      balloonPivot.rotation.x = Math.cos(t * 0.7) * 0.15;
      hatGroup.rotation.z = -0.14 + Math.sin(t * 1.4) * 0.06;
    };
  }

  // ---------------------------------------------------------------------------
  // 5) RUN — Quepe clínico + giroflex de emergência girando + asinhas turbo
  // ---------------------------------------------------------------------------
  if (spriteType === 'run') {
    const beaconBase = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.095, 0.04, 8),
      getCachedPS1Lambert(0xf8fafc),
    );
    beaconBase.position.set(0, 0.515, 0);
    const beaconDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.058, 0.068, 0.085, 8),
      makeMat(0xef4444, 0xff2222, 0.85),
    );
    beaconDome.position.set(0, 0.57, 0);
    const spinner = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.045, 0.028),
      makeMat(0xffffff, 0xffffff, 0.95),
    );
    spinner.position.set(0, 0.57, 0);
    bodyPivot.add(beaconBase, beaconDome, spinner);

    // Asinhas brancas nas laterais (boost de corrida!)
    const wingMat = makeMat(0xffffff, 0xfecaca, 0.42);
    const wingGeo = new THREE.BoxGeometry(0.13, 0.07, 0.025);
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.set(-0.24, 0.34, -0.05);
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.set(0.24, 0.34, -0.05);
    bodyPivot.add(wingL, wingR);

    return (timeSec, phaseOffset) => {
      spinner.rotation.y = timeSec * 12 + phaseOffset;
      const flap = Math.sin(timeSec * 14 + phaseOffset) * 0.45;
      wingL.rotation.z = 0.25 + flap;
      wingR.rotation.z = -0.25 - flap;
      beaconDome.scale.setScalar(1 + Math.sin(timeSec * 12 + phaseOffset) * 0.06);
    };
  }

  // ---------------------------------------------------------------------------
  // 6) MOTION — Chapéu de palha com broto verde + nuvem stop-motion orbitando
  // ---------------------------------------------------------------------------
  if (spriteType === 'motion') {
    const hatBrim = new THREE.Mesh(
      new THREE.CylinderGeometry(0.23, 0.24, 0.02, 10),
      makeMat(0xfde047, 0xca8a04, 0.22),
    );
    hatBrim.position.set(0, 0.495, 0);
    const hatCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.13, 0.15, 0.1, 8),
      makeMat(0xeab308, 0xca8a04, 0.2),
    );
    hatCrown.position.set(0, 0.545, 0);
    bodyPivot.add(hatBrim, hatCrown);

    // Broto verde no topo do chapéu
    const sproutPivot = new THREE.Group();
    sproutPivot.position.set(0, 0.595, 0);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.015, 0.1, 5),
      makeMat(0x22c55e, 0x16a34a, 0.35),
    );
    stem.position.y = 0.05;
    const leafGeo = new THREE.SphereGeometry(0.042, 6, 5);
    const leafL = new THREE.Mesh(leafGeo, makeMat(0x84cc16, 0x4d7c0f, 0.4));
    leafL.scale.set(1.4, 0.5, 0.8);
    leafL.position.set(-0.05, 0.1, 0);
    leafL.rotation.z = 0.35;
    const leafR = leafL.clone();
    leafR.position.x = 0.05;
    leafR.rotation.z = -0.35;
    sproutPivot.add(stem, leafL, leafR);
    bodyPivot.add(sproutPivot);

    // Nuvem de massinha orbitando
    const cloud = new THREE.Group();
    const cloudMat = makeMat(0xffffff, 0xe0f2fe, 0.38);
    const c1 = new THREE.Mesh(new THREE.SphereGeometry(0.052, 6, 5), cloudMat);
    const c2 = new THREE.Mesh(new THREE.SphereGeometry(0.038, 6, 5), cloudMat);
    c2.position.set(0.045, -0.008, 0);
    const c3 = c2.clone();
    c3.position.x = -0.045;
    cloud.add(c1, c2, c3);
    bodyPivot.add(cloud);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.4 + phaseOffset;
      sproutPivot.rotation.z = Math.sin(t * 2.6) * 0.2;
      cloud.position.set(Math.cos(t) * 0.3, 0.55 + Math.sin(t * 2) * 0.04, Math.sin(t) * 0.24);
    };
  }

  // ---------------------------------------------------------------------------
  // 7) ARCADE — Faixa/visor neon na testa (deixando o rosto Fortnite visível!) + antenas-joystick
  // ---------------------------------------------------------------------------
  if (spriteType === 'arcade') {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.045, 0.04),
      makeMat(0x22d3ee, 0x06b6d4, 0.72),
    );
    visor.position.set(0, 0.455, 0.138);
    visor.rotation.x = -0.32;
    bodyPivot.add(visor);

    const antPivotL = new THREE.Group();
    antPivotL.position.set(-0.095, 0.495, 0);
    const stickGeo = new THREE.CylinderGeometry(0.012, 0.014, 0.125, 5);
    const ballGeo = new THREE.SphereGeometry(0.038, 7, 6);
    const stickL = new THREE.Mesh(stickGeo, getCachedPS1Lambert(0xe2e8f0));
    stickL.position.y = 0.062;
    const ballL = new THREE.Mesh(ballGeo, makeMat(0xec4899, 0xd946ef, 0.85));
    ballL.position.y = 0.135;
    antPivotL.add(stickL, ballL);

    const antPivotR = new THREE.Group();
    antPivotR.position.set(0.095, 0.495, 0);
    const stickR = new THREE.Mesh(stickGeo, getCachedPS1Lambert(0xe2e8f0));
    stickR.position.y = 0.062;
    const ballR = new THREE.Mesh(ballGeo, makeMat(0x22d3ee, 0x06b6d4, 0.85));
    ballR.position.y = 0.135;
    antPivotR.add(stickR, ballR);
    bodyPivot.add(antPivotL, antPivotR);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 5.2 + phaseOffset;
      antPivotL.rotation.z = 0.24 + Math.sin(t) * 0.22;
      antPivotR.rotation.z = -0.24 - Math.cos(t) * 0.22;
      visor.scale.x = 1 + Math.sin(t * 2) * 0.03;
    };
  }

  // ---------------------------------------------------------------------------
  // 8) WINDOW — Janela 3D iluminada nas costas + chave dourada flutuando
  // ---------------------------------------------------------------------------
  if (spriteType === 'window') {
    const winGroup = new THREE.Group();
    winGroup.position.set(0, 0.3, -0.172);
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.27, 0.032),
      getCachedPS1Lambert(0x334155),
    );
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(0.19, 0.22, 0.038),
      makeMat(0xfef9c3, 0xfef08a, 0.82),
    );
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.23, 0.044), getCachedPS1Lambert(0x1e293b));
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.044), getCachedPS1Lambert(0x1e293b));
    winGroup.add(frame, glass, barV, barH);
    bodyPivot.add(winGroup);

    const keyGroup = new THREE.Group();
    keyGroup.position.set(0, 0.62, 0);
    const goldMat = makeMat(0xfacc15, 0xfde047, 0.7);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.048, 0.014, 5, 8), goldMat);
    ring.position.x = -0.055;
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.02, 0.016), goldMat);
    shaft.position.x = 0.038;
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.016), goldMat);
    tooth.position.set(0.08, -0.022, 0);
    keyGroup.add(ring, shaft, tooth);
    bodyPivot.add(keyGroup);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.8 + phaseOffset;
      keyGroup.position.y = 0.62 + Math.sin(t * 1.4) * 0.032;
      keyGroup.rotation.y = t * 1.8;
    };
  }

  // ---------------------------------------------------------------------------
  // 9) OFFICE — Mini monitor CRT retrô na cabeça + gravatinha corporativa
  // ---------------------------------------------------------------------------
  if (spriteType === 'office') {
    const crt = new THREE.Group();
    crt.position.set(0, 0.57, 0);
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.21, 0.15, 0.16),
      getCachedPS1Lambert(0xd6d3d1),
    );
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.1, 0.014),
      makeMat(0x22c55e, 0x4ade80, 0.75),
    );
    screen.position.set(0, 0.004, 0.08);
    crt.add(shell, screen);
    bodyPivot.add(crt);

    const tie = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, 0.11, 4),
      makeMat(0x16a34a, 0x22c55e, 0.32),
    );
    tie.rotation.x = Math.PI;
    tie.position.set(0, 0.18, 0.186);
    bodyPivot.add(tie);

    return (timeSec, phaseOffset) => {
      crt.rotation.y = Math.sin(timeSec * 2.1 + phaseOffset) * 0.18;
      screen.scale.y = 0.96 + Math.sin(timeSec * 16 + phaseOffset) * 0.04;
    };
  }

  // ---------------------------------------------------------------------------
  // 10) HOTEL — Quepe de mensageiro vinho & ouro + monóculo + sininho flutuante
  // ---------------------------------------------------------------------------
  if (spriteType === 'hotel') {
    const cap = new THREE.Group();
    cap.position.set(0, 0.525, 0);
    cap.rotation.z = 0.12;
    const cyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.115, 0.095, 10),
      makeMat(0x9f1239, 0x881337, 0.25),
    );
    const goldBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.118, 0.022, 10),
      makeMat(0xfacc15, 0xf59e0b, 0.55),
    );
    goldBand.position.y = -0.035;
    cap.add(cyl, goldBand);
    bodyPivot.add(cap);

    const monocle = new THREE.Mesh(
      sharedGoggleRingGeo,
      makeMat(0xfde047, 0xf59e0b, 0.65),
    );
    monocle.position.set(0.078, 0.335, 0.172);
    monocle.rotation.y = 0.32;
    bodyPivot.add(monocle);

    // Sininho de recepção dourado orbitando
    const bell = new THREE.Group();
    const bellDome = new THREE.Mesh(
      new THREE.SphereGeometry(0.054, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      makeMat(0xf59e0b, 0xfacc15, 0.65),
    );
    const bellBtn = new THREE.Mesh(
      new THREE.CylinderGeometry(0.014, 0.014, 0.022, 6),
      makeMat(0xfef08a, 0xfacc15, 0.8),
    );
    bellBtn.position.y = 0.056;
    bell.add(bellDome, bellBtn);
    bodyPivot.add(bell);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.6 + phaseOffset;
      bell.position.set(Math.cos(t) * 0.28, 0.45 + Math.sin(t * 2.2) * 0.04, Math.sin(t) * 0.22);
      bell.rotation.y = t * 1.5;
    };
  }

  // ---------------------------------------------------------------------------
  // 11) METRO — Semáforo urbano ciclando (R/Y/G) no topo + fones de ouvido
  // ---------------------------------------------------------------------------
  if (spriteType === 'metro') {
    const housing = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.22, 0.085),
      getCachedPS1Lambert(0x0f172a),
    );
    housing.position.set(0, 0.62, 0);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.07, 6),
      getCachedPS1Lambert(0x475569),
    );
    pole.position.set(0, 0.505, 0);
    bodyPivot.add(housing, pole);

    const lightGeo = new THREE.SphereGeometry(0.024, 6, 5);
    const redMat = makeMat(0xef4444, 0xef4444, 0.2);
    const yelMat = makeMat(0xfacc15, 0xfacc15, 0.2);
    const grnMat = makeMat(0x22c55e, 0x22c55e, 0.9);
    const redL = new THREE.Mesh(lightGeo, redMat);
    redL.position.set(0, 0.68, 0.042);
    const yelL = new THREE.Mesh(lightGeo, yelMat);
    yelL.position.set(0, 0.62, 0.042);
    const grnL = new THREE.Mesh(lightGeo, grnMat);
    grnL.position.set(0, 0.56, 0.042);
    bodyPivot.add(redL, yelL, grnL);

    // Fones urbanos nas laterais
    const cupGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.038, 8);
    const cupMat = makeMat(0x3b82f6, 0x60a5fa, 0.4);
    const cupL = new THREE.Mesh(cupGeo, cupMat);
    cupL.rotation.z = Math.PI / 2;
    cupL.position.set(-0.21, 0.34, 0);
    const cupR = cupL.clone();
    cupR.position.x = 0.21;
    bodyPivot.add(cupL, cupR);

    return (timeSec, phaseOffset) => {
      const stage = Math.floor((timeSec * 0.9 + phaseOffset) % 3);
      redMat.emissiveIntensity = stage === 0 ? 1.0 : 0.12;
      yelMat.emissiveIntensity = stage === 1 ? 1.0 : 0.12;
      grnMat.emissiveIntensity = stage === 2 ? 1.0 : 0.12;
    };
  }

  // ---------------------------------------------------------------------------
  // 12) ABYSS — Colar de escafandro de bronze + antena bioluminescente de peixe
  // ---------------------------------------------------------------------------
  if (spriteType === 'abyss') {
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.165, 0.028, 6, 12),
      makeMat(0xb45309, 0x78350f, 0.25),
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.set(0, 0.455, 0);
    bodyPivot.add(collar);

    const lurePivot = new THREE.Group();
    lurePivot.position.set(0, 0.515, 0.03);
    const stalk1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.014, 0.16, 5),
      getCachedPS1Lambert(0x0f172a),
    );
    stalk1.position.set(0, 0.075, 0.04);
    stalk1.rotation.x = 0.48;
    const stalk2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.008, 0.01, 0.14, 5),
      getCachedPS1Lambert(0x0f172a),
    );
    stalk2.position.set(0, 0.11, 0.14);
    stalk2.rotation.x = 1.65;
    const bulbMat = makeMat(0x67e8f9, 0x22d3ee, 1.0);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.044, 7, 6), bulbMat);
    bulb.position.set(0, 0.07, 0.21);
    lurePivot.add(stalk1, stalk2, bulb);
    bodyPivot.add(lurePivot);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 3.0 + phaseOffset;
      lurePivot.rotation.z = Math.sin(t) * 0.24;
      lurePivot.rotation.x = Math.cos(t * 1.3) * 0.12;
      bulbMat.emissiveIntensity = 0.75 + Math.sin(t * 3.5) * 0.3;
    };
  }

  // ---------------------------------------------------------------------------
  // 14) SUBURB (Nível 9) — Auréola dourada de vigília + par de asinhas + lanterninha
  // ---------------------------------------------------------------------------
  if (spriteType === 'suburb') {
    const halo = new THREE.Mesh(sharedHaloGeo, makeMat(0xfde68a, 0xf59e0b, 0.92));
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.59, 0);
    bodyPivot.add(halo);

    const wingMat = makeMat(0xf1f5f9, 0x94a3b8, 0.35);
    const wingGeo = new THREE.BoxGeometry(0.16, 0.075, 0.024);
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.set(-0.22, 0.32, -0.15);
    wingL.rotation.set(0, 0.35, 0.28);
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.position.set(0.22, 0.32, -0.15);
    wingR.rotation.set(0, -0.35, -0.28);
    bodyPivot.add(wingL, wingR);

    const lantern = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.05, 0),
      makeMat(0xfcd34d, 0xf59e0b, 0.95),
    );
    lantern.position.set(0.23, 0.22, 0.14);
    bodyPivot.add(lantern);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.5 + phaseOffset;
      halo.position.y = 0.59 + Math.sin(t) * 0.022;
      wingL.rotation.z = 0.28 + Math.sin(t * 2.2) * 0.18;
      wingR.rotation.z = -0.28 - Math.sin(t * 2.2) * 0.18;
      lantern.position.y = 0.22 + Math.sin(t * 1.6) * 0.026;
    };
  }

  // ---------------------------------------------------------------------------
  // 15) MALL (Nível 33) — Corneta de gramofone sépia no topo + fotos orbitando
  // ---------------------------------------------------------------------------
  if (spriteType === 'mall') {
    const brassMat = makeMat(0xc9a35d, 0x92400e, 0.38);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.025, 0.12, 7), brassMat);
    stem.position.set(0, 0.505, -0.02);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.19, 10, 1, true), brassMat);
    horn.position.set(0, 0.6, 0.045);
    horn.rotation.x = -1.1;
    bodyPivot.add(stem, horn);

    const cards: THREE.Mesh[] = [];
    const cardMat = makeMat(0xf3e5c8, 0xd6b68c, 0.55);
    for (let i = 0; i < 3; i++) {
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.075, 0.01), cardMat);
      bodyPivot.add(card);
      cards.push(card);
    }

    return (timeSec, phaseOffset) => {
      const t = timeSec * 1.7 + phaseOffset;
      horn.rotation.z = Math.sin(t * 1.4) * 0.12;
      for (let i = 0; i < cards.length; i++) {
        const a = t + (i * Math.PI * 2) / 3;
        cards[i].position.set(Math.cos(a) * 0.28, 0.36 + Math.sin(t * 2 + i) * 0.045, Math.sin(a) * 0.24);
        cards[i].rotation.y = -a + Math.PI / 2;
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 16) SUNROOM (Nível 150) — Coroa de pétalas de girassol giratória + pólen brilhante
  // ---------------------------------------------------------------------------
  if (spriteType === 'sunroom') {
    const crown = new THREE.Group();
    crown.position.set(0, 0.49, 0);
    const petalMat = makeMat(0xfde047, 0xeab308, 0.85);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const p = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.1, 5), petalMat);
      p.position.set(Math.cos(a) * 0.155, 0.02, Math.sin(a) * 0.155);
      p.rotation.set(0, -a, -Math.PI / 3);
      crown.add(p);
    }
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.04, 10),
      getCachedPS1Lambert(0x5c2b0e),
    );
    crown.add(core);
    bodyPivot.add(crown);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.1 + phaseOffset;
      crown.rotation.y = t * 0.9;
      crown.position.y = 0.49 + Math.sin(t * 1.8) * 0.018;
    };
  }

  // ---------------------------------------------------------------------------
  // 13) END — Coroa orbitante de 3 disquetes esmeralda + auréola dourada mítica
  // ---------------------------------------------------------------------------
  const halo = new THREE.Mesh(sharedHaloGeo, makeMat(0xfde047, 0xfacc15, 0.85));
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, 0.6, 0);
  bodyPivot.add(halo);

  const floppies: THREE.Mesh[] = [];
  const floppyMat = makeMat(0x34d399, 0x10b981, 0.82);
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(sharedSmallBoxGeo, floppyMat);
    bodyPivot.add(f);
    floppies.push(f);
  }

  return (timeSec, phaseOffset) => {
    const t = timeSec * 2.2 + phaseOffset;
    halo.position.y = 0.6 + Math.sin(t * 1.8) * 0.025;
    halo.rotation.z = t * 1.4;
    for (let i = 0; i < floppies.length; i++) {
      const a = t * 1.6 + (i * Math.PI * 2) / 3;
      floppies[i].position.set(Math.cos(a) * 0.28, 0.38 + Math.sin(t * 2 + i) * 0.05, Math.sin(a) * 0.24);
      floppies[i].rotation.y = -a + Math.PI / 2;
    }
  };
}
