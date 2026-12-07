import * as THREE from 'three';
import { createMaloBoneDriver } from './maloBoneDriver.js';

export type SkeletalDriverKind =
  | 'none'
  | 'siren_head'
  | 'vita_mimic'
  | 'hollow_faceling'
  | 'kitty_stalker'
  | 'skin_stealer'
  | 'malo_entity'
  | 'party_host'
  | 'partygoer'
  | 'additive_twitch'
  | 'additive_quadruped'
  | 'additive_crawler'
  | 'additive_aquatic'
  | 'additive_avian';

export interface WorldBone {
  obj: THREE.Object3D;
  restQuat: THREE.Quaternion;
  parentQuat: THREE.Quaternion;
  parentInv: THREE.Quaternion;
}

export interface BoneDriverInput {
  dtSec: number;
  timeSec: number;
  state: string;
  speed: number;
  distToPlayer: number;
  twitch: number;
  walkPhase: number;
  seed: number;
}

export interface BoneDriverDeathInput {
  progress: number; // 0..1
  timeSec: number;
  fallDir: number;
  seed: number;
}

export interface BoneDriverInstance {
  /** Chamado ANTES de `mixer.update()` para zerar ossos de overlay (impede acúmulo infinito!). */
  beforeMixer?: (state: string) => void;
  /** Retorna false se o driver assumir controle total do esqueleto neste estado (pausando o mixer). */
  shouldUpdateMixer?: (state: string) => boolean;
  /** Chamado APÓS `mixer.update()` para aplicar pose procedural ou espasmos aditivos em espaço do modelo. */
  afterMixer: (input: BoneDriverInput) => void;
  /** Coreografia esquelética de morte (dobrar joelhos, arqueamento, queda orgânica). */
  onDeath?: (input: BoneDriverDeathInput) => void;
}

// Scratch objects pré-alocados (ZERO alocações no loop 60 FPS!)
const _euler = new THREE.Euler(0, 0, 0, 'XYZ');
const _qWorld = new THREE.Quaternion();
const _qLocalDelta = new THREE.Quaternion();
const _qPivotInv = new THREE.Quaternion();
const _qParentWorld = new THREE.Quaternion();

export function captureWorldBone(
  obj: THREE.Object3D | null,
  pivotInvQuat: THREE.Quaternion,
): WorldBone | null {
  if (!obj) return null;
  const parentQuat = new THREE.Quaternion();
  if (obj.parent) {
    obj.parent.getWorldQuaternion(_qParentWorld);
    parentQuat.copy(pivotInvQuat).multiply(_qParentWorld);
  }
  const parentInv = parentQuat.clone().invert();
  return {
    obj,
    restQuat: obj.quaternion.clone(),
    parentQuat,
    parentInv,
  };
}

/** Busca um osso tolerando sanitização de pontos e dois-pontos do GLTFLoader. */
export function findWorldBone(
  model: THREE.Object3D,
  pivotInvQuat: THREE.Quaternion,
  candidates: readonly string[],
): WorldBone | null {
  for (const raw of candidates) {
    const noDot = raw.replace(/\./g, '');
    const noColon = raw.replace(/:/g, '');
    const clean = raw.replace(/[.:]/g, '');
    const obj =
      model.getObjectByName(raw) ??
      model.getObjectByName(noDot) ??
      model.getObjectByName(noColon) ??
      model.getObjectByName(clean) ??
      null;
    if (obj) return captureWorldBone(obj, pivotInvQuat);
  }
  return null;
}

/**
 * Define a rotação de um osso em ESPAÇO DO MODELO (+X esquerda, +Y cima, +Z frente),
 * independente dos eixos locais do Blender/Source/Mixamo!
 * Ordem 'XYZ': aplica roll (Z, baixar braços do T/A-pose) primeiro, depois yaw (Y), depois pitch (X, balanço frente/trás)!
 */
export function setModelRot(b: WorldBone | null, pitch: number, yaw: number, roll: number): void {
  if (!b) return;
  _euler.set(pitch, yaw, roll, 'XYZ');
  _qWorld.setFromEuler(_euler);
  _qLocalDelta.copy(b.parentInv).multiply(_qWorld).multiply(b.parentQuat);
  b.obj.quaternion.copy(_qLocalDelta).multiply(b.restQuat);
}

/** Aplica rotação aditiva em espaço do modelo sobre a pose atual do AnimationMixer (sem acúmulo!). */
function addModelRot(b: WorldBone | null, pitch: number, yaw: number, roll: number): void {
  if (!b) return;
  _euler.set(pitch, yaw, roll, 'XYZ');
  _qWorld.setFromEuler(_euler);
  _qLocalDelta.copy(b.parentInv).multiply(_qWorld).multiply(b.parentQuat);
  b.obj.quaternion.premultiply(_qLocalDelta);
}

function resetBone(b: WorldBone | null): void {
  if (!b) return;
  b.obj.quaternion.copy(b.restQuat);
}

/**
 * Cria o driver procedural de ossos em espaço do modelo para:
 * - Os 5 esqueletos sem clipes (Siren Head, Vita Mimic, Hollow Faceling, SCP-106, Kitty)
 * - Híbrido Mixamo (Skin-Stealer: stalk/patrol/windup/attack/stunned procedurais + sprint Mixamo real)
 * - Party Host (coluna + todos os 12 tentáculos pulsando e atacando)
 * - Camadas aditivas específicas por morfologia para todos os GLBs com AnimationMixer.
 */
