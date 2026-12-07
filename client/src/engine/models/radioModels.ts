import * as THREE from 'three';
import { getCachedPS1Lambert } from './assetCache.js';

export interface RadioSpinPart {
  obj: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  speed: number;
}

export interface RadioBobPart {
  obj: THREE.Object3D;
  baseY: number;
  amp: number;
  speed: number;
  offset: number;
}

export interface RadioVisual {
  group: THREE.Group;
  dialMat: THREE.MeshBasicMaterial;
  glowHexA: number;
  glowHexB: number;
  spinParts?: RadioSpinPart[];
  bobParts?: RadioBobPart[];
  swingPivot?: THREE.Object3D;
}

type RadioFactory = () => RadioVisual;

/** Helper curto para criar mesh PS1 já posicionado/rotacionado sem boilerplate. */
function part(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  return m;
}

// ============================================================================
// 17 MODELOS 3D ÚNICOS DE RÁDIOS COLECIONÁVEIS — REFEITOS DO ZERO (PS1 DIORAMAS)
// ZERO PointLight dinâmico (a accentLight única do GameEngine cuida da luz local).
// ============================================================================

/** 1. Terminal Mainframe IBM 7094 (1961 — Daisy Bell) */
function buildRadioDaisy(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const beige = getCachedPS1Lambert(0xc9c3b2);
  const darkMetal = getCachedPS1Lambert(0x363940);
  const chrome = getCachedPS1Lambert(0x9ca3af);
  const tapeMat = getCachedPS1Lambert(0x18181b);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  // Pedestal mainframe + teclado mecânico inclinado
  g.add(part(new THREE.BoxGeometry(0.46, 0.08, 0.34), darkMetal, 0, 0.04, 0));
  g.add(part(new THREE.BoxGeometry(0.42, 0.28, 0.24), beige, 0, 0.22, -0.04));
  // Moldura CRT recuada + tela fósforo verde
  g.add(part(new THREE.BoxGeometry(0.24, 0.18, 0.025), darkMetal, -0.07, 0.23, 0.082));
  g.add(part(new THREE.BoxGeometry(0.2, 0.14, 0.015), dialMat, -0.07, 0.23, 0.094));
  // Teclado inclinado na frente + teclas individuais
  const kb = part(new THREE.BoxGeometry(0.38, 0.032, 0.12), beige, 0, 0.095, 0.11, 0.22, 0, 0);
  g.add(kb);
  for (let i = -3; i <= 3; i++) {
    g.add(part(new THREE.BoxGeometry(0.035, 0.018, 0.025), darkMetal, i * 0.048, 0.112, 0.105, 0.22, 0, 0));
  }
  // Torre lateral com 2 carretéis magnéticos giratórios sincronizados
  g.add(part(new THREE.BoxGeometry(0.14, 0.34, 0.2), darkMetal, 0.16, 0.25, -0.04));
  for (const [ry, spd] of [[0.34, 2.4], [0.2, -1.9]] as const) {
    const reel = new THREE.Group();
    reel.position.set(0.16, ry, 0.072);
    reel.add(part(new THREE.CylinderGeometry(0.056, 0.056, 0.016, 12), chrome, 0, 0, 0, Math.PI / 2));
    reel.add(part(new THREE.CylinderGeometry(0.038, 0.038, 0.02, 10), tapeMat, 0, 0, 0, Math.PI / 2));
    reel.add(part(new THREE.BoxGeometry(0.088, 0.012, 0.022), beige, 0, 0, 0));
    g.add(reel);
    spinParts.push({ obj: reel, axis: 'z', speed: spd });
  }
  // Fita magnética esticada entre os dois carretéis
  g.add(part(new THREE.BoxGeometry(0.01, 0.15, 0.008), tapeMat, 0.115, 0.27, 0.072));

  return { group: g, dialMat, glowHexA: 0x16a34a, glowHexB: 0x86efac, spinParts };
}

/** 2. Transceptor Militar UVB-76 / Lincolnshire Poacher (Estação de Números) */
function buildRadioNumbers(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const olive = getCachedPS1Lambert(0x36432e);
  const darkOlive = getCachedPS1Lambert(0x21291c);
  const gunmetal = getCachedPS1Lambert(0x27272a);
  const steel = getCachedPS1Lambert(0x9ca3af);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

  // Gabinete militar blindado com protetores de canto
  g.add(part(new THREE.BoxGeometry(0.44, 0.28, 0.24), olive, 0, 0.14, 0));
  g.add(part(new THREE.BoxGeometry(0.46, 0.035, 0.26), darkOlive, 0, 0.018, 0));
  g.add(part(new THREE.BoxGeometry(0.46, 0.03, 0.26), darkOlive, 0, 0.28, 0));
  // Alças laterais de ferro
  for (const sx of [-0.23, 0.23]) {
    g.add(part(new THREE.TorusGeometry(0.05, 0.01, 5, 10, Math.PI), gunmetal, sx, 0.15, 0, 0, Math.PI / 2, sx > 0 ? -Math.PI / 2 : Math.PI / 2));
  }
  // Grade circular de alto-falante à esquerda
  g.add(part(new THREE.CylinderGeometry(0.078, 0.078, 0.018, 12), gunmetal, -0.11, 0.14, 0.122, Math.PI / 2));
  for (let i = -2; i <= 2; i++) {
    g.add(part(new THREE.BoxGeometry(0.13, 0.008, 0.012), darkOlive, -0.11, 0.14 + i * 0.024, 0.13));
  }
  // Dois visores VU iluminados em vermelho + seletor de frequência giratório
  g.add(part(new THREE.BoxGeometry(0.075, 0.055, 0.014), dialMat, 0.04, 0.19, 0.122));
  g.add(part(new THREE.BoxGeometry(0.075, 0.055, 0.014), dialMat, 0.14, 0.19, 0.122));
  const dialKnob = new THREE.Group();
  dialKnob.position.set(0.09, 0.095, 0.128);
  dialKnob.add(part(new THREE.CylinderGeometry(0.042, 0.046, 0.025, 10), gunmetal, 0, 0, 0, Math.PI / 2));
  dialKnob.add(part(new THREE.BoxGeometry(0.01, 0.042, 0.03), steel, 0, 0.014, 0.006));
  g.add(dialKnob);
  spinParts.push({ obj: dialKnob, axis: 'z', speed: 0.45 });
  // Monofone militar pousado no topo
  g.add(part(new THREE.BoxGeometry(0.24, 0.042, 0.055), gunmetal, -0.04, 0.315, 0.02, 0, 0.16, 0));
  g.add(part(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 8), gunmetal, -0.14, 0.305, 0.04, Math.PI / 2));
  g.add(part(new THREE.CylinderGeometry(0.036, 0.036, 0.045, 8), gunmetal, 0.06, 0.305, 0.005, Math.PI / 2));
  // Antena telescópica longa com farol vermelho na ponta
  g.add(part(new THREE.CylinderGeometry(0.005, 0.011, 0.68, 6), steel, 0.17, 0.62, -0.06, 0, 0, -0.1));
  g.add(part(new THREE.SphereGeometry(0.022, 7, 6), dialMat, 0.205, 0.95, -0.06));

  return { group: g, dialMat, glowHexA: 0xdc2626, glowHexB: 0xfca5a5, spinParts };
}

