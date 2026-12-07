import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { RARITY_COLORS, type Rarity, type SpriteType, type WeaponId } from '@spritebreach/shared';
import { applyPS1Material } from '../PS1Renderer.js';
import { TwoBoneArmIK } from './armIk.js';
import {
  gltfCache,
  normalizeModelToHeight,
  normalizeModelToMaxDim,
  stylizePS1Model,
} from './assetCache.js';
import { createSpriteRig, type SpriteRig } from './spriteRig.js';

// ============================================================================
// 1. ARMAS 3D REAIS + ERGONOMIA DE DUAS MÃOS (Cabo, Guarda-mão e Ponta do Cano)
// ============================================================================

interface PoseTuple {
  pos: [number, number, number];
  rot: [number, number, number];
}

interface WeaponErgonomics {
  isTwoHandedLong: boolean;
  rightGrip: [number, number, number];
  leftGrip: [number, number, number];
  leftHandY: [number, number, number];
  leftHandZ: [number, number, number];
  torsoBladeRad: number;
  ready: PoseTuple;
  sprint: PoseTuple;
  aim: PoseTuple;
}

const WEAPON_ERGONOMICS: Record<WeaponId, WeaponErgonomics> = {
  pistol: {
    isTwoHandedLong: false,
    rightGrip: [0, -0.055, 0.088],
    leftGrip: [-0.022, -0.066, 0.064],
    leftHandY: [0.36, -0.1, -0.92],
    leftHandZ: [-0.92, -0.18, -0.34],
    torsoBladeRad: 0.16,
    ready: { pos: [0.055, -0.12, -0.4], rot: [-0.3, 0.14, 0.04] },
    sprint: { pos: [0.03, -0.12, -0.34], rot: [-0.26, 0.42, 0.14] },
    aim: { pos: [0.055, 0.015, -0.46], rot: [0, 0, 0] },
  },
  smg: {
    isTwoHandedLong: true,
    rightGrip: [0, -0.048, 0.068],
    leftGrip: [-0.014, -0.036, -0.11],
    leftHandY: [0.56, 0.14, -0.81],
    leftHandZ: [-0.52, -0.78, -0.34],
    torsoBladeRad: 0.34,
    ready: { pos: [0.075, -0.12, -0.33], rot: [-0.24, 0.28, 0.06] },
    sprint: { pos: [0.02, -0.11, -0.3], rot: [-0.18, 0.66, 0.2] },
    aim: { pos: [0.08, -0.01, -0.36], rot: [0, 0, 0] },
  },
  shotgun: {
    isTwoHandedLong: true,
    rightGrip: [0, -0.026, 0.15],
    leftGrip: [-0.012, -0.028, -0.065],
    leftHandY: [0.58, 0.14, -0.8],
    leftHandZ: [-0.5, -0.8, -0.32],
    torsoBladeRad: 0.36,
    ready: { pos: [0.08, -0.12, -0.39], rot: [-0.24, 0.3, 0.06] },
    sprint: { pos: [0.025, -0.11, -0.35], rot: [-0.16, 0.7, 0.22] },
    aim: { pos: [0.085, -0.01, -0.42], rot: [0, 0, 0] },
  },
  rifle: {
    isTwoHandedLong: true,
    rightGrip: [0, -0.04, 0.102],
    leftGrip: [-0.014, -0.026, -0.115],
    leftHandY: [0.58, 0.15, -0.8],
    leftHandZ: [-0.5, -0.79, -0.34],
    torsoBladeRad: 0.36,
    ready: { pos: [0.08, -0.12, -0.35], rot: [-0.24, 0.3, 0.06] },
    sprint: { pos: [0.02, -0.11, -0.32], rot: [-0.16, 0.7, 0.22] },
    aim: { pos: [0.085, -0.01, -0.38], rot: [0, 0, 0] },
  },
};

