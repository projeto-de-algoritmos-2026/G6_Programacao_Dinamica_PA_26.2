import * as THREE from 'three';
import { getCachedPS1Lambert } from './assetCache.js';

export interface RadioVisual {
  group: THREE.Group;
  dialMat: THREE.MeshBasicMaterial;
  glowHexA: number;
  glowHexB: number;
  spinParts?: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }>;
  swingPivot?: THREE.Object3D;
}

/**
 * 16 MODELOS 3D ÚNICOS DE RÁDIOS / TOCA-FITAS / GRAMOFONES COLECIONÁVEIS!
 * Cada música uncanny tem seu próprio aparelho icônico (incluindo Sayonara pendurado no teto
 * e o rádio de guerra enferrujado e ensanguentado de Salad Fingers!).
 */
export function buildRadio3D(catalogId: string): RadioVisual {
  const g = new THREE.Group();
  const spinParts: Array<{ obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number }> = [];

  // 2. Terminal / Sintetizador IBM 1961 (Daisy Bell)
  if (catalogId === 'radio_daisy') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.07, 0.3), getCachedPS1Lambert(0xc7c2b4));
    base.position.y = 0.035;
    const monitor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.22), getCachedPS1Lambert(0xb5b0a1));
    monitor.position.set(0, 0.18, -0.02);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.14, 0.015), dialMat);
    screen.position.set(0, 0.19, 0.09);
    const keys = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.1), getCachedPS1Lambert(0x3f3f46));
    keys.position.set(0, 0.078, 0.09);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.02, 10), getCachedPS1Lambert(0x27272a));
    reel.rotation.z = Math.PI / 2;
    reel.position.set(0.155, 0.18, -0.02);
    spinParts.push({ obj: reel, axis: 'x', speed: 2.2 });
    g.add(base, monitor, screen, keys, reel);
    return { group: g, dialMat, glowHexA: 0x16a34a, glowHexB: 0x4ade80, spinParts };
  }

  // 3. Transceptor Militar UVB-76 (Estação de Números)
  if (catalogId === 'radio_numbers') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.24, 0.22), getCachedPS1Lambert(0x33412f));
    box.position.y = 0.12;
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.015), getCachedPS1Lambert(0x1a2218));
    grille.position.set(-0.09, 0.12, 0.112);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const vu = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.015), dialMat);
    vu.position.set(0.09, 0.16, 0.112);
    const handset = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.06), getCachedPS1Lambert(0x18181b));
    handset.position.set(-0.03, 0.26, 0.02);
    handset.rotation.y = 0.18;
    const whip = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.009, 0.56, 6), getCachedPS1Lambert(0x9ca3af));
    whip.position.set(0.15, 0.5, -0.05);
    whip.rotation.z = -0.14;
    g.add(box, grille, vu, handset, whip);
    return { group: g, dialMat, glowHexA: 0xdc2626, glowHexB: 0xf87171 };
  }

  // 5. Vitrola Portátil de Maleta (1922 — Amazing Grace)
  if (catalogId === 'radio_amazing_grace') {
    const tray = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.1, 0.32), getCachedPS1Lambert(0x592626));
    tray.position.y = 0.05;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.04), getCachedPS1Lambert(0x6e3131));
    lid.position.set(0, 0.21, -0.17);
    lid.rotation.x = -0.22;
    const lining = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.23, 0.015), getCachedPS1Lambert(0xe7dec8));
    lining.position.set(0, 0.21, -0.145);
    lining.rotation.x = -0.22;
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.012, 12), getCachedPS1Lambert(0x111114));
    disc.position.set(-0.02, 0.108, 0.01);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const centerLab = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.016, 8), dialMat);
    disc.add(centerLab);
    spinParts.push({ obj: disc, axis: 'y', speed: 1.65 });
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, 0.16), getCachedPS1Lambert(0xd4d4d8));
    arm.position.set(0.11, 0.12, -0.02);
    arm.rotation.y = 0.42;
    g.add(tray, lid, lining, disc, arm);
    return { group: g, dialMat, glowHexA: 0xf59e0b, glowHexB: 0xfef08a, spinParts };
  }

  // 10. Walkman Clínico com Fita Desenrolada e Fones (The Lobotomy)
  if (catalogId === 'radio_lobotomy') {
    const player = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.15), getCachedPS1Lambert(0xd4d4d8));
    player.position.y = 0.028;
    const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.07), getCachedPS1Lambert(0x27272a));
    windowMesh.position.set(-0.02, 0.032, 0);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });
    const recLed = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.062, 0.024), dialMat);
    recLed.position.set(0.075, 0.032, -0.04);
    const tapeRibbon = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.008, 4, 10), getCachedPS1Lambert(0x18181b));
    tapeRibbon.rotation.x = Math.PI / 2;
    tapeRibbon.position.set(0.14, 0.012, 0.09);
    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.01, 5, 10, Math.PI), getCachedPS1Lambert(0x52525b));
    headband.rotation.x = Math.PI / 2;
    headband.position.set(-0.14, 0.03, 0.11);
    g.add(player, windowMesh, recLed, tapeRibbon, headband);
    return { group: g, dialMat, glowHexA: 0xe11d48, glowHexB: 0xfda4af };
  }

  // 11. Radinho Rosa Pendurado por uma Corda no Teto (Sayonara — DDLC!)
  if (catalogId === 'radio_sayonara') {
    // Pivô no teto (y = 3.65m) para a corda + radinho rosa balançarem como um pêndulo no ar!
    const swingPivot = new THREE.Group();
    swingPivot.position.y = 3.65;
    g.add(swingPivot);

    const ropeMat = getCachedPS1Lambert(0x8c6d46);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.38, 6), ropeMat);
    rope.position.y = -1.19;
    const knot = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.013, 5, 8), ropeMat);
    knot.position.y = -2.35;
    knot.rotation.y = Math.PI / 4;

    // Radinho fofo rosa-pastel pendurado na altura do peito (y ≈ 1.18m do chão)
    const pinkRadio = new THREE.Group();
    pinkRadio.position.y = -2.47;
    pinkRadio.rotation.z = 0.08;
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.19, 0.14), getCachedPS1Lambert(0xf472b6));
    const creamFront = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.016), getCachedPS1Lambert(0xfdf2f8));
    creamFront.position.z = 0.068;
    const spk = new THREE.Mesh(new THREE.CircleGeometry(0.056, 10), getCachedPS1Lambert(0xdb2777));
    spk.position.set(-0.065, 0, 0.078);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });
    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.014), dialMat);
    dial.position.set(0.065, 0.03, 0.078);
    // Lacinho vermelho fofo / perturbador preso no canto superior do radinho rosa
    const bowMat = getCachedPS1Lambert(0xe11d48);
    const bowL = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.025), bowMat);
    bowL.position.set(-0.12, 0.11, 0.05);
    bowL.rotation.z = 0.35;
    const bowR = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.03, 0.025), bowMat);
    bowR.position.set(-0.08, 0.11, 0.05);
    bowR.rotation.z = -0.35;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.02, 0.02), getCachedPS1Lambert(0xfce7f3));
    handle.position.y = 0.115;

    pinkRadio.add(shell, creamFront, spk, dial, bowL, bowR, handle);
    swingPivot.add(rope, knot, pinkRadio);
    return { group: g, dialMat, glowHexA: 0xec4899, glowHexB: 0xfbcfe8, swingPivot };
  }

  // 12. Rádio de Baquelite Carbonizado com Brasas (I Don't Want to Set the World on Fire)
  if (catalogId === 'radio_world_on_fire') {
    const charred = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.22), getCachedPS1Lambert(0x1f1612));
    charred.position.y = 0.12;
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    // Fendas internas brilhando em brasa incandescente
    for (const ly of [0.09, 0.135, 0.18]) {
      const emberSlit = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.018, 0.015), dialMat);
      emberSlit.position.set(-0.03, ly, 0.112);
      g.add(emberSlit);
    }
    // Cinzas e brasas ao redor da base
    const ash = new THREE.Mesh(new THREE.CircleGeometry(0.28, 10), getCachedPS1Lambert(0x272320));
    ash.rotation.x = -Math.PI / 2;
    ash.position.y = 0.008;
    const coal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 0), dialMat);
    coal.position.set(0.18, 0.025, 0.14);
    g.add(charred, ash, coal);
    return { group: g, dialMat, glowHexA: 0xea580c, glowHexB: 0xfef08a };
  }

  // 14. Alto-Falante de Púlpito Profanado com Velas Vermelhas (Heretic)
  if (catalogId === 'radio_heretic') {
    const shrine = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.36, 0.22), getCachedPS1Lambert(0x1c1414));
    shrine.position.y = 0.18;
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
    const innerGlow = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.24, 0.016), dialMat);
    innerGlow.position.set(0, 0.19, 0.106);
    // Grade gótica metálica por cima do brilho carmesim
    const ironMat = getCachedPS1Lambert(0x3f3f46);
    const barV = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.25, 0.024), ironMat);
    barV.position.set(0, 0.19, 0.115);
    const barH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.024, 0.024), ironMat);
    barH.position.set(0, 0.13, 0.115);
    // Velas de cera vermelha derretida no topo
    const waxMat = getCachedPS1Lambert(0x7f1d1d);
    for (const [cx, ch] of [[-0.09, 0.09], [0.08, 0.06]] as const) {
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, ch, 7), waxMat);
      candle.position.set(cx, 0.36 + ch * 0.5, 0.02);
      g.add(candle);
    }
    g.add(shrine, innerGlow, barV, barH);
    return { group: g, dialMat, glowHexA: 0xb91c1c, glowHexB: 0xf87171 };
  }

  // 15. Monólito Negro Sem Botões com Fenda Branca (The Silhouette)
  if (catalogId === 'radio_silhouette') {
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.42, 0.14), getCachedPS1Lambert(0x09090b));
    slab.position.y = 0.21;
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.146), dialMat);
    slit.position.y = 0.27;
    g.add(slab, slit);
    return { group: g, dialMat, glowHexA: 0xcbd5e1, glowHexB: 0xffffff };
  }

  if (catalogId === 'radio_forgotten') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.2), getCachedPS1Lambert(0x4b453b));
    body.position.y = 0.11;
    const speaker = new THREE.Mesh(new THREE.CircleGeometry(0.075, 8), getCachedPS1Lambert(0x171717));
    speaker.position.set(-0.075, 0.12, 0.102);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xa3a3a3 });
    const tuningWindow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.015), dialMat);
    tuningWindow.position.set(0.08, 0.16, 0.105);
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.008), getCachedPS1Lambert(0xd6c9a8));
    note.position.set(0.08, 0.045, 0.109);
    note.rotation.z = -0.12;
    const tuningWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.018, 8), getCachedPS1Lambert(0x262626));
    tuningWheel.rotation.x = Math.PI / 2;
    tuningWheel.position.set(0.08, 0.16, 0.12);
    spinParts.push({ obj: tuningWheel, axis: 'z', speed: 0.25 });
    g.add(body, speaker, tuningWindow, note, tuningWheel);
    return { group: g, dialMat, glowHexA: 0x737373, glowHexB: 0xd4d4d4, spinParts };
  }

  if (catalogId === 'radio_distorted_trumpets') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.18, 0.24), getCachedPS1Lambert(0x45351e));
    chassis.position.y = 0.09;
    const hornMat = getCachedPS1Lambert(0xb8860b);
    for (const x of [-0.095, 0.095]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.24, 8, 1, true), hornMat);
      horn.rotation.x = Math.PI / 2;
      horn.position.set(x, 0.25, 0.02);
      const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.035, 0.16, 7), hornMat);
      throat.rotation.x = Math.PI / 2;
      throat.position.set(x, 0.25, -0.16);
      g.add(horn, throat);
    }
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const signal = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.035, 0.014), dialMat);
    signal.position.set(0, 0.09, 0.13);
    g.add(chassis, signal);
    return { group: g, dialMat, glowHexA: 0xd97706, glowHexB: 0xfbbf24 };
  }

  if (catalogId === 'radio_shattered_dream') {
    const casework = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.2), getCachedPS1Lambert(0x164e63));
    casework.position.y = 0.1;
    const dialMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.12, 0.012), dialMat);
    glass.position.set(0, 0.12, 0.105);
    const shards = new THREE.Mesh(new THREE.TetrahedronGeometry(0.075, 0), getCachedPS1Lambert(0x99f6e4));
    shards.position.set(-0.06, 0.16, 0.12);
    shards.rotation.set(0.2, 0.4, -0.3);
    const rainStem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.12, 5), getCachedPS1Lambert(0x38bdf8));
    rainStem.position.set(0.14, 0.22, 0.02);
    rainStem.rotation.z = -0.2;
    const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.016, 9), getCachedPS1Lambert(0x0f172a));
    speaker.rotation.x = Math.PI / 2;
    speaker.position.set(0.11, 0.08, 0.11);
    g.add(casework, glass, shards, rainStem, speaker);
    return { group: g, dialMat, glowHexA: 0x0284c7, glowHexB: 0x7dd3fc };
  }

  if (catalogId === 'radio_new_normal') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.2, 0.22), getCachedPS1Lambert(0x166534));
    shell.position.y = 0.1;
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.012), getCachedPS1Lambert(0xf97316));
    face.position.set(0, 0.1, 0.116);
    const dialMat = new THREE.MeshBasicMaterial({ color: 0x86efac });
    const display = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.045, 0.014), dialMat);
    display.position.set(-0.075, 0.12, 0.125);
    const speaker = new THREE.Mesh(new THREE.CircleGeometry(0.055, 9), getCachedPS1Lambert(0x14532d));
    speaker.position.set(0.085, 0.1, 0.126);
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.025, 8), getCachedPS1Lambert(0xfef3c7));
    knob.rotation.x = Math.PI / 2;
    knob.position.set(-0.075, 0.035, 0.13);
    spinParts.push({ obj: knob, axis: 'z', speed: 0.35 });
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.32, 5), getCachedPS1Lambert(0xd4d4d8));
    antenna.position.set(0.14, 0.35, -0.03);
    antenna.rotation.z = 0.25;
    g.add(shell, face, display, speaker, knob, antenna);
    return { group: g, dialMat, glowHexA: 0x22c55e, glowHexB: 0x86efac, spinParts };
  }

  if (catalogId === 'radio_night_theme') {
    const shell = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.22), getCachedPS1Lambert(0x172554));
    shell.position.y = 0.09;
    const dialMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });
    const clockFace = new THREE.Mesh(new THREE.CircleGeometry(0.07, 10), dialMat);
    clockFace.position.set(-0.07, 0.2, 0.01);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), getCachedPS1Lambert(0xbfdbfe));
    moon.position.set(0.09, 0.2, 0.01);
    const shadow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), getCachedPS1Lambert(0x172554));
    shadow.position.set(0.115, 0.22, 0.035);
    const display = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.07, 0.015), dialMat);
    display.position.set(0, 0.07, 0.116);
    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.006, 0.24, 5), getCachedPS1Lambert(0x94a3b8));
    antenna.position.set(-0.14, 0.32, -0.04);
    antenna.rotation.z = -0.3;
    g.add(shell, clockFace, moon, shadow, display, antenna);
    return { group: g, dialMat, glowHexA: 0x2563eb, glowHexB: 0x93c5fd };
  }

  if (catalogId === 'radio_still_life') {
    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.2), getCachedPS1Lambert(0x3f3152));
    cabinet.position.y = 0.1;
    const dialMat = new THREE.MeshBasicMaterial({ color: 0xc4b5fd });
    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.09, 0.012), dialMat);
    grille.position.set(0, 0.11, 0.105);
    const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.13, 7), getCachedPS1Lambert(0x7c3aed));
    vase.position.set(0.12, 0.265, 0);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 5), getCachedPS1Lambert(0x4d7c0f));
    stem.position.set(0.12, 0.38, 0);
    const flower = new THREE.Mesh(new THREE.DodecahedronGeometry(0.045, 0), getCachedPS1Lambert(0xf0abfc));
    flower.position.set(0.12, 0.45, 0);
    flower.rotation.y = 0.3;
    spinParts.push({ obj: flower, axis: 'y', speed: 0.18 });
    g.add(cabinet, grille, vase, stem, flower);
    return { group: g, dialMat, glowHexA: 0xa78bfa, glowHexB: 0xe9d5ff, spinParts };
  }

  // Generic CRT radio fallback.
  const tv = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.28), getCachedPS1Lambert(0x27272a));
  tv.position.y = 0.14;
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const crt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.17, 0.018), dialMat);
  crt.position.set(-0.04, 0.15, 0.142);
  const knobGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.02, 8);
  const knobMat = getCachedPS1Lambert(0x71717a);
  for (const ky of [0.19, 0.12]) {
    const k = new THREE.Mesh(knobGeo, knobMat);
    k.rotation.x = Math.PI / 2;
    k.position.set(0.125, ky, 0.145);
    g.add(k);
  }
  const antGeo = new THREE.CylinderGeometry(0.005, 0.007, 0.38, 5);
  const antMat = getCachedPS1Lambert(0xa1a1aa);
  const antL = new THREE.Mesh(antGeo, antMat);
  antL.position.set(-0.08, 0.43, -0.02);
  antL.rotation.z = 0.42;
  const antR = new THREE.Mesh(antGeo, antMat);
  antR.position.set(0.08, 0.43, -0.02);
  antR.rotation.z = -0.42;
  g.add(tv, crt, antL, antR);
  return { group: g, dialMat, glowHexA: 0x0284c7, glowHexB: 0x7dd3fc };
}