/** 3. Gramofone / Vitrola Histórica 1922 (Amazing Grace) */
function buildRadioAmazingGrace(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const mahogany = getCachedPS1Lambert(0x5c241c);
  const trimWood = getCachedPS1Lambert(0x3f1711);
  const brass = getCachedPS1Lambert(0xd4a13e);
  const vinyl = getCachedPS1Lambert(0x111114);
  const cream = getCachedPS1Lambert(0xe7dec8);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  // Base de mogno entalhada com pés de latão
  g.add(part(new THREE.BoxGeometry(0.4, 0.13, 0.36), mahogany, 0, 0.08, 0));
  g.add(part(new THREE.BoxGeometry(0.43, 0.025, 0.39), trimWood, 0, 0.02, 0));
  g.add(part(new THREE.BoxGeometry(0.42, 0.022, 0.38), trimWood, 0, 0.15, 0));
  // Manivela lateral de latão
  const crank = new THREE.Group();
  crank.position.set(0.21, 0.08, 0.02);
  crank.add(part(new THREE.CylinderGeometry(0.009, 0.009, 0.08, 6), brass, 0.04, 0, 0, 0, 0, Math.PI / 2));
  crank.add(part(new THREE.BoxGeometry(0.014, 0.075, 0.014), brass, 0.075, -0.032, 0));
  crank.add(part(new THREE.CylinderGeometry(0.014, 0.014, 0.045, 7), trimWood, 0.095, -0.065, 0, 0, 0, Math.PI / 2));
  g.add(crank);
  spinParts.push({ obj: crank, axis: 'x', speed: 1.2 });

  // Prato giratório com disco de vinil 78rpm + selo central luminoso
  const platter = new THREE.Group();
  platter.position.set(-0.02, 0.172, 0.02);
  platter.add(part(new THREE.CylinderGeometry(0.145, 0.15, 0.014, 16), brass, 0, 0, 0));
  platter.add(part(new THREE.CylinderGeometry(0.138, 0.138, 0.018, 16), vinyl, 0, 0.006, 0));
  platter.add(part(new THREE.TorusGeometry(0.1, 0.003, 4, 16), cream, 0, 0.016, 0, Math.PI / 2));
  platter.add(part(new THREE.CylinderGeometry(0.044, 0.044, 0.022, 12), dialMat, 0, 0.009, 0));
  platter.add(part(new THREE.BoxGeometry(0.06, 0.006, 0.01), trimWood, 0, 0.021, 0));
  g.add(platter);
  spinParts.push({ obj: platter, axis: 'y', speed: 1.75 });

  // Braço fonocaptor e corneta acústica floral de latão
  g.add(part(new THREE.CylinderGeometry(0.026, 0.034, 0.12, 8), brass, 0.13, 0.21, -0.11));
  g.add(part(new THREE.CylinderGeometry(0.01, 0.01, 0.18, 6), brass, 0.07, 0.2, -0.02, Math.PI / 2, 0.45, 0));
  g.add(part(new THREE.CylinderGeometry(0.025, 0.036, 0.22, 8), brass, 0.09, 0.34, -0.13, 0.55, 0, 0.2));
  g.add(part(new THREE.ConeGeometry(0.165, 0.28, 12, 1, true), brass, -0.01, 0.46, -0.04, -1.12, 0.15, 0.18));
  g.add(part(new THREE.TorusGeometry(0.165, 0.012, 6, 12), brass, -0.04, 0.52, 0.075, 0.45, 0.15, 0.18));

  return { group: g, dialMat, glowHexA: 0xf59e0b, glowHexB: 0xfef08a, spinParts };
}

/** 4. Walkman Clínico de Eletrochoque com Fita Desenrolada (The Lobotomy) */
function buildRadioLobotomy(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const clinicWhite = getCachedPS1Lambert(0xdbe0e6);
  const slate = getCachedPS1Lambert(0x3f444c);
  const tapeMat = getCachedPS1Lambert(0x18181b);
  const bloodRed = getCachedPS1Lambert(0x991b1b);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e });

  // Gravador clínico inclinado sobre pasta médica
  g.add(part(new THREE.BoxGeometry(0.32, 0.018, 0.24), getCachedPS1Lambert(0xcbd5e1), 0, 0.009, 0, 0, 0.15));
  g.add(part(new THREE.BoxGeometry(0.28, 0.075, 0.18), clinicWhite, 0, 0.056, 0));
  g.add(part(new THREE.BoxGeometry(0.19, 0.014, 0.11), slate, -0.02, 0.096, 0));
  // Dois carretéis de cassete girando em velocidades erráticas
  for (const [rx, spd] of [[-0.068, 3.6], [0.028, -1.4]] as const) {
    const spool = new THREE.Group();
    spool.position.set(rx, 0.104, 0);
    spool.add(part(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 9), clinicWhite));
    spool.add(part(new THREE.BoxGeometry(0.042, 0.015, 0.01), dialMat));
    g.add(spool);
    spinParts.push({ obj: spool, axis: 'y', speed: spd });
  }
  // Botões clínicos + LED REC pulsante
  for (let i = 0; i < 4; i++) {
    g.add(part(new THREE.BoxGeometry(0.022, 0.022, 0.025), i === 0 ? bloodRed : slate, -0.09 + i * 0.042, 0.085, -0.095));
  }
  g.add(part(new THREE.BoxGeometry(0.032, 0.018, 0.032), dialMat, 0.105, 0.098, -0.045));
  // Fita magnética desenrolada em laços sobre o chão
  g.add(part(new THREE.TorusGeometry(0.11, 0.007, 4, 14), tapeMat, 0.15, 0.012, 0.11, Math.PI / 2, 0, 0.3));
  g.add(part(new THREE.TorusGeometry(0.065, 0.006, 4, 12), tapeMat, 0.21, 0.015, 0.02, Math.PI / 2));
  // Fones clínicos com arco metálico e almofadas
  g.add(part(new THREE.TorusGeometry(0.1, 0.01, 5, 12, Math.PI), slate, -0.17, 0.055, 0.12, Math.PI / 2, 0, -0.5));
  g.add(part(new THREE.CylinderGeometry(0.038, 0.038, 0.026, 9), bloodRed, -0.26, 0.042, 0.15, 0, 0, Math.PI / 2));
  g.add(part(new THREE.CylinderGeometry(0.038, 0.038, 0.026, 9), bloodRed, -0.09, 0.042, 0.19, 0, 0, Math.PI / 2));

  return { group: g, dialMat, glowHexA: 0xe11d48, glowHexB: 0xfda4af, spinParts };
}