export function buildWeapon3D(weaponId: WeaponId, rarity: Rarity): THREE.Group {
  const wrapper = new THREE.Group();
  const rarityHex = new THREE.Color(RARITY_COLORS[rarity] || '#9ca3af').getHex();
  const gltf = gltfCache.get(`weapon_${weaponId}`);

  if (gltf) {
    const model = gltf.scene.clone(true);
    const targetLen =
      weaponId === 'rifle' ? 0.74 : weaponId === 'shotgun' ? 0.74 : weaponId === 'smg' ? 0.52 : 0.34;

    model.updateMatrixWorld(true);
    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSz = new THREE.Vector3();
    rawBox.getSize(rawSz);
    if (rawSz.x > rawSz.z) {
      model.rotation.y = Math.PI / 2;
    }

    normalizeModelToMaxDim(model, targetLen);
    stylizePS1Model(model, {
      tintColor: rarityHex,
      tintStrength: 0.18,
      emissiveColor: rarityHex,
      emissiveIntensity: 0.14,
    });

    // Mede automaticamente a ponta EXATA do cano (vértices mais à frente em -Z)
    model.updateMatrixWorld(true);
    const normBox = new THREE.Box3().setFromObject(model);
    const minZ = normBox.min.z;
    const vTmp = new THREE.Vector3();
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    model.traverse((obj) => {
      if (!(obj as THREE.Mesh).isMesh) return;
      const posAttr = (obj as THREE.Mesh).geometry.attributes.position;
      if (!posAttr) return;
      for (let i = 0; i < posAttr.count; i++) {
        vTmp.fromBufferAttribute(posAttr, i).applyMatrix4(obj.matrixWorld);
        if (vTmp.z <= minZ + 0.022) {
          sumX += vTmp.x;
          sumY += vTmp.y;
          count++;
        }
      }
    });
    const tipX = count > 0 ? sumX / count : 0;
    const tipY = count > 0 ? sumY / count : (normBox.min.y + normBox.max.y) * 0.65;
    wrapper.userData.muzzleLocal = new THREE.Vector3(tipX, tipY, minZ - 0.015);

    // Acessórios táticos 3D exclusivos de cada arma (miras luminosas, holo, cartuchos, laser!)
    const railMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x161922 }));
    const accentGlow = new THREE.MeshBasicMaterial({ color: rarityHex });
    if (weaponId === 'pistol') {
      // Mira de trítio verde-limão brilhante
      const dotMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
      const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.014, 0.014), dotMat);
      frontDot.position.set(0, normBox.max.y + 0.004, minZ + 0.025);
      const rearL = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.012, 0.01), dotMat);
      rearL.position.set(-0.014, normBox.max.y + 0.003, normBox.max.z - 0.03);
      const rearR = rearL.clone();
      rearR.position.x = 0.014;
      wrapper.add(frontDot, rearL, rearR);
    } else if (weaponId === 'smg') {
      // Mira holográfica compacta com ponto ciano brilhante
      const holoBox = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.044, 0.085), railMat);
      holoBox.position.set(0, normBox.max.y + 0.012, -0.02);
      const dot = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));
      dot.position.set(0, normBox.max.y + 0.016, -0.02);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.008, 0.09), accentGlow);
      trim.position.set(0, normBox.max.y - 0.006, -0.02);
      wrapper.add(holoBox, dot, trim);
    } else if (weaponId === 'shotgun') {
      // Cartuchos 12G vermelhos presos na lateral + massa de mira âmbar brilhante
      const shellMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.3 }));
      const shellGeo = new THREE.CylinderGeometry(0.01, 0.01, 0.045, 5);
      for (let i = 0; i < 4; i++) {
        const s = new THREE.Mesh(shellGeo, shellMat);
        s.position.set(normBox.max.x + 0.008, tipY - 0.01, 0.04 - i * 0.026);
        wrapper.add(s);
      }
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.01, 5, 4), new THREE.MeshBasicMaterial({ color: 0xfb923c }));
      bead.position.set(0, normBox.max.y + 0.005, minZ + 0.03);
      wrapper.add(bead);
    } else {
      // Rifle Tático: óptica reflex + módulo laser lateral + filete de raridade
      const optic = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.052, 0.12), railMat);
      optic.position.set(0, normBox.max.y + 0.016, 0.02);
      const reticle = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.014, 0.014), new THREE.MeshBasicMaterial({ color: 0xfde047 }));
      reticle.position.set(0, normBox.max.y + 0.02, 0.02);
      const laserBox = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.085), railMat);
      laserBox.position.set(normBox.max.x + 0.012, tipY, -0.18);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.008, 0.18), accentGlow);
      trim.position.set(0, normBox.max.y - 0.008, -0.05);
      wrapper.add(optic, reticle, laserBox, trim);
    }

    wrapper.add(model);
    return wrapper;
  }

  const fallback = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.1, 0.55),
    applyPS1Material(new THREE.MeshLambertMaterial({ color: rarityHex })),
  );
  wrapper.userData.muzzleLocal = new THREE.Vector3(0, 0.02, -0.29);
  wrapper.add(fallback);
  return wrapper;
}

// ============================================================================
// 2. PROTAGONISTA SWAT — PERNAS QUATERNIUS + POSTURA TÁTICA 2 MÃOS COM IK REAL
// ============================================================================

export interface PlayerRig {
  root: THREE.Group;
  setWeapon: (weaponId: WeaponId, rarity: Rarity) => void;
  setCarriedSprite: (spriteType: string, isSleeping?: boolean) => void;
  setSuitColor: (hexColor: string) => void;
  triggerRecoil: (weaponId?: WeaponId) => void;
  triggerReload: (durationMs: number) => void;
  syncAimForShot: (aimPitch: number) => void;
  getMuzzleWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  getEjectionWorldPosition: (out: THREE.Vector3) => THREE.Vector3;
  updateAnimation: (
    dtSec: number,
    timeSec: number,
    moveSpeed: number,
    shieldRatio: number,
    isGrounded: boolean,
    isSliding: boolean,
    moveX?: number,
    moveZ?: number,
    aimPitch?: number,
    isAiming?: boolean,
  ) => void;
}

let cachedLocomotionClips: THREE.AnimationClip[] | null = null;

/**
 * Ossos dos braços removidos dos clipes de locomoção: o IK 2-ossos assume
 * integralmente ambos os braços para manter empunhadura real de 2 mãos sem rigidez.
 */
const ARM_BONES = new Set([
  'ShoulderL',
  'UpperArmL',
  'LowerArmL',
  'HandL',
  'ShoulderR',
  'UpperArmR',
  'LowerArmR',
  'HandR',
]);

function trackBoneName(trackName: string): string {
  const dot = trackName.indexOf('.');
  return dot === -1 ? trackName : trackName.slice(0, dot);
}

/**
 * Extrai apenas pernas, quadris e balanço natural de tronco dos clipes hand-crafted
 * do player.glb (sem ossos IK de pé e sem balanço solto de braços desarmados).
 */