export function createBoneDriver(
  model: THREE.Object3D,
  pivot: THREE.Object3D,
  kind: SkeletalDriverKind,
): BoneDriverInstance | null {
  if (kind === 'none') return null;

  pivot.updateMatrixWorld(true);
  pivot.getWorldQuaternion(_qPivotInv).invert();
  const pInv = _qPivotInv.clone();

  // ---------------------------------------------------------------------------
  // 1. SIREN HEAD (ValveBiped_Bip01 — 58 ossos, 0 clipes — 8 estados completos!)
  // ---------------------------------------------------------------------------
  if (kind === 'siren_head') {
    const pelvis = findWorldBone(model, pInv, ['ValveBiped_Bip01_Pelvis_01']);
    const spine = findWorldBone(model, pInv, ['ValveBiped_Bip01_Spine_02']);
    const spine1 = findWorldBone(model, pInv, ['ValveBiped_Bip01_Spine1_03']);
    const spine2 = findWorldBone(model, pInv, ['ValveBiped_Bip01_Spine2_04']);
    const spine4 = findWorldBone(model, pInv, ['ValveBiped_Bip01_Spine4_00']);
    const neck = findWorldBone(model, pInv, ['ValveBiped_Bip01_Neck1_05']);
    const clavL = findWorldBone(model, pInv, ['ValveBiped_Bip01_L_Clavicle_027']);
    const armL = findWorldBone(model, pInv, ['ValveBiped_Bip01_L_UpperArm_028']);
    const foreL = findWorldBone(model, pInv, ['ValveBiped_Bip01_L_Forearm_029']);
    const handL = findWorldBone(model, pInv, ['ValveBiped_Bip01_L_Hand_030']);
    const clavR = findWorldBone(model, pInv, ['ValveBiped_Bip01_R_Clavicle_07']);
    const armR = findWorldBone(model, pInv, ['ValveBiped_Bip01_R_UpperArm_08']);
    const foreR = findWorldBone(model, pInv, ['ValveBiped_Bip01_R_Forearm_09']);
    const handR = findWorldBone(model, pInv, ['ValveBiped_Bip01_R_Hand_010']);
    const thighL = findWorldBone(model, pInv, ['ValveBiped_Bip01_L_Thigh_047']);
    const calfL = findWorldBone(model, pInv, ['ValveBiped_Bip01_L_Calf_048']);
    const thighR = findWorldBone(model, pInv, ['ValveBiped_Bip01_R_Thigh_052']);
    const calfR = findWorldBone(model, pInv, ['ValveBiped_Bip01_R_Calf_053']);

    let windupBlend = 0;
    let attackBlend = 0;
    let stunBlend = 0;

    return {
      afterMixer({ dtSec, timeSec, state, speed, twitch, walkPhase, seed }) {
        const t = timeSec + seed;
        const isWindup = state === 'windup';
        const isAttack = state === 'attack';
        const isLunge = state === 'lunge';
        const isChase = state === 'chase' || isLunge;
        const isStalk = state === 'stalk';
        const isFlee = state === 'flee';
        const isStun = state === 'stunned';
        const move = THREE.MathUtils.clamp(speed / 5.0, 0, 1);

        windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, Math.min(1, dtSec * 6.5));
        attackBlend = THREE.MathUtils.lerp(attackBlend, isAttack || isLunge ? 1 : 0, Math.min(1, dtSec * 10));
        stunBlend = THREE.MathUtils.lerp(stunBlend, isStun ? 1 : 0, Math.min(1, dtSec * 8));

        const s = Math.sin(walkPhase * 0.72);
        const c = Math.cos(walkPhase * 0.72);
        const breathe = Math.sin(t * (1.45 + (isChase ? 1.8 : 0)));
        const hunch =
          (isStalk ? 0.24 : isChase ? 0.22 : isFlee ? 0.28 : 0.1) +
          attackBlend * 0.28 -
          windupBlend * 0.22 -
          stunBlend * 0.34;
        const vib = (windupBlend * 0.14 + attackBlend * 0.08 + twitch * 0.16) * Math.sin(t * 58);

        setModelRot(pelvis, 0.05 * move, s * 0.12 * move + Math.sin(t * 0.7) * 0.04, s * 0.06 * move + Math.sin(t * 0.55) * 0.03);
        setModelRot(spine, hunch * 0.42 + breathe * 0.035, s * 0.07 * move, stunBlend * Math.sin(t * 14) * 0.16);
        setModelRot(spine1, hunch * 0.38, -s * 0.08 * move + (isAttack ? Math.sin(t * 11) * 0.26 : 0), Math.sin(t * 0.9) * 0.035);
        setModelRot(spine2, hunch * 0.34 + vib * 0.3, -s * 0.1 * move, vib * 0.28);
        setModelRot(spine4, windupBlend * -0.18 + attackBlend * 0.24, Math.sin(t * 1.05) * 0.18, 0);

        // Pescoço/sirenes: radar lento na patrulha -> inclinação curiosa no stalk -> vibração sônica brutal no windup!
        const radarYaw = Math.sin(t * (isStalk ? 0.55 : 0.9)) * (isWindup ? 0.08 : 0.42);
        setModelRot(
          neck,
          -windupBlend * 0.36 + (isStalk ? 0.22 : 0) + Math.sin(t * 1.3) * 0.1 + vib * 0.5,
          radarYaw + vib * 0.4,
          Math.cos(t * 1.05) * 0.24 + vib + stunBlend * Math.sin(t * 18) * 0.32,
        );

        // Ombros e braços cadavéricos (rest pose já é quase vertical — drop suave -0.10/+0.10 evita cruzar no corpo!)
        setModelRot(clavL, breathe * 0.04 + windupBlend * -0.15, 0, -0.04 + windupBlend * 0.12);
        setModelRot(clavR, breathe * 0.04 + windupBlend * -0.15, 0, 0.04 - windupBlend * 0.12);

        const armSwing = s * 0.58 * move + Math.sin(t * 1.3) * 0.08;
        const slashWave = isAttack ? Math.sin(t * 11.5) * 0.82 : 0;
        const reach = isAttack ? 1.05 : isLunge ? 1.28 : isWindup ? 0.48 : isChase ? 0.34 : isStalk ? 0.18 : 0.06;
        const stunClutch = stunBlend * 1.35;

        setModelRot(armL, -0.12 - reach - stunClutch - armSwing + slashWave, 0, -0.1 + windupBlend * 0.22 + stunBlend * 0.26);
        setModelRot(foreL, -0.36 - Math.max(0, armSwing) * 0.38 - reach * 0.35 - stunBlend * 0.95, 0, 0);
        setModelRot(handL, Math.sin(t * (isChase ? 9 : 2.6)) * 0.28 + attackBlend * -0.4, 0, Math.cos(t * 2.1) * 0.14);

        setModelRot(armR, -0.12 - reach - stunClutch + armSwing - slashWave, 0, 0.1 - windupBlend * 0.22 - stunBlend * 0.26);
        setModelRot(foreR, -0.36 - Math.max(0, -armSwing) * 0.38 - reach * 0.35 - stunBlend * 0.95, 0, 0);
        setModelRot(handR, Math.cos(t * (isChase ? 9 : 2.6)) * 0.28 + attackBlend * -0.4, 0, -Math.cos(t * 2.1) * 0.14);

        // Passada pesada de gigante + leve flexão de joelho mesmo parado (ZERO pernas travadas!)
        const idleKnee = 0.08 + breathe * 0.02 + windupBlend * 0.22 + stunBlend * 0.18;
        setModelRot(thighL, -idleKnee - s * 0.62 * move, 0, 0);
        setModelRot(calfL, idleKnee * 1.6 + Math.max(0, -c) * 0.78 * move, 0, 0);
        setModelRot(thighR, -idleKnee + s * 0.62 * move, 0, 0);
        setModelRot(calfR, idleKnee * 1.6 + Math.max(0, c) * 0.78 * move, 0, 0);
      },
      onDeath({ progress, timeSec, fallDir }) {
        const knee = Math.min(1, progress / 0.45);
        const slump = Math.min(1, Math.max(0, (progress - 0.2) / 0.6));
        const trem = (1 - progress) * Math.sin(timeSec * 36) * 0.14;
        setModelRot(spine, slump * 0.45, 0, fallDir * slump * 0.2);
        setModelRot(spine2, slump * 0.42, 0, trem);
        setModelRot(neck, slump * 0.75, trem, fallDir * slump * 0.58);
        setModelRot(armL, -0.35 - slump * 0.85, 0, -0.12);
        setModelRot(foreL, -0.6 * slump, 0, 0);
        setModelRot(armR, -0.35 - slump * 0.85, 0, 0.12);
        setModelRot(foreR, -0.6 * slump, 0, 0);
        setModelRot(thighL, -knee * 0.78, 0, 0);
        setModelRot(calfL, knee * 1.4, 0, 0);
        setModelRot(thighR, -knee * 0.68, 0, 0);
        setModelRot(calfR, knee * 1.3, 0, 0);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 2. VITA MIMIC / ELDER MIMIC (87 ossos com mandíbula `jaw_07`, 0 clipes)
  // ---------------------------------------------------------------------------
  if (kind === 'vita_mimic') {
    const hips = findWorldBone(model, pInv, ['hips_01']);
    const spine = findWorldBone(model, pInv, ['spine_02']);
    const spine2 = findWorldBone(model, pInv, ['spine2_03']);
    const chest = findWorldBone(model, pInv, ['chest_04']);
    const neck = findWorldBone(model, pInv, ['neck_05']);
    const head = findWorldBone(model, pInv, ['head_06']);
    const jaw = findWorldBone(model, pInv, ['jaw_07']);
    const shL = findWorldBone(model, pInv, ['shoulder_L_010']);
    const armL = findWorldBone(model, pInv, ['upperarm_L_011']);
    const foreL = findWorldBone(model, pInv, ['lowerarm_L_012']);
    const shR = findWorldBone(model, pInv, ['shoulder_R_013']);
    const armR = findWorldBone(model, pInv, ['upperarm_R_014']);
    const foreR = findWorldBone(model, pInv, ['lowerarm_R_015']);
    const legL = findWorldBone(model, pInv, ['upperleg_L_019']);
    const shinL = findWorldBone(model, pInv, ['lowerleg_L_020']);
    const legR = findWorldBone(model, pInv, ['upperleg_R_016']);
    const shinR = findWorldBone(model, pInv, ['lowerleg_R_017']);

    let stalkBlend = 1;
    let windupBlend = 0;
    let lungeBlend = 0;
    let stunBlend = 0;

    return {
      afterMixer({ dtSec, timeSec, state, speed, distToPlayer, twitch, walkPhase, seed }) {
        const t = timeSec + seed;
        const stalking = state === 'stalk' || state === 'patrol';
        const isWindup = state === 'windup';
        const isLunge = state === 'lunge';
        const isAttack = state === 'attack';
        const isFlee = state === 'flee';
        const isStun = state === 'stunned';
        const aggressive = state === 'chase' || isLunge || isAttack;
        const closeness = Math.max(0, 1 - distToPlayer / 7.5);

        stalkBlend = THREE.MathUtils.lerp(stalkBlend, stalking ? 1 : 0, Math.min(1, dtSec * 7.5));
        windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, Math.min(1, dtSec * 9.0));
        lungeBlend = THREE.MathUtils.lerp(lungeBlend, isLunge ? 1 : 0, Math.min(1, dtSec * 10.0));
        stunBlend = THREE.MathUtils.lerp(stunBlend, isStun ? 1 : 0, Math.min(1, dtSec * 9.0));

        const move = THREE.MathUtils.clamp(speed / 6.0, 0, 1);
        const s = Math.sin(walkPhase * 1.48);
        const c = Math.cos(walkPhase * 1.48);
        const breathe = Math.sin(t * (aggressive ? 8.5 : isWindup ? 11.0 : 2.4));
        const snap = (twitch + windupBlend * 0.7) * Math.sin(t * 68) * 0.4;

        // Postura agachada de predador faminto na espreita -> mola tensionada no windup -> bote horizontal no lunge!
        const crouchAmt = stalkBlend * 0.34 + windupBlend * 0.44 + lungeBlend * 0.14;
        setModelRot(hips, crouchAmt + (aggressive ? 0.18 : 0) - stunBlend * 0.24, s * 0.18 * move + Math.sin(t * 1.1) * 0.05, s * 0.09 * move);
        setModelRot(spine, crouchAmt * 1.1 + (aggressive ? 0.26 : 0.08) + breathe * 0.05 - stunBlend * 0.36, 0, s * 0.07 * move);
        setModelRot(spine2, crouchAmt * 0.75 + (aggressive ? 0.2 : 0) + (isAttack ? Math.sin(t * 21) * 0.12 : 0), -s * 0.15 * move + (isAttack ? Math.sin(t * 21) * 0.24 : 0), 0);
        setModelRot(chest, breathe * 0.08, 0, 0);

        // Pescoço torcido + cabeça piscando em espasmos + mandíbula escancarada!
        setModelRot(neck, -crouchAmt * 1.5 - (aggressive ? 0.24 : 0) + stunBlend * 0.25, Math.sin(t * 1.5) * 0.26 * stalkBlend, snap * 0.72);
        setModelRot(head, Math.sin(t * 3.0) * 0.08 + (isAttack ? 0.24 : 0), Math.sin(t * 2.1) * 0.18 + stunBlend * Math.sin(t * 24) * 0.35, 0.34 * stalkBlend + snap * 1.25);
        const jawOpen =
          (isAttack ? 0.85 : isLunge ? 0.92 : isWindup ? 0.78 : aggressive ? 0.48 + closeness * 0.4 : isStun ? 0.65 : 0.16) +
          Math.abs(Math.sin(t * (aggressive || isWindup ? 22 : 5.5))) * (aggressive || isWindup ? 0.24 : 0.06);
        setModelRot(jaw, jawOpen, 0, 0);

        // Compensa braços puxados para trás na rest pose (-0.43 Z) trazendo-os para frente prontos para rasgar!
        setModelRot(shL, -0.14 - windupBlend * 0.2, 0, -0.06);
        setModelRot(shR, -0.14 - windupBlend * 0.2, 0, 0.06);

        const idleSway = Math.sin(t * 2.1) * 0.1;
        const slash = isAttack ? Math.sin(t * 22) * 0.98 : 0;
        const reachBase =
          0.55 +
          stalkBlend * 0.32 +
          windupBlend * 0.65 +
          lungeBlend * 1.15 +
          (aggressive ? 0.58 + closeness * 0.42 : 0) +
          (isFlee ? 0.35 : 0) +
          stunBlend * 0.95;
        const armSwing = s * 0.76 * move;

        setModelRot(armL, -reachBase - armSwing + slash + idleSway, 0, -0.22 + windupBlend * 0.26);
        setModelRot(foreL, -0.68 - stalkBlend * 0.42 - windupBlend * 0.55 - Math.max(0, armSwing) * 0.42 + lungeBlend * 0.45, 0, 0);
        setModelRot(armR, -reachBase + armSwing - slash - idleSway, 0, 0.22 - windupBlend * 0.26);
        setModelRot(foreR, -0.68 - stalkBlend * 0.42 - windupBlend * 0.55 - Math.max(0, -armSwing) * 0.42 + lungeBlend * 0.45, 0, 0);

        // Pernas dobradas na emboscada -> passada longa predadora
        const legCrouch = stalkBlend * 0.65 + windupBlend * 0.78 + stunBlend * 0.35;
        setModelRot(legL, -legCrouch - s * 0.85 * move, 0, 0);
        setModelRot(shinL, legCrouch * 1.85 + Math.max(0, -c) * 0.92 * move, 0, 0);
        setModelRot(legR, -legCrouch + s * 0.85 * move, 0, 0);
        setModelRot(shinR, legCrouch * 1.85 + Math.max(0, c) * 0.92 * move, 0, 0);
      },
      onDeath({ progress, timeSec, fallDir }) {
        const p = Math.min(1, progress);
        const curl = Math.min(1, p * 1.45);
        const spasm = (1 - p) * Math.sin(timeSec * 44) * 0.26;
        setModelRot(spine, curl * 0.68, 0, spasm * 0.5);
        setModelRot(head, -0.3 + curl * 0.92, spasm, fallDir * 0.78);
        setModelRot(jaw, 0.88 * (1 - p * 0.4) + Math.abs(spasm), 0, 0);
        setModelRot(armL, -0.95 * curl + spasm, 0, 0.32 * curl);
        setModelRot(foreL, -1.35 * curl, 0, 0);
        setModelRot(armR, -0.95 * curl - spasm, 0, -0.32 * curl);
        setModelRot(foreR, -1.35 * curl, 0, 0);
        setModelRot(legL, -0.98 * curl, 0, 0);
        setModelRot(shinL, 1.68 * curl, 0, 0);
        setModelRot(legR, -0.88 * curl, 0, 0);
        setModelRot(shinR, 1.58 * curl, 0, 0);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 3. HOLLOW FACELING (17 ossos, rest é 100% T-POSE -> 8 estados vivos!)
  // ---------------------------------------------------------------------------
  if (kind === 'hollow_faceling') {
    const spine1 = findWorldBone(model, pInv, ['spine1_11_16']);
    const spine2 = findWorldBone(model, pInv, ['spine2_6_9']);
    const neck = findWorldBone(model, pInv, ['neck_1_2']);
    const head = findWorldBone(model, pInv, ['head_0_1']);
    const shL = findWorldBone(model, pInv, ['shoulder.L_3_5']);
    const armL = findWorldBone(model, pInv, ['foearm.L_2_4']);
    const handL = findWorldBone(model, pInv, ['hand.L_18_3']);
    const shR = findWorldBone(model, pInv, ['shoulder.R_5_8']);
    const armR = findWorldBone(model, pInv, ['foearm.R_4_7']);
    const handR = findWorldBone(model, pInv, ['hand.R_20_6']);
    const thighL = findWorldBone(model, pInv, ['thigh.L_8_12']);
    const calfL = findWorldBone(model, pInv, ['calf.L_7_11']);
    const thighR = findWorldBone(model, pInv, ['thigh.R_10_15']);
    const calfR = findWorldBone(model, pInv, ['calf.R_9_14']);

    let aggroBlend = 0;
    let windupBlend = 0;

    return {
      afterMixer({ dtSec, timeSec, state, speed, twitch, walkPhase, seed }) {
        const t = timeSec + seed;
        const isWindup = state === 'windup';
        const isAttack = state === 'attack';
        const isLunge = state === 'lunge';
        const isChase = state === 'chase' || isLunge;
        const isFlee = state === 'flee';
        const isStun = state === 'stunned';
        const isStalk = state === 'stalk';

        aggroBlend = THREE.MathUtils.lerp(aggroBlend, isChase || isAttack ? 1 : 0, Math.min(1, dtSec * 8));
        windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, Math.min(1, dtSec * 10));

        const move = THREE.MathUtils.clamp(speed / 5.5, 0, 1);
        const s = Math.sin(walkPhase * 1.48);
        const c = Math.cos(walkPhase * 1.48);
        const breathe = Math.sin(t * (2.2 + aggroBlend * 4.0));

        // Tronco: rígido na patrulha -> arqueia para trás no estalo (windup) -> inclina cego no sprint -> torce nos golpes!
        setModelRot(
          spine1,
          isStun ? -0.35 : isLunge ? 0.44 : isChase ? 0.34 : isFlee ? 0.28 : 0.08 + breathe * 0.03,
          s * 0.13 * move + (isAttack ? Math.sin(t * 20) * 0.28 : 0),
          isStun ? Math.sin(t * 18) * 0.24 : s * 0.08 * move + Math.sin(t * 1.1) * 0.04,
        );
        setModelRot(
          spine2,
          windupBlend * -0.36 + aggroBlend * 0.22 + (isStalk ? 0.14 : 0),
          -s * 0.15 * move,
          Math.sin(t * 2.3) * 0.06,
        );

        // PESCOÇO QUEBRADO ~68° permanente -> estala brutalmente pro lado oposto no windup + espasmos!
        const brokenRoll =
          THREE.MathUtils.lerp(0.94, -1.08, windupBlend) +
          (twitch + windupBlend * 0.6) * Math.sin(t * 64) * 0.45;
        setModelRot(neck, windupBlend * -0.38 + (isStalk ? 0.24 : 0.16), Math.sin(t * 1.8) * 0.16, brokenRoll * 0.54);
        setModelRot(head, 0.24 + (isStun ? 0.48 : 0), twitch * Math.sin(t * 58) * 0.34, brokenRoll * 0.66);

        // DE-T-POSE 100% REAL EM TODOS OS ESTADOS!
        const idleSway = Math.sin(t * 1.8) * 0.1;
        const swing = isAttack
          ? Math.sin(t * 21.0) * 1.15
          : isChase
            ? Math.sin(t * 16.5) * 0.85
            : isFlee
              ? Math.sin(t * 15.0) * 0.72
              : s * 0.42 * move;
        const reach = isLunge
          ? -1.35
          : isAttack
            ? -1.15
            : isChase
              ? -0.92
              : isWindup
                ? -0.58
                : isStun
                  ? -1.25
                  : -0.14;
        const spreadL = isLunge ? -1.08 : isWindup ? -1.12 : -1.38;
        const spreadR = isLunge ? 1.08 : isWindup ? 1.12 : 1.38;

        setModelRot(shL, reach + swing + idleSway, 0, spreadL + breathe * 0.03);
        setModelRot(armL, 0, -(isAttack ? 0.85 + Math.cos(t * 21) * 0.4 : isChase ? 0.72 + Math.cos(t * 16.5) * 0.35 : isStun ? 1.2 : 0.32), 0);
        setModelRot(handL, Math.sin(t * (isChase ? 18 : 4.2)) * 0.35, 0, twitch * 0.4);

        setModelRot(shR, reach - swing - idleSway, 0, spreadR - breathe * 0.03);
        setModelRot(armR, 0, isAttack ? 0.85 - Math.cos(t * 21) * 0.4 : isChase ? 0.72 - Math.cos(t * 16.5) * 0.35 : isStun ? 1.2 : 0.32, 0);
        setModelRot(handR, Math.cos(t * (isChase ? 18 : 4.2)) * 0.35, 0, -twitch * 0.4);

        // Passada bípede + flexão natural mesmo no idle
        const kneeBase = 0.08 + windupBlend * 0.28 + (isStalk ? 0.2 : 0);
        setModelRot(thighL, -kneeBase - s * 0.8 * move, 0, 0);
        setModelRot(calfL, kneeBase * 1.7 + Math.max(0, -c) * 0.9 * move, 0, 0);
        setModelRot(thighR, -kneeBase + s * 0.8 * move, 0, 0);
        setModelRot(calfR, kneeBase * 1.7 + Math.max(0, c) * 0.9 * move, 0, 0);
      },
      onDeath({ progress, timeSec, fallDir }) {
        const p = Math.min(1, progress);
        const drop = Math.min(1, p * 1.4);
        const snap = (1 - p) * Math.sin(timeSec * 48) * 0.28;
        setModelRot(spine1, drop * 0.52, 0, fallDir * drop * 0.36);
        setModelRot(neck, 0.35 * drop, snap, fallDir * 1.18);
        setModelRot(head, 0.45 * drop, -snap, fallDir * 0.88);
        setModelRot(shL, -0.4 * drop + snap, 0, -1.28);
        setModelRot(armL, 0, -0.92 * drop, 0);
        setModelRot(shR, -0.4 * drop - snap, 0, 1.28);
        setModelRot(armR, 0, 0.92 * drop, 0);
        setModelRot(thighL, -0.82 * drop, 0, 0);
        setModelRot(calfL, 1.48 * drop, 0, 0);
        setModelRot(thighR, -0.62 * drop, 0, 0);
        setModelRot(calfR, 1.22 * drop, 0, 0);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 5. KITTY / ENTIDADE 974 (35 ossos, 0 clipes — compensa assimetria rest + 8 estados!)
  // ---------------------------------------------------------------------------
  if (kind === 'kitty_stalker') {
    const spine1 = findWorldBone(model, pInv, ['Bone.001_32']);
    const spine2 = findWorldBone(model, pInv, ['Bone.002_31']);
    const spine3 = findWorldBone(model, pInv, ['Bone.003_30']);
    const neck = findWorldBone(model, pInv, ['Bone.004_13']);
    const head = findWorldBone(model, pInv, ['Bone.005_12']);
    const armL = findWorldBone(model, pInv, ['Bone.007_20']);
    const foreL = findWorldBone(model, pInv, ['Bone.008_19']);
    const handL = findWorldBone(model, pInv, ['Bone.009_18']);
    const armR = findWorldBone(model, pInv, ['Bone.014_28']);
    const foreR = findWorldBone(model, pInv, ['Bone.015_27']);
    const handR = findWorldBone(model, pInv, ['Bone.016_26']);
    // Corrigido: Bone.027_9 está no lado +X (perna esquerda) e Bone.023_5 no lado -X (perna direita)!
    const legL = findWorldBone(model, pInv, ['Bone.027_9']);
    const calfL = findWorldBone(model, pInv, ['Bone.028_8']);
    const legR = findWorldBone(model, pInv, ['Bone.023_5']);
    const calfR = findWorldBone(model, pInv, ['Bone.024_4']);

    let rageBlend = 0;
    let windupBlend = 0;

    return {
      afterMixer({ dtSec, timeSec, state, speed, distToPlayer, twitch, walkPhase, seed }) {
        const t = timeSec + seed;
        const isWindup = state === 'windup';
        const isAttack = state === 'attack';
        const isLunge = state === 'lunge';
        const isStun = state === 'stunned';
        const aggressive = state === 'chase' || isAttack || isLunge;
        const closeness = Math.max(0, 1 - distToPlayer / 7.5);
        rageBlend = THREE.MathUtils.lerp(rageBlend, aggressive ? 1 : 0, Math.min(1, dtSec * 4.5));
        windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, Math.min(1, dtSec * 6.5));

        const move = THREE.MathUtils.clamp(speed / 4.8, 0, 1);
        const s = Math.sin(walkPhase * 0.85);
        const c = Math.cos(walkPhase * 0.85);
        const breathe = Math.sin(t * 1.4);

        // Silhueta assustadoramente ereta de 3.1m -> arqueia e avança como pinça quando provocada!
        setModelRot(spine1, rageBlend * 0.18 - windupBlend * 0.12 - (isStun ? 0.22 : 0), s * 0.06 * move, Math.sin(t * 0.8) * 0.03);
        setModelRot(spine2, rageBlend * 0.16 + breathe * 0.025, 0, Math.sin(t * 0.65) * 0.03);
        setModelRot(spine3, breathe * 0.03, 0, 0);

        // Cabeça felina inclinando 38° observando em silêncio -> estala reta no windup/ataque!
        const curiousTilt = Math.sin(t * 0.62) * 0.62 * (1 - windupBlend * 0.85);
        const spasm = (twitch + windupBlend * 0.5) * Math.sin(t * 56) * 0.28;
        setModelRot(neck, rageBlend * -0.18 + 0.04, 0, curiousTilt * 0.45 + spasm * 0.5);
        setModelRot(head, isStun ? -0.35 : 0, Math.sin(t * 0.45) * 0.16, curiousTilt * 0.58 + spasm);

        // Compensa braço esquerdo dobrado para frente (+0.72 Z) na rest pose (+0.62 pitch) para ambos penderem simétricos!
        const reach =
          rageBlend * (0.72 + closeness * 0.55) +
          windupBlend * 0.52 +
          (isAttack ? 0.55 : isLunge ? 0.72 : 0);
        const scissor = isAttack ? Math.sin(t * 14) * 0.48 : 0;
        const spread = windupBlend * 0.34 + rageBlend * 0.14 - (isStun ? 0.35 : 0);

        setModelRot(armL, 0.62 - reach - s * 0.24 * move + scissor, 0, -0.06 + spread);
        setModelRot(foreL, 0.24 - reach * 0.32 - (isStun ? 0.8 : 0), 0, 0);
        setModelRot(handL, Math.sin(t * (aggressive ? 9 : 2.1)) * 0.26, 0, 0);

        setModelRot(armR, -reach + s * 0.24 * move - scissor, 0, 0.06 - spread);
        setModelRot(foreR, -0.22 - reach * 0.35 - (isStun ? 0.8 : 0), 0, 0);
        setModelRot(handR, Math.cos(t * (aggressive ? 9 : 2.1)) * 0.26, 0, 0);

        // Passada longa silenciosa no plano sagital correto
        setModelRot(legL, -0.04 - s * 0.5 * move, 0, 0);
        setModelRot(calfL, 0.08 + Math.max(0, -c) * 0.54 * move, 0, 0);
        setModelRot(legR, -0.04 + s * 0.5 * move, 0, 0);
        setModelRot(calfR, 0.08 + Math.max(0, c) * 0.54 * move, 0, 0);
      },
      onDeath({ progress, fallDir }) {
        const p = Math.min(1, progress);
        setModelRot(spine1, 0.28 * p, fallDir * p * 0.42, 0);
        setModelRot(head, 0.45 * p, 0, fallDir * 0.98 * p);
        setModelRot(armL, 0.62 - 0.5 * p, 0, -0.28 * p);
        setModelRot(armR, -0.5 * p, 0, 0.28 * p);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 6. SKIN-STEALER HÍBRIDO (Mixamo 66 ossos — bind-pose limpo + 8 estados!)
  // ---------------------------------------------------------------------------
  if (kind === 'skin_stealer') {
    const spine = findWorldBone(model, pInv, ['mixamorig:Spine_02', 'mixamorigSpine_02']);
    const spine1 = findWorldBone(model, pInv, ['mixamorig:Spine1_03', 'mixamorigSpine1_03']);
    const spine2 = findWorldBone(model, pInv, ['mixamorig:Spine2_04', 'mixamorigSpine2_04']);
    const neck = findWorldBone(model, pInv, ['mixamorig:Neck_05', 'mixamorigNeck_05']);
    const head = findWorldBone(model, pInv, ['mixamorig:Head_06', 'mixamorigHead_06']);
    const armL = findWorldBone(model, pInv, ['mixamorig:LeftArm_09', 'mixamorigLeftArm_09']);
    const foreL = findWorldBone(model, pInv, ['mixamorig:LeftForeArm_010', 'mixamorigLeftForeArm_010']);
    const handL = findWorldBone(model, pInv, ['mixamorig:LeftHand_011', 'mixamorigLeftHand_011']);
    const armR = findWorldBone(model, pInv, ['mixamorig:RightArm_033', 'mixamorigRightArm_033']);
    const foreR = findWorldBone(model, pInv, ['mixamorig:RightForeArm_034', 'mixamorigRightForeArm_034']);
    const handR = findWorldBone(model, pInv, ['mixamorig:RightHand_035', 'mixamorigRightHand_035']);
    const thighL = findWorldBone(model, pInv, ['mixamorig:LeftUpLeg_056', 'mixamorigLeftUpLeg_056']);
    const calfL = findWorldBone(model, pInv, ['mixamorig:LeftLeg_057', 'mixamorigLeftLeg_057']);
    const thighR = findWorldBone(model, pInv, ['mixamorig:RightUpLeg_00', 'mixamorigRightUpLeg_00']);
    const calfR = findWorldBone(model, pInv, ['mixamorig:RightLeg_061', 'mixamorigRightLeg_061']);

    const allProcedural = [
      spine,
      spine1,
      spine2,
      neck,
      head,
      armL,
      foreL,
      handL,
      armR,
      foreR,
      handR,
      thighL,
      calfL,
      thighR,
      calfR,
    ];

    const usesProcedural = (state: string) =>
      state === 'stalk' ||
      state === 'patrol' ||
      state === 'windup' ||
      state === 'attack' ||
      state === 'stunned';

    return {
      shouldUpdateMixer(state) {
        return !usesProcedural(state);
      },
      beforeMixer(state) {
        if (!usesProcedural(state)) {
          // Reseta TODOS os ossos procedurais para o bind-pose antes do mixer Mixamo (ZERO vazamento de pose!)
          for (let i = 0; i < allProcedural.length; i++) {
            resetBone(allProcedural[i]);
          }
        }
      },
      afterMixer({ timeSec, state, speed, twitch, walkPhase, seed }) {
        const t = timeSec + seed;
        const spasm = twitch * Math.sin(t * 68) * 0.38;

        // Durante a corrida real Mixamo ('chase'/'lunge'/'flee'), adiciona espasmos uncanny na cabeça e tronco!
        if (!usesProcedural(state)) {
          addModelRot(spine2, state === 'lunge' ? 0.22 : 0.08, 0, spasm * 0.18);
          addModelRot(neck, -0.1, 0, spasm * 0.45);
          addModelRot(head, 0.06, spasm * 0.5, Math.sin(t * 2.4) * 0.26 + spasm);
          return;
        }

        const isWindup = state === 'windup';
        const isAttack = state === 'attack';
        const isStun = state === 'stunned';
        const move = THREE.MathUtils.clamp(speed / 4.2, 0, 1);
        const s = Math.sin(walkPhase * 1.15);
        const c = Math.cos(walkPhase * 1.15);
        const breathe = Math.sin(t * 2.1);

        if (isWindup) {
          // RASGANDO A PELE FALSA! Coluna arqueada pra trás, cabeça chicoteando e mãos rasgando o rosto/peito!
          const rip = Math.sin(t * 32) * 0.36;
          setModelRot(spine, -0.2, 0, Math.sin(t * 28) * 0.09);
          setModelRot(spine1, -0.16, 0, 0);
          setModelRot(spine2, -0.12, 0, rip * 0.28);
          setModelRot(neck, -0.36, Math.sin(t * 44) * 0.26, rip * 0.52);
          setModelRot(head, -0.32, Math.cos(t * 50) * 0.32, Math.sin(t * 56) * 0.5);
          setModelRot(armL, -1.38 + rip, 0, -1.0);
          setModelRot(foreL, 0, -1.48, 0);
          setModelRot(handL, Math.sin(t * 36) * 0.4, 0, 0);
          setModelRot(armR, -1.38 - rip, 0, 1.0);
          setModelRot(foreR, 0, 1.48, 0);
          setModelRot(handR, Math.cos(t * 36) * 0.4, 0, 0);
          setModelRot(thighL, -0.24, 0, 0);
          setModelRot(calfL, 0.44, 0, 0);
          setModelRot(thighR, -0.2, 0, 0);
          setModelRot(calfR, 0.4, 0, 0);
          return;
        }

        if (isAttack) {
          const swipe = Math.sin(t * 20) * 1.0;
          setModelRot(spine, 0.28, swipe * 0.24, 0);
          setModelRot(spine1, 0.16, 0, 0);
          setModelRot(spine2, 0.12, -swipe * 0.22, 0);
          setModelRot(neck, -0.22, 0, spasm * 0.5);
          setModelRot(head, -0.1, 0, 0.26 + spasm);
          setModelRot(armL, -1.38 + swipe, 0, -1.08);
          setModelRot(foreL, 0, -0.78, 0);
          setModelRot(handL, -0.35, 0, 0);
          setModelRot(armR, -1.38 - swipe, 0, 1.08);
          setModelRot(foreR, 0, 0.78, 0);
          setModelRot(handR, -0.35, 0, 0);
          setModelRot(thighL, -0.3, 0, 0);
          setModelRot(calfL, 0.5, 0, 0);
          setModelRot(thighR, 0.22, 0, 0);
          setModelRot(calfR, 0.25, 0, 0);
          return;
        }

        if (isStun) {
          const wobble = Math.sin(t * 19) * 0.24;
          setModelRot(spine, -0.28, wobble * 0.5, wobble);
          setModelRot(spine1, -0.18, 0, 0);
          setModelRot(spine2, -0.12, 0, -wobble * 0.5);
          setModelRot(neck, -0.25, wobble, 0.35);
          setModelRot(head, -0.22, -wobble * 1.3, -0.35);
          setModelRot(armL, -1.18 + Math.sin(t * 24) * 0.22, 0, -1.02);
          setModelRot(foreL, 0, -1.28, 0);
          setModelRot(armR, -1.18 - Math.sin(t * 24) * 0.22, 0, 1.02);
          setModelRot(foreR, 0, 1.28, 0);
          setModelRot(thighL, -0.25, 0, 0);
          setModelRot(calfL, 0.48, 0, 0);
          setModelRot(thighR, -0.18, 0, 0);
          setModelRot(calfR, 0.38, 0, 0);
          return;
        }

        // 'stalk' / 'patrol': finge ser humano, mas com respiração pesada, braços levemente assimétricos fora do T-pose
        // e cabeça tombada observando como se vestisse uma pele mal encaixada!
        setModelRot(spine, 0.12 + breathe * 0.035, s * 0.09 * move, Math.sin(t * 1.3) * 0.045);
        setModelRot(spine1, 0.08 + breathe * 0.02, 0, 0);
        setModelRot(spine2, 0.06, -s * 0.09 * move, 0);
        setModelRot(neck, 0.08, Math.sin(t * 1.1) * 0.18, 0.24 + spasm * 0.5);
        setModelRot(head, 0.06, Math.sin(t * 0.8) * 0.14, 0.32 + spasm);

        const idleSway = Math.sin(t * 1.6) * 0.08;
        setModelRot(armL, -0.18 - s * 0.38 * move + idleSway, 0, -1.32 + breathe * 0.03);
        setModelRot(foreL, 0, -0.46, 0);
        setModelRot(handL, Math.sin(t * 3.1) * 0.18, 0, 0);
        setModelRot(armR, -0.14 + s * 0.38 * move - idleSway, 0, 1.32 - breathe * 0.03);
        setModelRot(foreR, 0, 0.38, 0);
        setModelRot(handR, Math.cos(t * 2.8) * 0.18, 0, 0);

        setModelRot(thighL, -0.06 - s * 0.54 * move, 0, 0);
        setModelRot(calfL, 0.1 + Math.max(0, -c) * 0.6 * move, 0, 0);
        setModelRot(thighR, -0.06 + s * 0.54 * move, 0, 0);
        setModelRot(calfR, 0.1 + Math.max(0, c) * 0.6 * move, 0, 0);
      },
      onDeath({ progress, timeSec, fallDir }) {
        const p = Math.min(1, progress);
        const drop = Math.min(1, p * 1.45);
        const trem = (1 - p) * Math.sin(timeSec * 40) * 0.25;
        setModelRot(spine, 0.48 * drop, 0, fallDir * 0.28 * drop);
        setModelRot(head, 0.55 * drop, trem, fallDir * 0.8 * drop);
        setModelRot(armL, -0.5 * drop + trem, 0, -1.25);
        setModelRot(foreL, 0, -0.82 * drop, 0);
        setModelRot(armR, -0.5 * drop - trem, 0, 1.25);
        setModelRot(foreR, 0, 0.82 * drop, 0);
        setModelRot(thighL, -0.85 * drop, 0, 0);
        setModelRot(calfL, 1.55 * drop, 0, 0);
        setModelRot(thighR, -0.7 * drop, 0, 0);
        setModelRot(calfR, 1.35 * drop, 0, 0);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 6B. MALO / SCP-1471 (Bom39 Rig — 125 ossos, 0 clipes — lobimulher quadrúpede provocadora!)
  // ---------------------------------------------------------------------------
  if (kind === 'malo_entity') {
    return createMaloBoneDriver(model, pivot, pInv);
  }

  // ---------------------------------------------------------------------------
  // 7. PARTY HOST (28 ossos — coluna completa + todos os 12 tentáculos vivos!)
  // ---------------------------------------------------------------------------
  if (kind === 'party_host') {
    const tentacles: WorldBone[] = [];
    for (const bn of [
      'Bone.004_012',
      'Bone.005_013',
      'Bone.006_014',
      'Bone.007_06',
      'Bone.008_07',
      'Bone.009_08',
      'Bone.010_09',
      'Bone.011_010',
      'Bone.012_011',
      'Bone.013_04',
      'Bone.014_05',
    ]) {
      const b = findWorldBone(model, pInv, [bn]);
      if (b) tentacles.push(b);
    }
    const core0 = findWorldBone(model, pInv, ['Bone_00']);
    const core1 = findWorldBone(model, pInv, ['Bone.001_01']);
    const core2 = findWorldBone(model, pInv, ['Bone.002_02']);
    const core3 = findWorldBone(model, pInv, ['Bone.003_03']);

    return {
      beforeMixer() {
        resetBone(core0);
        resetBone(core1);
        resetBone(core2);
        resetBone(core3);
        for (let i = 0; i < tentacles.length; i++) resetBone(tentacles[i]);
      },
      afterMixer({ timeSec, state, twitch, seed }) {
        const t = timeSec + seed;
        const isWindup = state === 'windup';
        const isAttack = state === 'attack';
        const isLunge = state === 'lunge';
        const isChase = state === 'chase';
        const isStun = state === 'stunned';
        const amp = isAttack ? 0.78 : isLunge ? 0.65 : isWindup ? 0.56 : isChase ? 0.42 : isStun ? 0.28 : 0.28;
        const freq = isAttack ? 11.0 : isWindup ? 7.0 : isChase || isLunge ? 4.8 : 2.3;

        addModelRot(core0, Math.sin(t * freq * 0.45) * 0.08 + (isAttack ? 0.16 : 0), Math.sin(t * 0.9) * 0.12, Math.cos(t * freq * 0.4) * 0.08);
        addModelRot(core1, Math.sin(t * freq * 0.55 + 0.5) * 0.12 - (isWindup ? 0.15 : 0), Math.cos(t * 1.1) * 0.12, Math.sin(t * freq * 0.5) * 0.1);
        addModelRot(core2, Math.sin(t * freq * 0.6 + 1.1) * (0.14 + (isWindup ? 0.18 : 0)), Math.sin(t * 1.4) * 0.15, Math.cos(t * freq * 0.55) * 0.14);
        addModelRot(
          core3,
          Math.sin(t * freq * 0.7 + 1.7) * (0.18 + (isWindup ? 0.24 : 0)) + (isAttack ? 0.28 : 0),
          Math.cos(t * 1.6) * 0.2,
          Math.sin(t * freq * 0.6) * 0.18 + twitch * Math.sin(t * 48) * 0.22,
        );
        for (let i = 0; i < tentacles.length; i++) {
          const ph = t * freq + i * 0.92;
          const lashForward = isAttack ? 0.48 + Math.sin(t * 15 + i) * 0.35 : isLunge ? 0.36 : isStun ? -0.45 : 0;
          addModelRot(
            tentacles[i],
            Math.sin(ph) * amp + lashForward,
            Math.cos(ph * 0.73) * amp * 0.55,
            Math.cos(ph * 1.18) * amp,
          );
        }
      },
      onDeath({ progress, timeSec, fallDir }) {
        const p = Math.min(1, progress);
        const limp = Math.min(1, p * 1.4);
        const spasm = (1 - p) * Math.sin(timeSec * 34) * 0.35;
        setModelRot(core1, limp * 0.45, fallDir * limp * 0.3, spasm * 0.3);
        setModelRot(core3, limp * 0.72, spasm, fallDir * limp * 0.5);
        for (let i = 0; i < tentacles.length; i++) {
          setModelRot(tentacles[i], limp * 0.95 + spasm * (i % 2 === 0 ? 1 : -1), 0, (i % 2 === 0 ? 1 : -1) * limp * 0.65);
        }
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 7B. PARTYGOER (Rigify 39 ossos, 0 clipes — tira do A-pose + marcha sinistra + ataque!)
  // ---------------------------------------------------------------------------
  if (kind === 'partygoer') {
    const spine0 = findWorldBone(model, pInv, ['spine_37']);
    const spine1 = findWorldBone(model, pInv, ['spine.001_24']);
    const spine2 = findWorldBone(model, pInv, ['spine.002_23']);
    const spine3 = findWorldBone(model, pInv, ['spine.003_22']);
    const neck = findWorldBone(model, pInv, ['spine.004_3']);
    const head = findWorldBone(model, pInv, ['spine.006_1', 'spine.005_2']);
    const shL = findWorldBone(model, pInv, ['shoulder.L_11']);
    const armL = findWorldBone(model, pInv, ['upper_arm.L_10']);
    const foreL = findWorldBone(model, pInv, ['forearm.L_9']);
    const handL = findWorldBone(model, pInv, ['hand.L_8']);
    const shR = findWorldBone(model, pInv, ['shoulder.R_19']);
    const armR = findWorldBone(model, pInv, ['upper_arm.R_18']);
    const foreR = findWorldBone(model, pInv, ['forearm.R_17']);
    const handR = findWorldBone(model, pInv, ['hand.R_16']);
    const thighL = findWorldBone(model, pInv, ['thigh.L_31']);
    const shinL = findWorldBone(model, pInv, ['shin.L_30']);
    const thighR = findWorldBone(model, pInv, ['thigh.R_36']);
    const shinR = findWorldBone(model, pInv, ['shin.R_35']);

    let aggroBlend = 0;
    let windupBlend = 0;
    let attackBlend = 0;

    return {
      afterMixer({ dtSec, timeSec, state, speed, distToPlayer, walkPhase, seed }) {
        const t = timeSec + seed;
        const isWindup = state === 'windup';
        const isAttack = state === 'attack';
        const isLunge = state === 'lunge';
        const isChase = state === 'chase' || isLunge || isAttack;
        const isStun = state === 'stunned';
        const closeness = Math.max(0, 1 - distToPlayer / 7.5);

        aggroBlend = THREE.MathUtils.lerp(aggroBlend, isChase ? 1 : 0, Math.min(1, dtSec * 6.5));
        windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, Math.min(1, dtSec * 8.0));
        attackBlend = THREE.MathUtils.lerp(attackBlend, isAttack ? 1 : 0, Math.min(1, dtSec * 12.0));

        const move = THREE.MathUtils.clamp(speed / 5.0, 0, 1);
        const s = Math.sin(walkPhase * 1.18);
        const c = Math.cos(walkPhase * 1.18);
        const breathe = Math.sin(t * (isChase ? 5.2 : 1.9));

        const hunch = 0.08 + aggroBlend * 0.22 - windupBlend * 0.16 - (isStun ? 0.24 : 0);
        setModelRot(spine0, hunch * 0.32, s * 0.12 * move, s * 0.05 * move);
        setModelRot(spine1, hunch * 0.36 + breathe * 0.03, -s * 0.08 * move, Math.sin(t * 1.3) * 0.04);
        setModelRot(spine2, hunch * 0.32, attackBlend * Math.sin(t * 15) * 0.28, 0);
        setModelRot(spine3, breathe * 0.03, 0, 0);

        // Cabeça tombada sorridente de boneco sinistro (=))
        const eerieTilt = Math.sin(t * (isChase ? 3.2 : 1.15)) * (isChase ? 0.38 : 0.28);
        setModelRot(neck, -hunch * 0.45, Math.sin(t * 1.2) * 0.14, eerieTilt * 0.45);
        setModelRot(head, isStun ? -0.32 : isAttack ? 0.16 : 0.04, Math.sin(t * 0.9) * 0.12, eerieTilt * 0.65);

        // Tira os braços suavemente do A-pose (~35° -> roll ±0.48 desce natural ao lado do corpo!)
        setModelRot(shL, breathe * 0.03, 0, -0.06);
        setModelRot(shR, breathe * 0.03, 0, 0.06);

        const armSwing = s * 0.56 * move + Math.sin(t * 1.7) * 0.07;
        const slash = attackBlend * Math.sin(t * 16) * 0.92;
        const reach =
          0.12 +
          windupBlend * 0.62 +
          aggroBlend * (0.68 + closeness * 0.45) +
          (isLunge ? 0.38 : 0) +
          (isStun ? 0.75 : 0);

        setModelRot(armL, -reach - armSwing + slash, 0, -0.48 + windupBlend * 0.22 + aggroBlend * 0.12);
        setModelRot(foreL, -0.28 - reach * 0.32 - Math.max(0, armSwing) * 0.35, 0, 0);
        setModelRot(handL, Math.sin(t * (isChase ? 8 : 2.6)) * 0.22, 0, 0);

        setModelRot(armR, -reach + armSwing - slash, 0, 0.48 - windupBlend * 0.22 - aggroBlend * 0.12);
        setModelRot(foreR, -0.28 - reach * 0.32 - Math.max(0, -armSwing) * 0.35, 0, 0);
        setModelRot(handR, Math.cos(t * (isChase ? 8 : 2.6)) * 0.22, 0, 0);

        // Passada bípede fluida e natural
        const kneeBase = 0.06 + windupBlend * 0.18 + (isStun ? 0.16 : 0);
        setModelRot(thighL, -kneeBase - s * 0.64 * move, 0, 0);
        setModelRot(shinL, kneeBase * 1.6 + Math.max(0, -c) * 0.78 * move, 0, 0);
        setModelRot(thighR, -kneeBase + s * 0.64 * move, 0, 0);
        setModelRot(shinR, kneeBase * 1.6 + Math.max(0, c) * 0.78 * move, 0, 0);
      },
      onDeath({ progress, timeSec, fallDir }) {
        const drop = Math.min(1, progress * 1.4);
        const trem = (1 - progress) * Math.sin(timeSec * 28) * 0.16;
        setModelRot(spine1, 0.44 * drop, 0, fallDir * 0.28 * drop);
        setModelRot(head, 0.48 * drop, trem, fallDir * 0.78 * drop);
        setModelRot(armL, -0.35 * drop + trem, 0, -0.45);
        setModelRot(foreL, -0.65 * drop, 0, 0);
        setModelRot(armR, -0.35 * drop - trem, 0, 0.45);
        setModelRot(foreR, -0.65 * drop, 0, 0);
        setModelRot(thighL, -0.78 * drop, 0, 0);
        setModelRot(shinL, 1.45 * drop, 0, 0);
        setModelRot(thighR, -0.64 * drop, 0, 0);
        setModelRot(shinR, 1.25 * drop, 0, 0);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 8. CAMADAS ADITIVAS SUAVES (não interferem nem entortam animações esqueléticas reais!)
  // ---------------------------------------------------------------------------
  return null;
}