/** 5. Radinho Rosa Pendurado por uma Corda no Teto (Sayonara — DDLC!) */
function buildRadioSayonara(): RadioVisual {
  const g = new THREE.Group();
  const swingPivot = new THREE.Group();
  swingPivot.position.y = 3.65;
  g.add(swingPivot);

  const ropeMat = getCachedPS1Lambert(0x8c6d46);
  const ropeDark = getCachedPS1Lambert(0x634a2d);
  const pink = getCachedPS1Lambert(0xf472b6);
  const deepPink = getCachedPS1Lambert(0xdb2777);
  const cream = getCachedPS1Lambert(0xfdf2f8);
  const bowRed = getCachedPS1Lambert(0xe11d48);
  const chrome = getCachedPS1Lambert(0xe2e8f0);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xf9a8d4 });

  // Corda trançada descendo do teto + laço duplo no nó
  swingPivot.add(part(new THREE.CylinderGeometry(0.013, 0.015, 2.34, 7), ropeMat, 0, -1.17, 0));
  for (let i = 0; i < 4; i++) {
    swingPivot.add(part(new THREE.TorusGeometry(0.022, 0.008, 4, 8), ropeDark, 0, -2.26 - i * 0.026, 0, Math.PI / 2));
  }
  swingPivot.add(part(new THREE.TorusGeometry(0.044, 0.013, 5, 10), ropeMat, 0, -2.37, 0, 0, Math.PI / 4));

  // Radinho fofo rosa-pastel inclinado pendurado na altura do peito (y ≈ 1.15m)
  const radio = new THREE.Group();
  radio.position.y = -2.5;
  radio.rotation.z = 0.09;
  radio.add(part(new THREE.BoxGeometry(0.36, 0.22, 0.15), pink));
  radio.add(part(new THREE.BoxGeometry(0.32, 0.175, 0.016), cream, 0, 0, 0.073));
  // Alto-falante flor + botões coração
  radio.add(part(new THREE.CylinderGeometry(0.064, 0.064, 0.016, 12), deepPink, -0.078, -0.005, 0.082, Math.PI / 2));
  radio.add(part(new THREE.CylinderGeometry(0.032, 0.032, 0.02, 10), cream, -0.078, -0.005, 0.084, Math.PI / 2));
  // Dial luminoso rosa + botões creme
  radio.add(part(new THREE.BoxGeometry(0.125, 0.052, 0.016), dialMat, 0.075, 0.036, 0.083));
  for (const bx of [0.035, 0.075, 0.115]) {
    radio.add(part(new THREE.CylinderGeometry(0.015, 0.015, 0.022, 8), deepPink, bx, -0.042, 0.085, Math.PI / 2));
  }
  // Alça cromada superior + antena torta + lacinho vermelho icônico
  radio.add(part(new THREE.BoxGeometry(0.24, 0.018, 0.018), chrome, 0, 0.135, 0));
  radio.add(part(new THREE.BoxGeometry(0.018, 0.035, 0.018), chrome, -0.11, 0.12, 0));
  radio.add(part(new THREE.BoxGeometry(0.018, 0.035, 0.018), chrome, 0.11, 0.12, 0));
  radio.add(part(new THREE.CylinderGeometry(0.004, 0.006, 0.28, 5), chrome, 0.14, 0.22, -0.02, 0, 0, -0.35));
  radio.add(part(new THREE.BoxGeometry(0.055, 0.038, 0.028), bowRed, -0.145, 0.115, 0.055, 0, 0, 0.38));
  radio.add(part(new THREE.BoxGeometry(0.055, 0.038, 0.028), bowRed, -0.095, 0.115, 0.055, 0, 0, -0.38));
  radio.add(part(new THREE.SphereGeometry(0.02, 6, 5), bowRed, -0.12, 0.112, 0.062));

  swingPivot.add(radio);
  return { group: g, dialMat, glowHexA: 0xec4899, glowHexB: 0xfbcfe8, swingPivot };
}

