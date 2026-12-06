import * as THREE from 'three';
import type { SpriteType } from '@spritebreach/shared';
import { applyPS1Material } from '../PS1Renderer.js';
import { getCachedPS1Lambert } from './assetCache.js';

export type AccessoryUpdater = (timeSec: number, phaseOffset: number, isCarried: boolean) => void;

// Geometrias compartilhadas (DRY & zero-GC no loop)
const sharedBubbleGeo = new THREE.SphereGeometry(0.038, 7, 6);
const sharedSparkleGeo = new THREE.OctahedronGeometry(0.036, 0);
const sharedTailSegGeo = new THREE.CapsuleGeometry(0.044, 0.16, 4, 8);
const sharedTailTipGeo = new THREE.ConeGeometry(0.046, 0.14, 7);
const sharedFloatieGeo = new THREE.TorusGeometry(0.225, 0.056, 7, 16);
const sharedGoggleRingGeo = new THREE.TorusGeometry(0.052, 0.015, 5, 10);
const sharedBandGeo = new THREE.BoxGeometry(0.41, 0.055, 0.29);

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

/**
 * Monta os acessórios 3D temáticos / collab estilo Fortnite (Miku, Hazmat, Poolrooms, Boss, etc.)
 * sobre o corpo pillow-loaf base e devolve um callback zero-GC para animá-los a 60 FPS.
 */