function getCleanLocomotionClips(): THREE.AnimationClip[] {
  if (cachedLocomotionClips) return cachedLocomotionClips;
  const animGltf = gltfCache.get('player');
  if (!animGltf) return [];

  const filterTracks = (clip: THREE.AnimationClip): THREE.KeyframeTrack[] => {
    const out: THREE.KeyframeTrack[] = [];
    for (const tr of clip.tracks) {
      if (!tr.name.endsWith('.quaternion')) continue;
      if (/^(PTL|PTR|PT\.|FootL|FootR)\./.test(tr.name)) continue;
      if (ARM_BONES.has(trackBoneName(tr.name))) continue;
      const cl = tr.clone();
      if (cl.name.startsWith('Body.')) {
        cl.name = cl.name.replace(/^Body\./, 'Hips.');
      }
      out.push(cl);
    }
    return out;
  };

  const pairs: Array<[string, string]> = [
    ['Loco_Idle', 'CharacterArmature|Idle_Neutral'],
    ['Loco_Walk', 'CharacterArmature|Walk'],
    ['Loco_Run', 'CharacterArmature|Run'],
    ['Loco_Back', 'CharacterArmature|Run_Back'],
  ];

  const out: THREE.AnimationClip[] = [];
  for (const [alias, srcName] of pairs) {
    const src = animGltf.animations.find((c) => c.name === srcName);
    if (src) {
      out.push(new THREE.AnimationClip(alias, src.duration, filterTracks(src)));
    }
  }

  cachedLocomotionClips = out;
  return cachedLocomotionClips;
}

function applySwatSuitColor(model: THREE.Object3D, hexColor: string): void {
  const mainColor = new THREE.Color(hexColor || '#eab308');
  const darkGear = mainColor.clone().lerp(new THREE.Color(0x14171d), 0.78);

  model.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const m of mats) {
      const mat = m as THREE.MeshStandardMaterial;
      if (mat.name === 'Swat') {
        mat.color.copy(mainColor);
        mat.emissive.copy(mainColor);
        mat.emissiveIntensity = 0.08;
      } else if (mat.name === 'Swat_Black') {
        mat.color.copy(darkGear);
        mat.emissive.setHex(0x000000);
        mat.emissiveIntensity = 0;
      } else if (mat.name === 'Visor') {
        mat.color.setHex(0x06090e);
        mat.roughness = 0.28;
        mat.metalness = 0.35;
      }
    }
  });
}

function curlHandFingers(model: THREE.Object3D, side: 'R' | 'L', triggerFingerRelaxed: boolean): void {
  const indexCurl = triggerFingerRelaxed ? 0.22 : 0.72;
  const curls: Array<[string, number]> = [
    [`Index2${side}`, indexCurl],
    [`Index3${side}`, triggerFingerRelaxed ? 0.32 : 0.82],
    [`Index4${side}`, triggerFingerRelaxed ? 0.18 : 0.62],
    [`Middle2${side}`, 0.78],
    [`Middle3${side}`, 0.92],
    [`Middle4${side}`, 0.68],
    [`Ring2${side}`, 0.82],
    [`Ring3${side}`, 0.94],
    [`Ring4${side}`, 0.68],
    [`Pinky2${side}`, 0.78],
    [`Pinky3${side}`, 0.88],
    [`Pinky4${side}`, 0.62],
    [`Thumb2${side}`, 0.36],
    [`Thumb3${side}`, 0.44],
  ];
  for (const [bName, curl] of curls) {
    const fb = model.getObjectByName(bName);
    // Sinal negativo fecha os dedos para DENTRO da palma (-Z local)!
    if (fb) fb.rotation.x -= curl;
  }
}