/** 6. Rádio Cathedral 1940 Carbonizado com Brasas Vivas (I Don't Want to Set the World on Fire) */
function buildRadioWorldOnFire(): RadioVisual {
  const g = new THREE.Group();
  const bobParts: RadioBobPart[] = [];
  const charWood = getCachedPS1Lambert(0x1c1410);
  const burntTrim = getCachedPS1Lambert(0x2e1f17);
  const ashMat = getCachedPS1Lambert(0x272320);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });

  // Tapete de cinzas + carvões incandescentes ao redor
  g.add(part(new THREE.CircleGeometry(0.32, 12), ashMat, 0, 0.008, 0, -Math.PI / 2));
  // Gabinete Cathedral arqueado (anos 40) carbonizado
  g.add(part(new THREE.BoxGeometry(0.42, 0.24, 0.24), charWood, 0, 0.12, 0));
  g.add(part(new THREE.CylinderGeometry(0.21, 0.21, 0.24, 12, 1, false, 0, Math.PI), charWood, 0, 0.24, 0, 0, Math.PI / 2, Math.PI / 2));
  g.add(part(new THREE.BoxGeometry(0.45, 0.03, 0.27), burntTrim, 0, 0.015, 0));
  // Fendas horizontais incandescentes + arco de brasa
  for (const ly of [0.12, 0.165, 0.21, 0.255]) {
    g.add(part(new THREE.BoxGeometry(0.24, 0.018, 0.016), dialMat, 0, ly, 0.122));
  }
  // Mostrador redondo derretido + 3 knobs
  g.add(part(new THREE.CylinderGeometry(0.042, 0.042, 0.016, 10), dialMat, 0, 0.068, 0.123, Math.PI / 2));
  for (const kx of [-0.12, 0.12]) {
    g.add(part(new THREE.CylinderGeometry(0.022, 0.026, 0.024, 8), burntTrim, kx, 0.065, 0.125, Math.PI / 2));
  }
  // Brasas flutuantes / faíscas subindo devagar
  for (const [cx, cy, cz, off] of [[0.2, 0.035, 0.15, 0], [-0.19, 0.03, 0.14, 2.1], [0.05, 0.44, 0.02, 4.2]] as const) {
    const ember = part(new THREE.DodecahedronGeometry(0.028, 0), dialMat, cx, cy, cz);
    g.add(ember);
    if (cy > 0.2) bobParts.push({ obj: ember, baseY: cy, amp: 0.045, speed: 2.6, offset: off });
  }

  return { group: g, dialMat, glowHexA: 0xea580c, glowHexB: 0xfef08a, bobParts };
}

/** 7. Órgão-Relicário Profanado com Velas Carmesim (Heretic) */
function buildRadioHeretic(): RadioVisual {
  const g = new THREE.Group();
  const bobParts: RadioBobPart[] = [];
  const obsidian = getCachedPS1Lambert(0x1a1214);
  const iron = getCachedPS1Lambert(0x3f3f46);
  const brass = getCachedPS1Lambert(0x854d0e);
  const wax = getCachedPS1Lambert(0x7f1d1d);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

  // Altar gótico em degraus
  g.add(part(new THREE.BoxGeometry(0.42, 0.045, 0.3), obsidian, 0, 0.022, 0));
  g.add(part(new THREE.BoxGeometry(0.34, 0.36, 0.22), obsidian, 0, 0.22, 0));
  // 5 tubos de órgão de latão escurecido coroando o topo
  for (const [px, ph] of [[-0.12, 0.18], [-0.06, 0.25], [0, 0.32], [0.06, 0.25], [0.12, 0.18]] as const) {
    g.add(part(new THREE.CylinderGeometry(0.018, 0.02, ph, 7), brass, px, 0.4 + ph * 0.5, -0.05));
  }
  // Vitral carmesim brilhante atrás de grade de ferro
  g.add(part(new THREE.BoxGeometry(0.22, 0.25, 0.016), dialMat, 0, 0.23, 0.108));
  g.add(part(new THREE.BoxGeometry(0.024, 0.26, 0.024), iron, 0, 0.23, 0.118));
  g.add(part(new THREE.BoxGeometry(0.19, 0.024, 0.024), iron, 0, 0.16, 0.118));
  g.add(part(new THREE.BoxGeometry(0.15, 0.018, 0.024), iron, 0, 0.29, 0.118));
  // 3 velas de cera vermelha derretida com chamas oscilantes
  for (const [cx, ch, cz, off] of [[-0.11, 0.11, 0.05, 0], [0.11, 0.085, 0.05, 1.8], [0.17, 0.07, 0.11, 3.6]] as const) {
    const baseY = cx > 0.14 ? 0.045 : 0.4;
    g.add(part(new THREE.CylinderGeometry(0.022, 0.027, ch, 7), wax, cx, baseY + ch * 0.5, cz));
    const flame = part(new THREE.OctahedronGeometry(0.02, 0), dialMat, cx, baseY + ch + 0.026, cz);
    g.add(flame);
    bobParts.push({ obj: flame, baseY: baseY + ch + 0.026, amp: 0.012, speed: 5.5, offset: off });
  }

  return { group: g, dialMat, glowHexA: 0xb91c1c, glowHexB: 0xfca5a5, bobParts };
}

/** 8. Monólito Abissal Sem Botões com Anel Orbital (The Silhouette) */
function buildRadioSilhouette(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const bobParts: RadioBobPart[] = [];
  const voidBlack = getCachedPS1Lambert(0x070709);
  const obsidian = getCachedPS1Lambert(0x18181b);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });

  // Base em pedestal escuro + monólito inclinado impossível
  g.add(part(new THREE.CylinderGeometry(0.19, 0.23, 0.035, 8), obsidian, 0, 0.018, 0));
  const slab = new THREE.Group();
  slab.position.set(0, 0.28, 0);
  slab.rotation.z = 0.05;
  slab.add(part(new THREE.BoxGeometry(0.24, 0.48, 0.12), voidBlack));
  slab.add(part(new THREE.BoxGeometry(0.252, 0.016, 0.13), dialMat, 0, 0.08, 0));
  slab.add(part(new THREE.BoxGeometry(0.014, 0.14, 0.13), dialMat, 0, 0.08, 0));
  g.add(slab);
  bobParts.push({ obj: slab, baseY: 0.28, amp: 0.032, speed: 1.8, offset: 0 });

  // Anel orbital fino girando ao redor do monólito
  const halo = part(new THREE.TorusGeometry(0.22, 0.008, 5, 18), dialMat, 0, 0.34, 0, 1.15, 0.3, 0);
  g.add(halo);
  spinParts.push({ obj: halo, axis: 'y', speed: 0.9 });

  return { group: g, dialMat, glowHexA: 0xcbd5e1, glowHexB: 0xffffff, spinParts, bobParts };
}