export function attachSpriteAccessories(
  spriteType: SpriteType,
  bodyPivot: THREE.Group,
): AccessoryUpdater {
  if (spriteType === 'neru') {
    // =========================================================================
    // AKITA NERU SPRITE ("A Amarela que nem existe!" — Backrooms Dead Mall Collab!)
    // Rabo de cavalo LATERAL ÚNICO loiro-dourado, gravata amarela, headset e CELULAR FLIP retrô!
    // =========================================================================
    const hairMat = makeMat(0xfacc15, 0xeab308, 0.28);
    const tieMat = makeMat(0xeab308, 0xfacc15, 0.34);
    const accentMat = makeMat(0xef4444, 0xdc2626, 0.32);
    const darkMat = getCachedPS1Lambert(0x18181f);
    const phoneBodyMat = getCachedPS1Lambert(0x334155);
    const phoneScreenMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // Franja loira-dourada estilizada no topo da testa + mecha lateral
    const bangsGroup = new THREE.Group();
    bangsGroup.position.set(0, 0.54, 0.105);
    const bangCenter = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.085, 0.07), hairMat);
    const bangL = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.115, 0.065), hairMat);
    bangL.position.set(-0.14, -0.048, 0.006);
    bangL.rotation.z = 0.14;
    const bangR = bangL.clone();
    bangR.position.x = 0.14;
    bangR.rotation.z = -0.14;
    bangsGroup.add(bangCenter, bangL, bangR);
    bodyPivot.add(bangsGroup);

    const hairCap = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.12, 0.24), hairMat);
    hairCap.position.set(0, 0.555, -0.02);
    bodyPivot.add(hairCap);

    // RABO DE CAVALO LATERAL ÚNICO (marca registrada da Akita Neru — só de um lado!)
    const sideTail = new THREE.Group();
    sideTail.position.set(-0.205, 0.52, -0.02);
    const clipOuter = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.072), darkMat);
    const clipAccent = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.042, 0.082), accentMat);
    sideTail.add(clipOuter, clipAccent);

    const seg1 = new THREE.Mesh(sharedTailSegGeo, hairMat);
    seg1.position.set(-0.06, -0.14, -0.01);
    seg1.rotation.z = -0.3;
    const tip = new THREE.Mesh(sharedTailTipGeo, hairMat);
    tip.position.set(-0.115, -0.33, -0.015);
    tip.rotation.z = Math.PI - 0.24;
    sideTail.add(seg1, tip);
    bodyPivot.add(sideTail);

    // Headset preto/amarelo retrô
    const headsetBand = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.018, 5, 14, Math.PI), darkMat);
    headsetBand.position.set(0, 0.44, 0.01);
    bodyPivot.add(headsetBand);
    for (const s of [-1, 1]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.032, 8), darkMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(s * 0.195, 0.43, 0.015);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.036, 8), tieMat);
      ring.rotation.z = Math.PI / 2;
      ring.position.set(s * 0.198, 0.43, 0.015);
      bodyPivot.add(cup, ring);
    }

    // Gravata amarela icônica no peito!
    const necktie = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.155, 0.025), tieMat);
    necktie.position.set(0, 0.25, 0.148);
    const tieTip = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.055, 4), tieMat);
    tieTip.rotation.z = Math.PI;
    tieTip.position.set(0, 0.155, 0.148);
    bodyPivot.add(necktie, tieTip);

    // CELULAR FLIP RETRÔ (marca registrada da Neru teclando "bip bip bip"!)
    const phoneGroup = new THREE.Group();
    phoneGroup.position.set(0.245, 0.285, 0.11);
    phoneGroup.rotation.set(-0.22, -0.45, -0.18);
    const phoneBase = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.02), phoneBodyMat);
    const phoneLid = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.095, 0.018), phoneBodyMat);
    phoneLid.position.set(0, 0.088, -0.022);
    phoneLid.rotation.x = -0.38;
    const phoneScreen = new THREE.Mesh(new THREE.PlaneGeometry(0.052, 0.068), phoneScreenMat);
    phoneScreen.position.set(0, 0.088, -0.01);
    phoneScreen.rotation.x = -0.38;
    phoneGroup.add(phoneBase, phoneLid, phoneScreen);
    bodyPivot.add(phoneGroup);

    // Sinais de "bip" / glitchezinhos amarelos subindo do celular!
    const beepsGroup = new THREE.Group();
    beepsGroup.position.set(0.25, 0.44, 0.12);
    bodyPivot.add(beepsGroup);
    const beepMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 3; i++) {
      const bMat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xfacc15 });
      const bm = new THREE.Mesh(sharedSparkleGeo, bMat);
      beepsGroup.add(bm);
      beepMeshes.push(bm);
    }

    return (timeSec, phaseOffset, isCarried) => {
      const t = timeSec * 4.4 + phaseOffset;
      const swing = Math.sin(t) * (isCarried ? 0.28 : 0.36);
      sideTail.rotation.z = 0.14 + swing;
      sideTail.rotation.x = Math.cos(t * 0.85) * 0.16;

      // Celular balança enquanto ela tecla impaciente!
      phoneGroup.rotation.z = -0.18 + Math.sin(timeSec * 12 + phaseOffset) * 0.1;
      phoneScreenMat.color.setHex(Math.sin(timeSec * 9 + phaseOffset) > 0.2 ? 0xfef08a : 0x38bdf8);

      for (let i = 0; i < beepMeshes.length; i++) {
        const cyc = (timeSec * 1.1 + i * 0.33) % 1.0;
        beepMeshes[i].position.set(
          Math.sin(timeSec * 4 + i * 2) * 0.04,
          cyc * 0.2,
          Math.cos(timeSec * 3.5 + i) * 0.03,
        );
        const sc = Math.sin(cyc * Math.PI) * 0.75;
        beepMeshes[i].scale.setScalar(Math.max(0.05, sc));
      }
    };
  }

  if (spriteType === 'hazmat') {
    // =========================================================================
    // HAZMAT A-SYNC SPRITE (Level 0 Lobby Collab!)
    // Moldura de máscara de gás + respirador cilíndrico + cinto utilitário preto!
    // =========================================================================
    const darkMat = getCachedPS1Lambert(0x16181e);
    const visorMat = makeMat(0x22d3ee, 0x06b6d4, 0.36);
    visorMat.transparent = true;
    visorMat.opacity = 0.42;
    const buckleMat = getCachedPS1Lambert(0xcbd5e1);

    // Moldura retangular preta do visor + vidro ciano translúcido
    const frameTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.032, 0.05), darkMat);
    frameTop.position.set(0, 0.485, 0.142);
    const frameBot = frameTop.clone();
    frameBot.position.y = 0.345;
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.16, 0.05), darkMat);
    frameL.position.set(-0.155, 0.415, 0.142);
    const frameR = frameL.clone();
    frameR.position.x = 0.155;
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.02), visorMat);
    glass.position.set(0, 0.415, 0.152);
    bodyPivot.add(frameTop, frameBot, frameL, frameR, glass);

    // Filtro respirador cilíndrico embaixo do visor
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.054, 0.065, 8), darkMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.315, 0.165);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.072, 8), buckleMat);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(0, 0.315, 0.168);
    bodyPivot.add(snout, cap);

    // Cinto utilitário preto na cintura com fivela prateada
    const belt = new THREE.Mesh(sharedBandGeo, darkMat);
    belt.position.set(0, 0.175, 0);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.068, 0.035), buckleMat);
    buckle.position.set(0, 0.175, 0.148);
    bodyPivot.add(belt, buckle);

    return () => {};
  }

  if (spriteType === 'pipe') {
    // =========================================================================
    // PIPE DREAMS WORKER SPRITE (Level 2 Collab!)
    // Capacete laranja de obra + lanterna frontal + válvula vermelha + baforadas de vapor!
    // =========================================================================
    const helmetMat = makeMat(0xf97316, 0xea580c, 0.22);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const valveMat = makeMat(0xdc2626, 0x991b1b, 0.22);
    const brassMat = getCachedPS1Lambert(0xb45309);
    const steamMat = new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.72,
    });

    // Capacete de obra laranja com aba
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.55), helmetMat);
    dome.scale.set(1.02, 0.82, 0.88);
    dome.position.set(0, 0.515, 0);
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.24, 0.028, 12), helmetMat);
    brim.scale.set(1.0, 1.0, 0.88);
    brim.position.set(0, 0.52, 0.025);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.04, 8), lampMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, 0.585, 0.165);
    bodyPivot.add(dome, brim, lamp);

    // Chaminé de latão no lado direito do capacete + volante de válvula vermelho nas costas!
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.12, 7), brassMat);
    chimney.position.set(0.14, 0.64, -0.02);
    chimney.rotation.z = -0.25;
    bodyPivot.add(chimney);

    const valveWheel = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.018, 6, 10), valveMat);
    valveWheel.position.set(0, 0.34, -0.16);
    bodyPivot.add(valveWheel);

    // 4 baforadas de vapor branco subindo da chaminé!
    const puffs: Array<{ m: THREE.Mesh; phase: number }> = [];
    for (let i = 0; i < 4; i++) {
      const m = new THREE.Mesh(sharedBubbleGeo, steamMat);
      bodyPivot.add(m);
      puffs.push({ m, phase: i * 0.25 });
    }

    return (timeSec) => {
      valveWheel.rotation.z = timeSec * 1.4;
      for (let i = 0; i < puffs.length; i++) {
        const cyc = (timeSec * 0.85 + puffs[i].phase) % 1.0;
        puffs[i].m.position.set(
          0.16 + Math.sin(timeSec * 3 + i) * 0.03 + cyc * 0.05,
          0.7 + cyc * 0.22,
          -0.02,
        );
        const sc = Math.sin(cyc * Math.PI) * (0.85 + cyc * 0.8);
        puffs[i].m.scale.setScalar(Math.max(0.05, sc));
      }
    };
  }

  if (spriteType === 'water') {
    // =========================================================================
    // POOLROOMS WATER SPRITE (Fortnite Water Sprite + Boia Listrada + Óculos de Piscina!)
    // =========================================================================
    const floatieMat = makeMat(0xf472b6, 0xec4899, 0.26);
    const stripeMat = makeMat(0xffffff, 0xfef2f2, 0.2);
    const goggleMat = makeMat(0x0284c7, 0x38bdf8, 0.32);
    const lensMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.72,
    });
    const bubMatA = makeMat(0x0284c7, 0x7dd3fc, 0.45);
    bubMatA.transparent = true;
    bubMatA.opacity = 0.85;
    const bubMatB = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.78,
    });

    // Boia inflável rosa-e-branca fofinha ao redor da cintura!
    const floatie = new THREE.Mesh(sharedFloatieGeo, floatieMat);
    floatie.rotation.x = Math.PI / 2;
    floatie.scale.set(1.04, 0.82, 0.92);
    floatie.position.set(0, 0.195, 0);
    bodyPivot.add(floatie);
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.095, 0.115), stripeMat);
      stripe.position.set(Math.cos(ang) * 0.23, 0.195, Math.sin(ang) * 0.185);
      stripe.rotation.y = -ang;
      bodyPivot.add(stripe);
    }

    // Óculos de piscina azuis apoiados na testa
    const goggleGroup = new THREE.Group();
    goggleGroup.position.set(0, 0.515, 0.13);
    goggleGroup.rotation.x = -0.22;
    for (const s of [-1, 1]) {
      const ring = new THREE.Mesh(sharedGoggleRingGeo, goggleMat);
      ring.position.x = s * 0.068;
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.044, 8), lensMat);
      lens.position.set(s * 0.068, 0, 0.005);
      goggleGroup.add(ring, lens);
    }
    bodyPivot.add(goggleGroup);

    // 7 bolhas azuis subindo do topo líquido + 2 gotinhas na frente
    const topperGroup = new THREE.Group();
    topperGroup.position.set(0, 0.59, 0);
    bodyPivot.add(topperGroup);
    const bubbles: Array<{ mesh: THREE.Mesh; bx: number; by: number; bz: number; sc: number; ph: number; sp: number }> = [];
    const specs = [
      [-0.08, 0.05, 0.02, 0.95],
      [0.06, 0.09, -0.02, 1.05],
      [0.0, 0.14, 0.03, 0.85],
      [-0.03, 0.02, -0.03, 0.72],
      [0.12, 0.04, 0.02, 0.78],
      [-0.12, 0.11, -0.01, 0.65],
      [0.04, 0.18, 0.0, 0.68],
    ];
    specs.forEach(([bx, by, bz, sc], idx) => {
      const m = new THREE.Mesh(sharedBubbleGeo, idx % 2 === 0 ? bubMatA : bubMatB);
      topperGroup.add(m);
      bubbles.push({ mesh: m, bx, by, bz, sc, ph: idx * 0.92, sp: 1.0 + (idx % 3) * 0.28 });
    });

    const drop1 = new THREE.Mesh(sharedBubbleGeo, bubMatB);
    drop1.scale.set(0.55, 0.75, 0.45);
    drop1.position.set(0.11, 0.44, 0.142);
    bodyPivot.add(drop1);

    return (timeSec) => {
      for (let i = 0; i < bubbles.length; i++) {
        const b = bubbles[i];
        const cyc = (timeSec * 0.72 * b.sp + b.ph) % 1.0;
        b.mesh.position.set(
          b.bx + Math.sin(timeSec * 3.2 + b.ph) * 0.025,
          b.by + cyc * 0.19,
          b.bz + Math.cos(timeSec * 2.8 + b.ph) * 0.02,
        );
        b.mesh.scale.setScalar(Math.max(0.05, b.sc * Math.sin(cyc * Math.PI)));
      }
    };
  }

  if (spriteType === 'party') {
    // =========================================================================
    // PARTY SPRITE '=)' (Level Fun Collab!)
    // Chapéu de festa listrado + pom-pom + gravata borboleta + balãozinho vermelho!
    // =========================================================================
    const hatMat = makeMat(0xec4899, 0xdb2777, 0.28);
    const pomMat = makeMat(0xfef08a, 0xfde047, 0.4);
    const bowMat = makeMat(0xa855f7, 0x9333ea, 0.28);
    const balloonMat = makeMat(0xef4444, 0xdc2626, 0.4);
    const strMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

    // Chapéu de festa inclinado com pom-pom
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0.03, 0.66, 0);
    hatGroup.rotation.z = -0.18;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.115, 0.24, 8), hatMat);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.036, 7, 6), pomMat);
    pom.position.y = 0.13;
    hatGroup.add(cone, pom);
    bodyPivot.add(hatGroup);

    // Gravata borboleta fofa no peito
    const bowL = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.07, 4), bowMat);
    bowL.rotation.z = -Math.PI / 2;
    bowL.position.set(-0.04, 0.295, 0.148);
    const bowR = bowL.clone();
    bowR.rotation.z = Math.PI / 2;
    bowR.position.x = 0.04;
    const bowKnot = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), pomMat);
    bowKnot.position.set(0, 0.295, 0.152);
    bodyPivot.add(bowL, bowR, bowKnot);

    // Balãozinho vermelho preso à mãozinha direita!
    const balloonGroup = new THREE.Group();
    balloonGroup.position.set(0.28, 0.62, 0.02);
    const bBall = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 7), balloonMat);
    bBall.scale.set(0.92, 1.12, 0.92);
    const bString = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 4), strMat);
    bString.position.y = -0.22;
    balloonGroup.add(bBall, bString);
    bodyPivot.add(balloonGroup);

    return (timeSec, phaseOffset) => {
      const t = timeSec * 2.8 + phaseOffset;
      balloonGroup.position.y = 0.62 + Math.sin(t) * 0.045;
      balloonGroup.rotation.z = Math.sin(t * 0.85) * 0.16;
    };
  }

  if (spriteType === 'air') {
    // =========================================================================
    // SPRITE ENFERMEIRO ! (Level ! — Corredor Hospitalar de Emergência!)
    // Touca hospitalar branca com cruz vermelha + giroflex de ambulância girando no topo!
    // =========================================================================
    const capMat = makeMat(0xf8fafc, 0xe2e8f0, 0.25);
    const redMat = makeMat(0xef4444, 0xdc2626, 0.45);
    const darkMat = getCachedPS1Lambert(0x1f2937);
    const domeMat = new THREE.MeshBasicMaterial({
      color: 0xff2222,
      transparent: true,
      opacity: 0.58,
    });
    const coreGlowMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // Touca dobrada clássica de enfermeiro(a) na testa
    const capGroup = new THREE.Group();
    capGroup.position.set(0, 0.59, 0.02);
    capGroup.rotation.x = -0.14;
    const capPlate = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.11, 0.06), capMat);
    const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.068, 0.015), redMat);
    crossV.position.set(0, 0, 0.032);
    const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.026, 0.015), redMat);
    crossH.position.set(0, 0, 0.032);
    capGroup.add(capPlate, crossV, crossH);
    bodyPivot.add(capGroup);

    // Giroflex vermelho de emergência girando atrás/ao lado da touca!
    const sirenBase = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.036, 10), darkMat);
    sirenBase.position.set(-0.09, 0.595, -0.04);
    const sirenDome = new THREE.Mesh(
      new THREE.CylinderGeometry(0.052, 0.058, 0.095, 10),
      domeMat,
    );
    sirenDome.position.set(-0.09, 0.655, -0.04);
    const rotorPivot = new THREE.Group();
    rotorPivot.position.set(-0.09, 0.655, -0.04);
    const rotorBar = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.055, 0.02), coreGlowMat);
    rotorPivot.add(rotorBar);
    bodyPivot.add(sirenBase, sirenDome, rotorPivot);

    // Pequena bolsinha de primeiros-socorros na lateral
    const kit = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.08, 0.055), capMat);
    kit.position.set(-0.18, 0.17, 0.08);
    const kitCross = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.06), redMat);
    kitCross.position.copy(kit.position);
    bodyPivot.add(kit, kitCross);

    return (timeSec, phaseOffset) => {
      rotorPivot.rotation.y = timeSec * 11.5 + phaseOffset;
      domeMat.opacity = 0.45 + Math.abs(Math.sin(timeSec * 11.5 + phaseOffset)) * 0.42;
    };
  }

  if (spriteType === 'scarecrow') {
    // =========================================================================
    // SCARECROW / WHEAT-FIELD SPRITE (Level 94 Motion + Fortnite Earth Sprite!)
    // Chapéu de palha largo + brotinho verde balançando + lenço vermelho!
    // =========================================================================
    const strawMat = makeMat(0xeab308, 0xca8a04, 0.18);
    const ribbonMat = makeMat(0xdc2626, 0x991b1b, 0.22);
    const leafMat = makeMat(0x4ade80, 0x22c55e, 0.35);

    // Chapéu de palha largo
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.56, 0);
    hatGroup.rotation.z = 0.06;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.024, 12), strawMat);
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.14, 10), strawMat);
    crown.position.y = 0.075;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.195, 0.036, 10), ribbonMat);
    band.position.y = 0.025;
    hatGroup.add(brim, crown, band);
    bodyPivot.add(hatGroup);

    // Brotinho verde (inspirado no Earth Sprite!) saindo do topo do chapéu
    const sprout = new THREE.Group();
    sprout.position.set(0, 0.15, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.09, 5), leafMat);
    stem.position.y = 0.04;
    const leafL = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), leafMat);
    leafL.scale.set(1.4, 0.35, 0.8);
    leafL.position.set(-0.048, 0.088, 0);
    leafL.rotation.z = 0.35;
    const leafR = leafL.clone();
    leafR.position.x = 0.048;
    leafR.rotation.z = -0.35;
    sprout.add(stem, leafL, leafR);
    hatGroup.add(sprout);

    // Lenço vermelho de fazendeiro no pescoço
    const bandana = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.1, 4), ribbonMat);
    bandana.rotation.z = Math.PI;
    bandana.rotation.y = Math.PI / 4;
    bandana.position.set(0, 0.26, 0.145);
    bodyPivot.add(bandana);

    return (timeSec, phaseOffset) => {
      sprout.rotation.z = Math.sin(timeSec * 5.2 + phaseOffset) * 0.24;
    };
  }

  if (spriteType === 'light') {
    // =========================================================================
    // RETRO CRT LIGHT SPRITE (Level 6 Lights Out Collab!)
    // Moldura de TV retrô + antenas "orelha de coelho" com pontas brilhantes + estrelas!
    // =========================================================================
    const darkMat = getCachedPS1Lambert(0x1e2028);
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const sparkMatA = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const sparkMatB = new THREE.MeshBasicMaterial({ color: 0xffffff });

    // Antenas em V de TV retrô no topo da cabeça
    for (const s of [-1, 1]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.22, 5), darkMat);
      rod.position.set(s * 0.07, 0.66, 0);
      rod.rotation.z = -s * 0.42;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 6, 5), tipMat);
      orb.position.set(s * 0.115, 0.755, 0);
      bodyPivot.add(rod, orb);
    }

    // Moldura fina de tela CRT ao redor do rosto luminoso
    const tvTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.03), darkMat);
    tvTop.position.set(0, 0.515, 0.142);
    const tvBot = tvTop.clone();
    tvBot.position.y = 0.315;
    const tvL = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.22, 0.03), darkMat);
    tvL.position.set(-0.155, 0.415, 0.142);
    const tvR = tvL.clone();
    tvR.position.x = 0.155;
    bodyPivot.add(tvTop, tvBot, tvL, tvR);

    // 5 estrelinhas brilhantes orbitando o topo
    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(0, 0.62, 0);
    bodyPivot.add(orbitGroup);
    const sparks: Array<{ mesh: THREE.Mesh; bx: number; by: number; bz: number; ph: number }> = [];
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const m = new THREE.Mesh(sharedSparkleGeo, i % 2 === 0 ? sparkMatA : sparkMatB);
      orbitGroup.add(m);
      sparks.push({
        mesh: m,
        bx: Math.cos(ang) * 0.24,
        by: 0.04 + (i % 2) * 0.07,
        bz: Math.sin(ang) * 0.16,
        ph: i * 1.25,
      });
    }

    return (timeSec, phaseOffset) => {
      orbitGroup.rotation.y = timeSec * 1.6 + phaseOffset;
      for (let i = 0; i < sparks.length; i++) {
        const sp = sparks[i];
        const tw = 0.65 + Math.abs(Math.sin(timeSec * 4.5 + sp.ph)) * 0.65;
        sp.mesh.position.set(sp.bx, sp.by + Math.sin(timeSec * 3.0 + sp.ph) * 0.04, sp.bz);
        sp.mesh.scale.set(0.65 * tw, 1.3 * tw, 0.65 * tw);
        sp.mesh.rotation.y = timeSec * 3.0 + sp.ph;
      }
    };
  }

  // =========================================================================
  // SPRITE PORTEIRO 188 (Level 188 — Pátio do Hotel de 1000 Janelas!)
  // Quepe bordô de mensageiro de hotel + botões dourados + ombreiras + CHAVE-MESTRA 188!
  // =========================================================================
  const burgundyMat = makeMat(0x881337, 0x4c0519, 0.22);
  const goldMat = makeMat(0xfacc15, 0xeab308, 0.45);
  const darkMat = getCachedPS1Lambert(0x18181b);
  const tagMat = makeMat(0x0f766e, 0x14b8a6, 0.25);

  // Quepe pillbox bordô de porteiro inclinado com faixa dourada!
  const hatGroup = new THREE.Group();
  hatGroup.position.set(0.04, 0.615, 0.01);
  hatGroup.rotation.z = -0.18;
  const pillbox = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.128, 0.11, 12), burgundyMat);
  const goldTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.129, 0.132, 0.024, 12), goldMat);
  goldTrim.position.y = -0.04;
  const topBtn = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), goldMat);
  topBtn.position.y = 0.06;
  hatGroup.add(pillbox, goldTrim, topBtn);
  bodyPivot.add(hatGroup);

  // Ombreiras douradas + fileira dupla de 6 botões dourados no paletó!
  for (const s of [-1, 1]) {
    const ep = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.026, 0.14), goldMat);
    ep.position.set(s * 0.165, 0.35, 0);
    bodyPivot.add(ep);
    for (let r = 0; r < 3; r++) {
      const btn = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 5), goldMat);
      btn.position.set(s * 0.068, 0.31 - r * 0.048, 0.145);
      bodyPivot.add(btn);
    }
  }

  // Cinto preto fino com fivela dourada
  const belt = new THREE.Mesh(sharedBandGeo, darkMat);
  belt.position.set(0, 0.175, 0);
  bodyPivot.add(belt);

  // CHAVE-MESTRA DOURADA 188 com tag clássica de hotel balançando na mãozinha direita!
  const keyPivot = new THREE.Group();
  keyPivot.position.set(0.245, 0.25, 0.06);
  const keyRing = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.011, 5, 10), goldMat);
  const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 6), goldMat);
  keyShaft.position.y = -0.095;
  const keyTooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.014), goldMat);
  keyTooth1.position.set(0.02, -0.14, 0);
  const keyTooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.016, 0.014), goldMat);
  keyTooth2.position.set(0.016, -0.115, 0);
  const fobTag = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), tagMat);
  fobTag.scale.set(0.75, 1.25, 0.25);
  fobTag.position.set(-0.042, -0.05, 0.01);
  fobTag.rotation.z = 0.25;
  keyPivot.add(keyRing, keyShaft, keyTooth1, keyTooth2, fobTag);
  bodyPivot.add(keyPivot);

  // 3 brilhos dourados discretos de raridade mítica ao redor do quepe
  const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const sparkles: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const sm = new THREE.Mesh(sharedSparkleGeo, sparkMat);
    sm.scale.setScalar(0.65);
    bodyPivot.add(sm);
    sparkles.push(sm);
  }

  return (timeSec, phaseOffset) => {
    keyPivot.rotation.z = 0.18 + Math.sin(timeSec * 4.2 + phaseOffset) * 0.28;
    keyPivot.rotation.x = Math.cos(timeSec * 3.1 + phaseOffset) * 0.16;
    for (let i = 0; i < sparkles.length; i++) {
      const a = timeSec * 1.5 + i * ((Math.PI * 2) / 3) + phaseOffset;
      sparkles[i].position.set(
        Math.cos(a) * 0.24,
        0.62 + Math.sin(timeSec * 3.2 + i * 2) * 0.05,
        Math.sin(a) * 0.18,
      );
      sparkles[i].rotation.y = timeSec * 3;
    }
  };
}