export function createPlayerRig(_isLocal: boolean, initialSuitColor = '#eab308'): PlayerRig {
  const root = new THREE.Group();
  const modelContainer = new THREE.Group();
  root.add(modelContainer);

  const swatGltf = gltfCache.get('player_swat');
  const fallbackGltf = gltfCache.get('player');
  const useSwat = Boolean(swatGltf);
  const gltf = swatGltf || fallbackGltf;

  let loadedModel: THREE.Object3D | null = null;
  let mixer: THREE.AnimationMixer | null = null;
  const actions: Record<string, THREE.AnimationAction> = {};
  let idleAct: THREE.AnimationAction | null = null;
  let walkAct: THREE.AnimationAction | null = null;
  let runAct: THREE.AnimationAction | null = null;
  let backAct: THREE.AnimationAction | null = null;
  let idleDur = 1.667;
  let walkDur = 1.333;
  let runDur = 0.792;
  let backDur = 0.833;
  // Pesos contínuos normalizados (sem reset() nem crossFadeTo() -> ZERO pulo de loop ou travamento!)
  let wIdle = 1;
  let wWalk = 0;
  let wRun = 0;
  let wBack = 0;
  let locoPhase = 0;
  let idleTime = 0;

  // Ossos do tronco, quadris e braços para postura tática + IK 2-ossos
  let hipsBone: THREE.Object3D | null = null;
  let torsoBone: THREE.Object3D | null = null;
  let chestBone: THREE.Object3D | null = null;
  let neckBone: THREE.Object3D | null = null;
  let headBone: THREE.Object3D | null = null;
  let upperArmR: THREE.Object3D | null = null;
  let lowerArmR: THREE.Object3D | null = null;
  let handR: THREE.Object3D | null = null;
  let upperArmL: THREE.Object3D | null = null;
  let lowerArmL: THREE.Object3D | null = null;
  let handL: THREE.Object3D | null = null;
  let hasFullArmIK = false;
  // Rest quaternions dos ossos modificados por overlay (restaurados ANTES de mixer.update
  // para impedir acumulação de rotação em ossos sem track em algum clipe, ex: Neck no Idle!)
  const restResetBones: Array<{ bone: THREE.Object3D; restQuat: THREE.Quaternion }> = [];

  // Montagem tática da arma (filha do modelContainer para acompanhar slide/pulo sem jitter)
  const weaponMount = new THREE.Group();
  modelContainer.add(weaponMount);

  // Clarão estrelado cruzado PS1 na ponta do cano (muito mais nítido que um único poliedro!)
  const muzzleFlash = new THREE.Group();
  const flashMatOuter = new THREE.MeshBasicMaterial({
    color: 0xfb923c,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const flashMatCore = new THREE.MeshBasicMaterial({
    color: 0xfef9c3,
    transparent: true,
    opacity: 0.96,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const finGeo = new THREE.PlaneGeometry(0.24, 0.08);
  for (let i = 0; i < 3; i++) {
    const fin = new THREE.Mesh(finGeo, flashMatOuter);
    fin.rotation.z = (i * Math.PI) / 3;
    muzzleFlash.add(fin);
  }
  const coreSpike = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 5), flashMatCore);
  coreSpike.rotation.x = -Math.PI / 2;
  coreSpike.position.z = -0.1;
  muzzleFlash.add(coreSpike);
  muzzleFlash.position.set(0, 0.04, -0.35);
  muzzleFlash.visible = false;
  weaponMount.add(muzzleFlash);

  // Feixe laser tático sutil visível ao mirar (ADS) com Rifle ou SMG!
  const adsLaserGeo = new THREE.CylinderGeometry(0.004, 0.004, 9.5, 4);
  adsLaserGeo.rotateX(Math.PI / 2);
  adsLaserGeo.translate(0, 0, -4.75);
  const adsLaser = new THREE.Mesh(
    adsLaserGeo,
    new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  adsLaser.visible = false;
  weaponMount.add(adsLaser);

  const ejectionMarker = new THREE.Object3D();
  ejectionMarker.position.set(0.04, 0.04, 0.02);
  weaponMount.add(ejectionMarker);

  const spriteBackSlot = new THREE.Group();

  if (gltf) {
    const model = SkeletonUtils.clone(gltf.scene);
    loadedModel = model;

    stylizePS1Model(model, { hideSword: true });
    if (useSwat) {
      applySwatSuitColor(model, initialSuitColor);
    }

    normalizeModelToHeight(model, 1.78);
    model.rotation.y = Math.PI;
    modelContainer.add(model);

    // Salva pose de repouso ANTES de tocar qualquer clipe (garante reset limpo a cada frame!)
    for (const bName of ['Hips', 'Abdomen', 'Torso', 'Chest', 'Neck', 'Head', 'ShoulderL', 'ShoulderR']) {
      const b = model.getObjectByName(bName);
      if (b) restResetBones.push({ bone: b, restQuat: b.quaternion.clone() });
    }

    mixer = new THREE.AnimationMixer(model);
    const clips = useSwat ? getCleanLocomotionClips() : gltf.animations;
    for (const clip of clips) {
      const act = mixer.clipAction(clip);
      act.setLoop(THREE.LoopRepeat, Infinity);
      act.enabled = true;
      act.paused = true;
      act.setEffectiveWeight(0);
      act.play();
      actions[clip.name] = act;
    }

    idleAct = actions['Loco_Idle'] || Object.values(actions)[0] || null;
    walkAct = actions['Loco_Walk'] || idleAct;
    runAct = actions['Loco_Run'] || walkAct;
    backAct = actions['Loco_Back'] || walkAct;
    if (idleAct) {
      idleDur = Math.max(0.1, idleAct.getClip().duration);
      idleAct.setEffectiveWeight(1);
    }
    if (walkAct) walkDur = Math.max(0.1, walkAct.getClip().duration);
    if (runAct) runDur = Math.max(0.1, runAct.getClip().duration);
    if (backAct) backDur = Math.max(0.1, backAct.getClip().duration);
    mixer.update(0);

    // Fecha os dedos de AMBAS as mãos para dentro da palma
    curlHandFingers(model, 'R', true);
    curlHandFingers(model, 'L', false);

    hipsBone = model.getObjectByName('Hips') || null;
    torsoBone = model.getObjectByName('Torso') || null;
    chestBone = model.getObjectByName('Chest') || null;
    neckBone = model.getObjectByName('Neck') || null;
    headBone = model.getObjectByName('Head') || null;
    upperArmR = model.getObjectByName('UpperArmR') || null;
    lowerArmR = model.getObjectByName('LowerArmR') || null;
    handR = model.getObjectByName('HandR') || null;
    upperArmL = model.getObjectByName('UpperArmL') || null;
    lowerArmL = model.getObjectByName('LowerArmL') || null;
    handL = model.getObjectByName('HandL') || null;
    hasFullArmIK = Boolean(upperArmR && lowerArmR && handR && upperArmL && lowerArmL && handL);

    // Sprite equipado diretamente nas costas (sem mochila e sem círculo no chão!)
    const backAnchorBone = torsoBone || chestBone;
    if (backAnchorBone) {
      root.updateMatrixWorld(true);
      const ws = new THREE.Vector3();
      backAnchorBone.getWorldScale(ws);
      const inv = 1 / Math.max(0.001, ws.x);

      const backAttach = new THREE.Group();
      backAttach.scale.setScalar(inv);
      backAttach.position.set(0, -0.06 * inv, -0.225 * inv);
      backAnchorBone.add(backAttach);

      // Gira 180° para o rosto fofo e emblema do Sprite ficarem voltados para a câmera (Back Bling Fortnite!)
      spriteBackSlot.position.set(0, -0.18, 0);
      spriteBackSlot.rotation.y = Math.PI;
      spriteBackSlot.scale.setScalar(0.76);
      backAttach.add(spriteBackSlot);
    } else {
      spriteBackSlot.position.set(0, 0.92, 0.235);
      spriteBackSlot.rotation.y = Math.PI;
      spriteBackSlot.scale.setScalar(0.76);
      modelContainer.add(spriteBackSlot);
    }
  }

  let currentWeaponId: WeaponId = 'pistol';
  let currentWeaponKey = '';
  let currentWeaponMesh: THREE.Group | null = null;
  const cachedWeapons = new Map<string, THREE.Group>();
  let currentSpriteType = '';
  let carriedSpriteSleeping = false;
  let currentSuitColor = initialSuitColor;
  let carriedSpriteRig: SpriteRig | null = null;
  const cachedSprites = new Map<string, SpriteRig>();

  // Estado suave de postura, direção das pernas e recuo
  let aimBlend = 0;
  let sprintBlend = 0;
  let smoothMoveX = 0;
  let smoothMoveZ = 0;
  let smoothLegYaw = 0;
  let recoilPos = 0;
  let recoilVel = 0;
  let shootAnimTimer = 0;
  let muzzleTimer = 0;
  let reloadTimer = 0;
  let reloadDuration = 1.2;
  let stridePhase = 0;

  // Scratch objects zero-GC para o loop de 60 FPS
  const armIK = new TwoBoneArmIK();
  const tmpChestWorld = new THREE.Vector3();
  const tmpChestLocal = new THREE.Vector3();
  const tmpRightGripWorld = new THREE.Vector3();
  const tmpLeftGripWorld = new THREE.Vector3();
  const tmpPoleR = new THREE.Vector3();
  const tmpPoleL = new THREE.Vector3();
  const tmpHandRY = new THREE.Vector3();
  const tmpHandRZ = new THREE.Vector3();
  const tmpHandLY = new THREE.Vector3();
  const tmpHandLZ = new THREE.Vector3();
  const tmpWeapWorldQuat = new THREE.Quaternion();
  const tmpCharWorldQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  const tmpDeltaQuat = new THREE.Quaternion();
  const tmpAxisY = new THREE.Vector3(0, 1, 0);
  const tmpAxisX = new THREE.Vector3(1, 0, 0);
  const tmpQuatA = new THREE.Quaternion();
  const tmpQuatB = new THREE.Quaternion();

  // Offsets de fase medidos no player.glb para sincronizar Pé Esquerdo à Frente em Walk/Run/Back!
  const PHASE_WALK = 0.063;
  const PHASE_RUN = 0.313;
  const PHASE_BACK = 0.75;

  let lastTimeSec = 0;
  let lastMoveSpeed = 0;

  /** Aplica rotação relativa no espaço do personagem sobre um osso já animado pelo mixer. */
  const applyCharSpaceOverlay = (bone: THREE.Object3D | null, yawRad: number, pitchRad: number) => {
    if (!bone) return;
    if (Math.abs(yawRad) < 1e-4 && Math.abs(pitchRad) < 1e-4) return;
    tmpQuatA.setFromAxisAngle(tmpAxisY, yawRad);
    tmpQuatB.setFromAxisAngle(tmpAxisX, -pitchRad);
    tmpDeltaQuat.copy(tmpQuatA).multiply(tmpQuatB);
    bone.quaternion.multiply(tmpDeltaQuat);
  };

  /** Avalia tronco + posição da arma + IK de 2 braços para o frame atual (reutilizado em syncAimForShot). */
  const applyUpperBodyAndIK = (timeSec: number, moveSpeed: number, aimPitch: number) => {
    // 1) Restaura ossos de tronco/pescoço e avalia o mixer no tempo sincronizado atual
    for (let i = 0; i < restResetBones.length; i++) {
      const entry = restResetBones[i];
      entry.bone.quaternion.copy(entry.restQuat);
    }
    if (mixer) {
      mixer.update(0);
    }

    // 2) Pivô direcional nos quadris
    if (hipsBone && Math.abs(smoothLegYaw) > 1e-4) {
      tmpQuatA.setFromAxisAngle(tmpAxisY, smoothLegYaw);
      hipsBone.quaternion.premultiply(tmpQuatA);
    }

    // 3) Postura tática viva no tronco (contra-rotaciona pivô das pernas + perfil de atirador + mira vertical)
    const ergo = WEAPON_ERGONOMICS[currentWeaponId] ?? WEAPON_ERGONOMICS.pistol;
    const clampedPitch = THREE.MathUtils.clamp(aimPitch, -0.68, 0.68);
    const bladeFactor = THREE.MathUtils.lerp(0.68, 1.0, aimBlend) * (1 - sprintBlend * 0.45);
    const bladeYaw = -ergo.torsoBladeRad * bladeFactor;
    const counterLegYaw = -smoothLegYaw;
    const breathPitch = Math.sin(timeSec * 2.0) * 0.014 * (1 - aimBlend * 0.55);
    const torsoPitch = clampedPitch * (0.28 + aimBlend * 0.22) + breathPitch + aimBlend * 0.06;

    applyCharSpaceOverlay(torsoBone, (counterLegYaw + bladeYaw) * 0.5, torsoPitch * 0.45);
    applyCharSpaceOverlay(chestBone, (counterLegYaw + bladeYaw) * 0.5, torsoPitch * 0.55);
    applyCharSpaceOverlay(neckBone, -bladeYaw * 0.4, clampedPitch * 0.22 + aimBlend * 0.05);
    applyCharSpaceOverlay(headBone, -bladeYaw * 0.6, clampedPitch * 0.26 + aimBlend * 0.08);

    root.updateMatrixWorld(true);

    if (chestBone) {
      chestBone.getWorldPosition(tmpChestWorld);
      tmpChestLocal.copy(tmpChestWorld);
      modelContainer.worldToLocal(tmpChestLocal);
    } else {
      tmpChestLocal.set(0, 1.32, -0.2);
    }

    // 4) Pose interpolada da arma (Ready <-> Sprint Carry <-> ADS Aim <-> Recarga!) + balanço orgânico
    const reloadProgress = reloadTimer > 0 ? 1 - reloadTimer / Math.max(0.1, reloadDuration) : 0;
    const reloadCurve = reloadTimer > 0 ? Math.sin(reloadProgress * Math.PI) : 0;

    const basePosX = THREE.MathUtils.lerp(ergo.ready.pos[0], ergo.sprint.pos[0], sprintBlend);
    const basePosY = THREE.MathUtils.lerp(ergo.ready.pos[1], ergo.sprint.pos[1], sprintBlend);
    const basePosZ = THREE.MathUtils.lerp(ergo.ready.pos[2], ergo.sprint.pos[2], sprintBlend);

    const baseRotX = THREE.MathUtils.lerp(ergo.ready.rot[0], ergo.sprint.rot[0], sprintBlend);
    const baseRotY = THREE.MathUtils.lerp(ergo.ready.rot[1], ergo.sprint.rot[1], sprintBlend);
    const baseRotZ = THREE.MathUtils.lerp(ergo.ready.rot[2], ergo.sprint.rot[2], sprintBlend);

    const moveRatio = THREE.MathUtils.clamp(moveSpeed / 5.5, 0, 1);
    const swayScale = (1 - aimBlend * 0.78) * (0.18 + moveRatio * 0.82);
    const swayX = Math.cos(stridePhase) * (0.012 + sprintBlend * 0.022) * swayScale;
    const swayY =
      Math.sin(stridePhase * 2) * (0.008 + sprintBlend * 0.014) * swayScale +
      Math.sin(timeSec * 2.1) * 0.006 * (1 - moveRatio * 0.6);
    const swayRoll = Math.cos(stridePhase) * (0.025 + sprintBlend * 0.055) * swayScale;

    const weapX = THREE.MathUtils.lerp(basePosX, ergo.aim.pos[0], aimBlend) + swayX - reloadCurve * 0.04;
    const weapY = THREE.MathUtils.lerp(basePosY, ergo.aim.pos[1], aimBlend) + swayY - reloadCurve * 0.05;
    const weapZ = THREE.MathUtils.lerp(basePosZ, ergo.aim.pos[2], aimBlend) + recoilPos * 0.068;

    const pitchFollow = THREE.MathUtils.lerp(0.42, 1.0, aimBlend) * (1 - sprintBlend * 0.65) * (1 - reloadCurve);
    const rotX =
      THREE.MathUtils.lerp(baseRotX, ergo.aim.rot[0], aimBlend) +
      clampedPitch * pitchFollow +
      recoilPos * 0.16 +
      reloadCurve * 0.34;
    const rotY = THREE.MathUtils.lerp(baseRotY, ergo.aim.rot[1], aimBlend) + reloadCurve * 0.38;
    const rotZ = THREE.MathUtils.lerp(baseRotZ, ergo.aim.rot[2], aimBlend) + swayRoll + reloadCurve * 0.45;

    weaponMount.position.set(
      tmpChestLocal.x + weapX,
      tmpChestLocal.y + weapY + Math.sin(clampedPitch * pitchFollow) * 0.08,
      tmpChestLocal.z + weapZ,
    );
    tmpEuler.set(rotX, rotY, rotZ, 'YXZ');
    weaponMount.quaternion.setFromEuler(tmpEuler);
    weaponMount.updateMatrixWorld(true);

    // Laser tático sutil ativo durante ADS em Rifle e SMG (apagado durante recarga!)
    adsLaser.visible =
      reloadTimer <= 0 && aimBlend > 0.72 && (currentWeaponId === 'rifle' || currentWeaponId === 'smg');
    if (adsLaser.visible) {
      adsLaser.position.copy(muzzleFlash.position);
      (adsLaser.material as THREE.MeshBasicMaterial).color.setHex(
        currentWeaponId === 'smg' ? 0x38bdf8 : 0xef4444,
      );
    }

    // 5) IK 2-ossos em AMBOS os braços travando palma direita no cabo e esquerda no guarda-mão!
    if (hasFullArmIK && upperArmR && lowerArmR && handR && upperArmL && lowerArmL && handL) {
      weaponMount.getWorldQuaternion(tmpWeapWorldQuat);
      modelContainer.getWorldQuaternion(tmpCharWorldQuat);

      tmpRightGripWorld.set(ergo.rightGrip[0], ergo.rightGrip[1], ergo.rightGrip[2]);
      weaponMount.localToWorld(tmpRightGripWorld);

      // Durante a recarga, a mão esquerda desce até o carregador e encaixa um novo pente!
      const magDropY = reloadTimer > 0 ? Math.sin(Math.min(1, reloadProgress * 1.35) * Math.PI) * -0.15 : 0;
      const magShiftZ = reloadTimer > 0 ? reloadCurve * 0.08 : 0;
      tmpLeftGripWorld.set(
        ergo.leftGrip[0],
        ergo.leftGrip[1] + magDropY,
        ergo.leftGrip[2] + magShiftZ,
      );
      weaponMount.localToWorld(tmpLeftGripWorld);

      tmpHandRY.set(0.02, -0.16, -0.985).applyQuaternion(tmpWeapWorldQuat).normalize();
      tmpHandRZ.set(0.98, 0.18, 0.02).applyQuaternion(tmpWeapWorldQuat).normalize();

      tmpHandLY
        .set(ergo.leftHandY[0], ergo.leftHandY[1], ergo.leftHandY[2])
        .applyQuaternion(tmpWeapWorldQuat)
        .normalize();
      tmpHandLZ
        .set(ergo.leftHandZ[0], ergo.leftHandZ[1], ergo.leftHandZ[2])
        .applyQuaternion(tmpWeapWorldQuat)
        .normalize();

      tmpPoleR
        .set(0.44 + sprintBlend * 0.08, -0.58, 0.18)
        .applyQuaternion(tmpCharWorldQuat)
        .add(tmpChestWorld);
      tmpPoleL
        .set(-0.42 - (ergo.isTwoHandedLong ? 0.05 : 0.0), -0.62, 0.16)
        .applyQuaternion(tmpCharWorldQuat)
        .add(tmpChestWorld);

      armIK.solve(
        upperArmR,
        lowerArmR,
        handR,
        true,
        tmpRightGripWorld,
        tmpPoleR,
        tmpHandRY,
        tmpHandRZ,
        0.085,
        0.018,
      );
      armIK.solve(
        upperArmL,
        lowerArmL,
        handL,
        false,
        tmpLeftGripWorld,
        tmpPoleL,
        tmpHandLY,
        tmpHandLZ,
        0.085,
        0.018,
      );
    }

    root.updateMatrixWorld(true);
  };

  return {
    root,
    setWeapon(weaponId, rarity) {
      currentWeaponId = weaponId;
      const key = `${weaponId}:${rarity}`;
      if (currentWeaponKey === key) return;
      currentWeaponKey = key;
      if (currentWeaponMesh) {
        currentWeaponMesh.visible = false;
      }
      let mesh = cachedWeapons.get(key);
      if (!mesh) {
        mesh = buildWeapon3D(weaponId, rarity);
        weaponMount.add(mesh);
        cachedWeapons.set(key, mesh);
      }
      mesh.visible = true;
      currentWeaponMesh = mesh;

      const tipLocal = mesh.userData.muzzleLocal as THREE.Vector3 | undefined;
      if (tipLocal) {
        muzzleFlash.position.copy(tipLocal);
      } else {
        muzzleFlash.position.set(0, 0.04, -0.28);
      }
    },
    setCarriedSprite(spriteType, isSleeping = false) {
      carriedSpriteSleeping = isSleeping;
      if (currentSpriteType === spriteType) return;
      currentSpriteType = spriteType;
      if (carriedSpriteRig) {
        carriedSpriteRig.root.visible = false;
      }
      carriedSpriteRig = null;
      if (spriteType) {
        let rig = cachedSprites.get(spriteType);
        if (!rig) {
          rig = createSpriteRig(spriteType as SpriteType);
          spriteBackSlot.add(rig.root);
          cachedSprites.set(spriteType, rig);
        }
        rig.root.visible = true;
        carriedSpriteRig = rig;
      }
    },
    setSuitColor(hexColor) {
      if (!hexColor || currentSuitColor === hexColor || !loadedModel || !useSwat) return;
      currentSuitColor = hexColor;
      applySwatSuitColor(loadedModel, hexColor);
    },
    triggerRecoil(weaponId?: WeaponId) {
      const wId = weaponId ?? currentWeaponId;
      recoilVel = wId === 'shotgun' ? 23.0 : wId === 'rifle' ? 16.5 : wId === 'smg' ? 11.5 : 14.0;
      shootAnimTimer = 0.55;
      aimBlend = Math.max(aimBlend, 0.96);
      muzzleTimer = wId === 'shotgun' ? 0.075 : 0.05;
      muzzleFlash.visible = true;
      muzzleFlash.rotation.z = Math.random() * Math.PI;
      const flashScale = wId === 'shotgun' ? 1.85 : wId === 'rifle' ? 1.25 : wId === 'smg' ? 0.92 : 0.85;
      muzzleFlash.scale.setScalar(flashScale);
    },
    triggerReload(durationMs: number) {
      reloadDuration = Math.max(0.4, durationMs / 1000);
      reloadTimer = reloadDuration;
    },
    syncAimForShot(aimPitch: number) {
      aimBlend = Math.max(aimBlend, 0.96);
      applyUpperBodyAndIK(lastTimeSec, lastMoveSpeed, aimPitch);
    },
    getMuzzleWorldPosition(out: THREE.Vector3) {
      root.updateMatrixWorld(true);
      return muzzleFlash.getWorldPosition(out);
    },
    getEjectionWorldPosition(out: THREE.Vector3) {
      root.updateMatrixWorld(true);
      return ejectionMarker.getWorldPosition(out);
    },
    updateAnimation(
      dtSec,
      timeSec,
      moveSpeed,
      _shieldRatio,
      isGrounded,
      isSliding,
      moveX = 0,
      moveZ = 0,
      aimPitch = 0,
      isAiming = false,
    ) {
      const clampedDt = Math.min(dtSec, 0.05);
      lastTimeSec = timeSec;
      lastMoveSpeed = moveSpeed;

      // 1) Mola amortecida para recuo da arma
      const recoilAccel = -170 * recoilPos - 20 * recoilVel;
      recoilVel += recoilAccel * clampedDt;
      recoilPos = THREE.MathUtils.clamp(recoilPos + recoilVel * clampedDt, -0.1, 1.1);
      if (Math.abs(recoilPos) < 0.001 && Math.abs(recoilVel) < 0.01) {
        recoilPos = 0;
        recoilVel = 0;
      }
      if (shootAnimTimer > 0) shootAnimTimer -= clampedDt;
      if (reloadTimer > 0) reloadTimer = Math.max(0, reloadTimer - clampedDt);
      if (muzzleTimer > 0) {
        muzzleTimer -= clampedDt;
        if (muzzleTimer <= 0) muzzleFlash.visible = false;
      }

      // 2) Transição contínua (sem degraus abruptos!) entre Idle / Walk / Sprint / Back / ADS
      const inputSmooth = 1 - Math.exp(-clampedDt * 11);
      smoothMoveX = THREE.MathUtils.lerp(smoothMoveX, moveSpeed > 0.35 ? moveX : 0, inputSmooth);
      smoothMoveZ = THREE.MathUtils.lerp(smoothMoveZ, moveSpeed > 0.35 ? moveZ : 0, inputSmooth);

      const wantsAim = isAiming || shootAnimTimer > 0;
      const isBack = moveZ < -0.35 && Math.abs(moveZ) >= Math.abs(moveX);
      const runRatio =
        !wantsAim && !isSliding && isGrounded && !isBack
          ? THREE.MathUtils.clamp((moveSpeed - 5.6) / 2.0, 0, 1)
          : 0;

      aimBlend = THREE.MathUtils.lerp(aimBlend, wantsAim ? 1 : 0, 1 - Math.exp(-clampedDt * 13));
      sprintBlend = THREE.MathUtils.lerp(sprintBlend, runRatio, 1 - Math.exp(-clampedDt * 9));

      // 3) Pesos contínuos normalizados + ciclo mestre sincronizado em fase (ZERO reset/pulo de loop!)
      let tIdle = 0;
      let tWalk = 0;
      let tRun = 0;
      let tBack = 0;
      if (isSliding) {
        tIdle = 1;
      } else if (!isGrounded) {
        tRun = 1;
      } else if (moveSpeed <= 0.35) {
        tIdle = 1;
      } else if (isBack) {
        const moveRatio = THREE.MathUtils.clamp((moveSpeed - 0.35) / 1.4, 0, 1);
        tIdle = 1 - moveRatio;
        tBack = moveRatio;
      } else {
        const moveRatio = THREE.MathUtils.clamp((moveSpeed - 0.35) / 1.4, 0, 1);
        tIdle = 1 - moveRatio;
        tWalk = moveRatio * (1 - runRatio);
        tRun = moveRatio * runRatio;
      }

      const wAlpha = 1 - Math.exp(-clampedDt * 11);
      wIdle = THREE.MathUtils.lerp(wIdle, tIdle, wAlpha);
      wWalk = THREE.MathUtils.lerp(wWalk, tWalk, wAlpha);
      wRun = THREE.MathUtils.lerp(wRun, tRun, wAlpha);
      wBack = THREE.MathUtils.lerp(wBack, tBack, wAlpha);
      const wSum = wIdle + wWalk + wRun + wBack || 1;
      wIdle /= wSum;
      wWalk /= wSum;
      wRun /= wSum;
      wBack /= wSum;

      // Avança uma única fase mestra (0..1) e mantém Walk/Run/Back 100% casados no mesmo pé!
      idleTime = (idleTime + clampedDt) % idleDur;
      const cycleHz = !isGrounded
        ? 0.28
        : isSliding
          ? 0.2
          : moveSpeed > 0.35
            ? THREE.MathUtils.clamp(moveSpeed * 0.185, 0.55, 1.6)
            : 0.45;
      locoPhase = (locoPhase + clampedDt * cycleHz) % 1.0;

      if (idleAct) {
        idleAct.time = idleTime;
        idleAct.setEffectiveWeight(wIdle);
      }
      if (walkAct && walkAct !== idleAct) {
        walkAct.time = ((locoPhase + PHASE_WALK) % 1.0) * walkDur;
        walkAct.setEffectiveWeight(wWalk);
      }
      if (runAct && runAct !== walkAct && runAct !== idleAct) {
        runAct.time = ((locoPhase + PHASE_RUN) % 1.0) * runDur;
        runAct.setEffectiveWeight(wRun);
      }
      if (backAct && backAct !== walkAct && backAct !== idleAct) {
        backAct.time = ((locoPhase + PHASE_BACK) % 1.0) * backDur;
        backAct.setEffectiveWeight(wBack);
      }

      // 4) Pivô direcional suave nos quadris + transferência de peso
      let targetLegYaw = 0;
      if (isGrounded && !isSliding && moveSpeed > 0.35) {
        if (isBack) {
          targetLegYaw = THREE.MathUtils.clamp(moveX * 0.5, -0.52, 0.52);
        } else {
          const moveAngle = Math.atan2(moveX, Math.max(0.15, moveZ));
          const maxPivot = wantsAim ? 0.58 : 0.88;
          targetLegYaw = THREE.MathUtils.clamp(-moveAngle * 0.65, -maxPivot, maxPivot);
        }
      }
      smoothLegYaw = THREE.MathUtils.lerp(smoothLegYaw, targetLegYaw, 1 - Math.exp(-clampedDt * 10));

      stridePhase = locoPhase * Math.PI * 2;

      const targetTiltX = isSliding
        ? -0.44
        : !isGrounded
          ? 0.1
          : sprintBlend * -0.085 + smoothMoveZ * -0.025;
      const targetTiltZ = isSliding ? 0 : -smoothMoveX * 0.068;
      const targetDropY = isSliding ? -0.36 : 0;
      modelContainer.rotation.x = THREE.MathUtils.lerp(modelContainer.rotation.x, targetTiltX, 0.2);
      modelContainer.rotation.z = THREE.MathUtils.lerp(modelContainer.rotation.z, targetTiltZ, 0.18);
      modelContainer.position.y = THREE.MathUtils.lerp(modelContainer.position.y, targetDropY, 0.24);

      // 5) Avalia mixer + tronco + arma + IK dos 2 braços
      applyUpperBodyAndIK(timeSec, moveSpeed, aimPitch);

      if (carriedSpriteRig) {
        carriedSpriteRig.update(timeSec, moveSpeed > 6.5 ? 2.2 : 1.2, true, carriedSpriteSleeping);
      }
    },
  };
}