/** 9. Transistor de Bolso Amassado com Etiqueta Apagada (Forgotten) */
function buildRadioForgotten(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const wornTan = getCachedPS1Lambert(0x575046);
  const darkTrim = getCachedPS1Lambert(0x262420);
  const paper = getCachedPS1Lambert(0xd6c9a8);
  const chrome = getCachedPS1Lambert(0xa3a3a3);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xd4d4d4 });

  // Carcaça amassada levemente tombada + alça de couro caída
  const body = new THREE.Group();
  body.position.set(0, 0.12, 0);
  body.rotation.z = -0.06;
  body.add(part(new THREE.BoxGeometry(0.36, 0.24, 0.18), wornTan));
  body.add(part(new THREE.BoxGeometry(0.34, 0.22, 0.014), darkTrim, 0, 0, 0.088));
  // Grade perfurada vertical + etiqueta rasgada torta
  for (let i = -3; i <= 0; i++) {
    body.add(part(new THREE.BoxGeometry(0.014, 0.16, 0.018), wornTan, -0.05 + i * 0.032, 0, 0.092));
  }
  body.add(part(new THREE.BoxGeometry(0.12, 0.05, 0.018), dialMat, 0.085, 0.05, 0.092));
  body.add(part(new THREE.BoxGeometry(0.115, 0.075, 0.01), paper, 0.082, -0.045, 0.098, 0, 0, -0.14));
  // Roda de sintonia girando lentamente sem achar estação
  const wheel = new THREE.Group();
  wheel.position.set(0.085, 0.05, 0.106);
  wheel.add(part(new THREE.CylinderGeometry(0.032, 0.032, 0.016, 10), darkTrim, 0, 0, 0, Math.PI / 2));
  wheel.add(part(new THREE.BoxGeometry(0.008, 0.036, 0.02), chrome, 0, 0.01, 0));
  body.add(wheel);
  spinParts.push({ obj: wheel, axis: 'z', speed: 0.32 });
  // Antena dobrada ao meio
  body.add(part(new THREE.CylinderGeometry(0.004, 0.006, 0.22, 5), chrome, -0.13, 0.22, -0.04, 0, 0, 0.12));
  body.add(part(new THREE.CylinderGeometry(0.003, 0.004, 0.2, 5), chrome, -0.07, 0.34, -0.04, 0, 0, -0.95));
  g.add(body);
  // Alça caída no chão ao lado
  g.add(part(new THREE.TorusGeometry(0.08, 0.01, 4, 10, Math.PI), darkTrim, -0.22, 0.012, 0.06, Math.PI / 2, 0, 0.6));

  return { group: g, dialMat, glowHexA: 0x737373, glowHexB: 0xe5e5e5, spinParts };
}

/** 10. Transmissor Industrial de Trombetas Distorcidas (Half-Life 2) */
function buildRadioDistortedTrumpets(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const rust = getCachedPS1Lambert(0x4a341e);
  const brass = getCachedPS1Lambert(0xc59326);
  const copper = getCachedPS1Lambert(0x9a4d22);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

  // Gerador industrial pesado com manômetro âmbar
  g.add(part(new THREE.BoxGeometry(0.4, 0.2, 0.26), rust, 0, 0.1, 0));
  g.add(part(new THREE.CylinderGeometry(0.05, 0.05, 0.02, 10), dialMat, 0, 0.11, 0.134, Math.PI / 2));
  g.add(part(new THREE.BoxGeometry(0.11, 0.02, 0.02), copper, -0.12, 0.1, 0.135));
  g.add(part(new THREE.BoxGeometry(0.11, 0.02, 0.02), copper, 0.12, 0.1, 0.135));
  // 3 cornetas de latão tortas apontando em ângulos dissonantes
  const horns: Array<[number, number, number, number, number]> = [
    [-0.12, 0.28, 0.03, 0.28, -0.22],
    [0.12, 0.29, 0.04, -0.22, 0.26],
    [0.0, 0.38, -0.02, -0.15, 0.04],
  ];
  for (const [hx, hy, hz, ry, rz] of horns) {
    const hGrp = new THREE.Group();
    hGrp.position.set(hx, hy, hz);
    hGrp.rotation.set(0, ry, rz);
    hGrp.add(part(new THREE.CylinderGeometry(0.02, 0.032, 0.16, 7), copper, 0, 0, -0.08, Math.PI / 2));
    hGrp.add(part(new THREE.ConeGeometry(0.088, 0.22, 10, 1, true), brass, 0, 0, 0.08, Math.PI / 2));
    hGrp.add(part(new THREE.TorusGeometry(0.088, 0.008, 5, 10), brass, 0, 0, 0.19));
    g.add(hGrp);
  }
  // Bobina de transmissão girando atrás
  const coil = new THREE.Group();
  coil.position.set(0, 0.27, -0.11);
  coil.add(part(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 8), copper));
  coil.add(part(new THREE.BoxGeometry(0.14, 0.015, 0.015), brass, 0, 0.05, 0));
  g.add(coil);
  spinParts.push({ obj: coil, axis: 'y', speed: 2.0 });

  return { group: g, dialMat, glowHexA: 0xd97706, glowHexB: 0xfde68a, spinParts };
}

/** 11. Caixa de Música de Vidro Estilhaçado sob Chuva (Shattered Dream) */
function buildRadioShatteredDream(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const bobParts: RadioBobPart[] = [];
  const deepTeal = getCachedPS1Lambert(0x164e63);
  const shardMat = getCachedPS1Lambert(0x99f6e4);
  const brass = getCachedPS1Lambert(0xfbbf24);
  const rainMat = getCachedPS1Lambert(0x38bdf8);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });

  // Gabinete azul-petróleo aberto revelando cilindro musical dourado giratório
  g.add(part(new THREE.BoxGeometry(0.38, 0.16, 0.24), deepTeal, 0, 0.08, 0));
  g.add(part(new THREE.BoxGeometry(0.28, 0.08, 0.14), dialMat, 0, 0.16, 0));
  const drum = new THREE.Group();
  drum.position.set(0, 0.21, 0);
  drum.add(part(new THREE.CylinderGeometry(0.042, 0.042, 0.22, 10), brass, 0, 0, 0, 0, 0, Math.PI / 2));
  drum.add(part(new THREE.BoxGeometry(0.2, 0.095, 0.01), brass));
  g.add(drum);
  spinParts.push({ obj: drum, axis: 'x', speed: 1.5 });

  // Cacos de cristal estilhaçados flutuando congelados ao redor
  const shardCoords: Array<[number, number, number, number]> = [
    [-0.17, 0.28, 0.09, 0],
    [0.18, 0.32, 0.06, 1.5],
    [-0.08, 0.39, -0.08, 3.1],
    [0.09, 0.36, -0.1, 4.4],
  ];
  for (const [sx, sy, sz, off] of shardCoords) {
    const sh = part(new THREE.TetrahedronGeometry(0.055, 0), shardMat, sx, sy, sz, off, off * 0.7, 0.3);
    g.add(sh);
    bobParts.push({ obj: sh, baseY: sy, amp: 0.025, speed: 2.2, offset: off });
  }
  // Gotas de chuva suspensas no ar
  for (const [rx, ry, rz, off] of [[-0.04, 0.44, 0.06, 0.5], [0.11, 0.46, 0.02, 2.5]] as const) {
    const drop = part(new THREE.ConeGeometry(0.014, 0.055, 6), rainMat, rx, ry, rz);
    g.add(drop);
    bobParts.push({ obj: drop, baseY: ry, amp: 0.03, speed: 3.1, offset: off });
  }

  return { group: g, dialMat, glowHexA: 0x0284c7, glowHexB: 0xbae6fd, spinParts, bobParts };
}

/** 12. Mini TV-Rádio Retrô Pop Anos 80 (New Normal — Jack Stauber) */
function buildRadioNewNormal(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const forest = getCachedPS1Lambert(0x15803d);
  const orange = getCachedPS1Lambert(0xf97316);
  const cream = getCachedPS1Lambert(0xfef3c7);
  const vhsBlack = getCachedPS1Lambert(0x18181b);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x86efac });

  // Gabinete colorido retrô com fita VHS meio ejetada
  g.add(part(new THREE.BoxGeometry(0.4, 0.25, 0.24), forest, 0, 0.125, 0));
  g.add(part(new THREE.BoxGeometry(0.35, 0.19, 0.016), orange, 0, 0.13, 0.122));
  // Mini tela CRT brilhante com "sorriso" estilizado
  g.add(part(new THREE.BoxGeometry(0.17, 0.125, 0.016), dialMat, -0.065, 0.145, 0.132));
  g.add(part(new THREE.BoxGeometry(0.02, 0.02, 0.012), vhsBlack, -0.1, 0.165, 0.138));
  g.add(part(new THREE.BoxGeometry(0.02, 0.02, 0.012), vhsBlack, -0.03, 0.165, 0.138));
  g.add(part(new THREE.BoxGeometry(0.08, 0.014, 0.012), vhsBlack, -0.065, 0.12, 0.138));
  // Botão rotativo amarelo + grade redonda à direita
  const knob = new THREE.Group();
  knob.position.set(0.105, 0.17, 0.138);
  knob.add(part(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 9), cream, 0, 0, 0, Math.PI / 2));
  knob.add(part(new THREE.BoxGeometry(0.01, 0.04, 0.028), forest));
  g.add(knob);
  spinParts.push({ obj: knob, axis: 'z', speed: 0.7 });
  g.add(part(new THREE.CylinderGeometry(0.044, 0.044, 0.016, 10), vhsBlack, 0.105, 0.085, 0.13, Math.PI / 2));
  // Fita VHS meio ejetada na fenda inferior
  g.add(part(new THREE.BoxGeometry(0.18, 0.03, 0.12), vhsBlack, -0.04, 0.045, 0.16));
  // Antena de orelha de coelho assimétrica
  g.add(part(new THREE.CylinderGeometry(0.004, 0.006, 0.34, 5), cream, -0.08, 0.39, -0.02, 0, 0, 0.42));
  g.add(part(new THREE.CylinderGeometry(0.004, 0.006, 0.28, 5), cream, 0.09, 0.36, -0.02, 0, 0, -0.58));

  return { group: g, dialMat, glowHexA: 0x22c55e, glowHexB: 0xbbf7d0, spinParts };
}

/** 13. Rádio-Relógio Lunar Noturno (No, I'm Not a Human — Night Theme) */
function buildRadioNightTheme(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const midnight = getCachedPS1Lambert(0x172554);
  const deepBlue = getCachedPS1Lambert(0x0f172a);
  const paleMoon = getCachedPS1Lambert(0xdbeafe);
  const silver = getCachedPS1Lambert(0x94a3b8);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0x60a5fa });

  // Gabinete azul-meia-noite + visor digital largo
  g.add(part(new THREE.BoxGeometry(0.42, 0.18, 0.22), midnight, 0, 0.09, 0));
  g.add(part(new THREE.BoxGeometry(0.34, 0.085, 0.016), deepBlue, 0, 0.095, 0.11));
  g.add(part(new THREE.BoxGeometry(0.3, 0.055, 0.018), dialMat, 0, 0.095, 0.114));
  // Cúpula celeste giratória no topo com lua crescente + estrelas orbitando
  const dome = new THREE.Group();
  dome.position.set(0, 0.29, 0);
  dome.add(part(new THREE.SphereGeometry(0.072, 10, 8), paleMoon, 0, 0, 0));
  dome.add(part(new THREE.SphereGeometry(0.066, 10, 8), midnight, 0.032, 0.018, 0.035));
  const starRing = new THREE.Group();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    starRing.add(part(new THREE.OctahedronGeometry(0.016, 0), dialMat, Math.cos(a) * 0.14, Math.sin(a * 2) * 0.02, Math.sin(a) * 0.14));
  }
  dome.add(starRing);
  g.add(dome);
  spinParts.push({ obj: starRing, axis: 'y', speed: 0.85 });
  // Sinos de despertador vazios + antena fina
  g.add(part(new THREE.SphereGeometry(0.042, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), silver, -0.15, 0.19, 0.02, 0, 0, 0.35));
  g.add(part(new THREE.SphereGeometry(0.042, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), silver, 0.15, 0.19, 0.02, 0, 0, -0.35));

  return { group: g, dialMat, glowHexA: 0x2563eb, glowHexB: 0xbfdbfe, spinParts };
}

/** 14. Diorama Rádio-Vaso Botânico Barroco (Still Life) */
function buildRadioStillLife(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const plum = getCachedPS1Lambert(0x3b264e);
  const goldFrame = getCachedPS1Lambert(0xcab068);
  const vasePurple = getCachedPS1Lambert(0x6d28d9);
  const stemGreen = getCachedPS1Lambert(0x4d7c0f);
  const petalPink = getCachedPS1Lambert(0xf0abfc);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xc4b5fd });

  // Gabinete emoldurado como quadro barroco
  g.add(part(new THREE.BoxGeometry(0.38, 0.22, 0.22), plum, 0, 0.11, 0));
  g.add(part(new THREE.BoxGeometry(0.32, 0.15, 0.016), goldFrame, 0, 0.115, 0.11));
  g.add(part(new THREE.BoxGeometry(0.26, 0.1, 0.02), dialMat, 0, 0.115, 0.114));
  // Vaso de cerâmica no topo + buquê de 3 flores imóveis girando lentamente
  g.add(part(new THREE.CylinderGeometry(0.048, 0.068, 0.15, 9), vasePurple, 0, 0.295, 0));
  g.add(part(new THREE.TorusGeometry(0.048, 0.01, 5, 10), goldFrame, 0, 0.37, 0, Math.PI / 2));
  const bouquet = new THREE.Group();
  bouquet.position.set(0, 0.37, 0);
  for (const [fx, fy, fz, rz] of [[0, 0.13, 0, 0], [-0.07, 0.1, 0.04, 0.32], [0.075, 0.105, -0.03, -0.28]] as const) {
    bouquet.add(part(new THREE.CylinderGeometry(0.006, 0.006, fy, 5), stemGreen, fx * 0.5, fy * 0.5, fz * 0.5, 0, 0, rz));
    bouquet.add(part(new THREE.DodecahedronGeometry(0.042, 0), petalPink, fx, fy + 0.025, fz));
    bouquet.add(part(new THREE.SphereGeometry(0.018, 6, 5), dialMat, fx, fy + 0.025, fz + 0.022));
  }
  g.add(bouquet);
  spinParts.push({ obj: bouquet, axis: 'y', speed: 0.35 });

  return { group: g, dialMat, glowHexA: 0x9333ea, glowHexB: 0xf3e8ff, spinParts };
}

/** 15. NOVO — Abajur Celestial de Cabeceira com 13 Auréolas Orbitais (13 Angels Standing Guard) */
function buildRadio13Angels(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const bobParts: RadioBobPart[] = [];
  const darkWalnut = getCachedPS1Lambert(0x2d1e17);
  const brass = getCachedPS1Lambert(0xcfa349);
  const wingIvory = getCachedPS1Lambert(0xf1ece1);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

  // Base de rádio-despertador de cabeceira em nogueira escura
  g.add(part(new THREE.BoxGeometry(0.38, 0.14, 0.24), darkWalnut, 0, 0.07, 0));
  g.add(part(new THREE.BoxGeometry(0.24, 0.06, 0.016), dialMat, 0, 0.075, 0.122));
  // Haste de latão + cúpula luminosa de abajur noturno
  g.add(part(new THREE.CylinderGeometry(0.022, 0.036, 0.22, 8), brass, 0, 0.24, 0));
  g.add(part(new THREE.CylinderGeometry(0.11, 0.175, 0.18, 12), dialMat, 0, 0.38, 0));
  g.add(part(new THREE.TorusGeometry(0.11, 0.01, 5, 12), brass, 0, 0.47, 0, Math.PI / 2));
  g.add(part(new THREE.TorusGeometry(0.175, 0.01, 5, 12), brass, 0, 0.29, 0, Math.PI / 2));
  // Pequenas asas de anjo esculpidas nos lados da haste
  g.add(part(new THREE.BoxGeometry(0.12, 0.04, 0.014), wingIvory, -0.1, 0.22, -0.02, 0, 0.25, 0.35));
  g.add(part(new THREE.BoxGeometry(0.12, 0.04, 0.014), wingIvory, 0.1, 0.22, -0.02, 0, -0.25, -0.35));

  // Anel orbital com exatamente 13 pequenas auréolas/estrelas guardando a cúpula!
  const angelRing = new THREE.Group();
  angelRing.position.set(0, 0.44, 0);
  for (let i = 0; i < 13; i++) {
    const a = (i / 13) * Math.PI * 2;
    const r = 0.245;
    const halo = part(new THREE.TorusGeometry(0.02, 0.0045, 4, 8), dialMat, Math.cos(a) * r, Math.sin(a * 3) * 0.025, Math.sin(a) * r, Math.PI / 2);
    angelRing.add(halo);
  }
  g.add(angelRing);
  spinParts.push({ obj: angelRing, axis: 'y', speed: 0.65 });
  bobParts.push({ obj: angelRing, baseY: 0.44, amp: 0.028, speed: 1.7, offset: 0 });

  return { group: g, dialMat, glowHexA: 0xd97706, glowHexB: 0xfef3c7, spinParts, bobParts };
}

/** 16. NOVO — Fonógrafo Sépia dos Anos 30 com Memórias Flutuantes (It's Just a Burning Memory) */
function buildRadioBurningMemory(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const bobParts: RadioBobPart[] = [];
  const sepiaWood = getCachedPS1Lambert(0x6e5237);
  const oldBrass = getCachedPS1Lambert(0xb88b4a);
  const crackedDisc = getCachedPS1Lambert(0x1f1914);
  const memoryCard = getCachedPS1Lambert(0xe8dcc2);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });

  // Gabinete art-déco sépia em dois níveis
  g.add(part(new THREE.BoxGeometry(0.42, 0.16, 0.36), sepiaWood, 0, 0.08, 0));
  g.add(part(new THREE.BoxGeometry(0.32, 0.07, 0.016), dialMat, 0, 0.08, 0.182));
  for (const sx of [-0.08, 0, 0.08]) {
    g.add(part(new THREE.BoxGeometry(0.012, 0.075, 0.02), sepiaWood, sx, 0.08, 0.185));
  }
  // Disco de goma-laca rachado girando devagar em espiral hipnótica
  const disc = new THREE.Group();
  disc.position.set(-0.02, 0.174, 0.02);
  disc.add(part(new THREE.CylinderGeometry(0.145, 0.145, 0.014, 16), crackedDisc));
  disc.add(part(new THREE.CylinderGeometry(0.048, 0.048, 0.018, 12), dialMat));
  // Rachadura clara atravessando o disco
  disc.add(part(new THREE.BoxGeometry(0.14, 0.008, 0.008), memoryCard, 0.06, 0.01, 0.02, 0, 0.35));
  g.add(disc);
  spinParts.push({ obj: disc, axis: 'y', speed: 0.95 });

  // Grande corneta cor-de-sépia inclinada
  g.add(part(new THREE.CylinderGeometry(0.024, 0.032, 0.24, 8), oldBrass, 0.11, 0.28, -0.11, 0.45, 0, 0.15));
  g.add(part(new THREE.ConeGeometry(0.185, 0.3, 12, 1, true), oldBrass, -0.01, 0.44, -0.02, -1.08, 0.1, 0.12));

  // 3 fotos/páginas sépia flutuando devagar ao redor como memórias se desfazendo
  const cards: Array<[number, number, number, number]> = [
    [-0.22, 0.32, 0.1, 0],
    [0.23, 0.36, 0.08, 2.0],
    [-0.14, 0.48, -0.14, 4.1],
  ];
  for (const [cx, cy, cz, off] of cards) {
    const card = part(new THREE.BoxGeometry(0.075, 0.095, 0.006), memoryCard, cx, cy, cz, 0.2, off, 0.18);
    g.add(card);
    bobParts.push({ obj: card, baseY: cy, amp: 0.035, speed: 1.5, offset: off });
  }

  return { group: g, dialMat, glowHexA: 0xb45309, glowHexB: 0xfde68a, spinParts, bobParts };
}

/** 17. NOVO — Rádio-Sol de Jardim & Ukulele (Tiny Tim — Living in the Sunlight) */
function buildRadioLivingInSunlight(): RadioVisual {
  const g = new THREE.Group();
  const spinParts: RadioSpinPart[] = [];
  const ivory = getCachedPS1Lambert(0xfbf5dc);
  const sunGold = getCachedPS1Lambert(0xeab308);
  const warmWood = getCachedPS1Lambert(0xa16207);
  const leafGreen = getCachedPS1Lambert(0x4d7c0f);
  const dialMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

  // Pedestal de jardim marfim + corpo circular de sol sorridente
  g.add(part(new THREE.CylinderGeometry(0.18, 0.22, 0.07, 12), ivory, 0, 0.035, 0));
  g.add(part(new THREE.CylinderGeometry(0.15, 0.15, 0.14, 14), sunGold, 0, 0.24, 0, Math.PI / 2));
  g.add(part(new THREE.CylinderGeometry(0.115, 0.115, 0.018, 14), dialMat, 0, 0.24, 0.072, Math.PI / 2));
  // Rosto solar sorridente vintage na frente do alto-falante
  g.add(part(new THREE.SphereGeometry(0.014, 6, 5), warmWood, -0.04, 0.265, 0.084));
  g.add(part(new THREE.SphereGeometry(0.014, 6, 5), warmWood, 0.04, 0.265, 0.084));
  g.add(part(new THREE.TorusGeometry(0.048, 0.008, 4, 10, Math.PI), warmWood, 0, 0.225, 0.084, 0, 0, Math.PI));

  // Coroa de 12 raios dourados girando continuamente ao redor do sol!
  const sunRays = new THREE.Group();
  sunRays.position.set(0, 0.24, -0.01);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const ray = part(
      new THREE.ConeGeometry(0.028, 0.095, 5),
      i % 2 === 0 ? dialMat : sunGold,
      Math.cos(a) * 0.195,
      Math.sin(a) * 0.195,
      0,
      0,
      0,
      a - Math.PI / 2,
    );
    sunRays.add(ray);
  }
  g.add(sunRays);
  spinParts.push({ obj: sunRays, axis: 'z', speed: 0.75 });

  // Mini ukulele vintage encostado na lateral direita + folhas na base
  const uke = new THREE.Group();
  uke.position.set(0.21, 0.17, 0.04);
  uke.rotation.set(-0.18, -0.25, -0.22);
  uke.add(part(new THREE.CylinderGeometry(0.055, 0.062, 0.032, 10), warmWood, 0, -0.06, 0, Math.PI / 2));
  uke.add(part(new THREE.CylinderGeometry(0.042, 0.042, 0.032, 10), warmWood, 0, 0.01, 0, Math.PI / 2));
  uke.add(part(new THREE.CylinderGeometry(0.018, 0.018, 0.036, 8), getCachedPS1Lambert(0x1c140e), 0, -0.02, 0.002, Math.PI / 2));
  uke.add(part(new THREE.BoxGeometry(0.022, 0.18, 0.016), ivory, 0, 0.12, 0));
  uke.add(part(new THREE.BoxGeometry(0.038, 0.045, 0.018), warmWood, 0, 0.22, 0));
  g.add(uke);
  g.add(part(new THREE.BoxGeometry(0.09, 0.015, 0.045), leafGreen, -0.17, 0.05, 0.09, 0, 0.4, 0.18));
  g.add(part(new THREE.BoxGeometry(0.08, 0.015, 0.04), leafGreen, 0.15, 0.05, -0.1, 0, -0.5, -0.15));

  return { group: g, dialMat, glowHexA: 0xeab308, glowHexB: 0xfef9c3, spinParts };
}

const RADIO_FACTORIES: Record<string, RadioFactory> = {
  radio_daisy: buildRadioDaisy,
  radio_numbers: buildRadioNumbers,
  radio_amazing_grace: buildRadioAmazingGrace,
  radio_lobotomy: buildRadioLobotomy,
  radio_sayonara: buildRadioSayonara,
  radio_world_on_fire: buildRadioWorldOnFire,
  radio_heretic: buildRadioHeretic,
  radio_silhouette: buildRadioSilhouette,
  radio_forgotten: buildRadioForgotten,
  radio_distorted_trumpets: buildRadioDistortedTrumpets,
  radio_shattered_dream: buildRadioShatteredDream,
  radio_new_normal: buildRadioNewNormal,
  radio_night_theme: buildRadioNightTheme,
  radio_still_life: buildRadioStillLife,
  radio_13_angels: buildRadio13Angels,
  radio_burning_memory: buildRadioBurningMemory,
  radio_living_in_sunlight: buildRadioLivingInSunlight,
};

export function buildRadio3D(catalogId: string): RadioVisual {
  const factory = RADIO_FACTORIES[catalogId];
  if (factory) return factory();
  return buildRadioForgotten();
}
