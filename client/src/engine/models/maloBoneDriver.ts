import * as THREE from 'three';
import {
  findWorldBone,
  setModelRot,
  type BoneDriverInstance,
  type WorldBone,
} from './entityBoneDrivers.js';

const _invParentMat = new THREE.Matrix4();
const _pivotToParentMat = new THREE.Matrix4();

export function createMaloBoneDriver(
  model: THREE.Object3D,
  pivot: THREE.Object3D,
  pInv: THREE.Quaternion,
): BoneDriverInstance {
  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    const lowName = (mesh.name || '').toLowerCase();
    if (lowName.includes('tanktop')) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        if (m) {
          m.polygonOffset = true;
          m.polygonOffsetFactor = 2.5;
          m.polygonOffsetUnits = 2.5;
        }
      }
    }
  });

  const hips = findWorldBone(model, pInv, ['Hips']);
  const spine = findWorldBone(model, pInv, ['Spine']);
  const chest = findWorldBone(model, pInv, ['Chest']);
  const neck = findWorldBone(model, pInv, ['Neck']);
  const head = findWorldBone(model, pInv, ['Head']);

  const shL = findWorldBone(model, pInv, ['ShoulderL']);
  const armL = findWorldBone(model, pInv, ['Upper_ArmL']);
  const foreL = findWorldBone(model, pInv, ['Lower_ArmL']);
  const handL = findWorldBone(model, pInv, ['HandL']);
  const shR = findWorldBone(model, pInv, ['ShoulderR']);
  const armR = findWorldBone(model, pInv, ['Upper_ArmR']);
  const foreR = findWorldBone(model, pInv, ['Lower_ArmR']);
  const handR = findWorldBone(model, pInv, ['HandR']);

  const fingersL: WorldBone[] = [
    findWorldBone(model, pInv, ['Index_ProximalL']),
    findWorldBone(model, pInv, ['Middle_ProximalL']),
    findWorldBone(model, pInv, ['Ring_ProximalL']),
    findWorldBone(model, pInv, ['Little_ProximalL']),
  ].filter((b): b is WorldBone => b !== null);
  const fingersR: WorldBone[] = [
    findWorldBone(model, pInv, ['Index_ProximalR']),
    findWorldBone(model, pInv, ['Middle_ProximalR']),
    findWorldBone(model, pInv, ['Ring_ProximalR']),
    findWorldBone(model, pInv, ['Little_ProximalR']),
  ].filter((b): b is WorldBone => b !== null);

  const thighL = findWorldBone(model, pInv, ['Upper_LegL']);
  const calfL = findWorldBone(model, pInv, ['Lower_LegL']);
  const footL = findWorldBone(model, pInv, ['FootL']);
  const toeL = findWorldBone(model, pInv, ['ToeL']);
  const thighR = findWorldBone(model, pInv, ['Upper_LegR']);
  const calfR = findWorldBone(model, pInv, ['Lower_LegR']);
  const footR = findWorldBone(model, pInv, ['FootR']);
  const toeR = findWorldBone(model, pInv, ['ToeR']);

  const earL1 = findWorldBone(model, pInv, ['EarL001']);
  const earL2 = findWorldBone(model, pInv, ['EarL002']);
  const earL3 = findWorldBone(model, pInv, ['EarL003']);
  const earR1 = findWorldBone(model, pInv, ['EarR001']);
  const earR2 = findWorldBone(model, pInv, ['EarR002']);
  const earR3 = findWorldBone(model, pInv, ['EarR003']);

  const tongue1 = findWorldBone(model, pInv, ['Tongue001']);
  const tongue2 = findWorldBone(model, pInv, ['Tongue002']);
  const tongue3 = findWorldBone(model, pInv, ['Tongue003']);

  const tail: WorldBone[] = [
    findWorldBone(model, pInv, ['tail001']),
    findWorldBone(model, pInv, ['tail002']),
    findWorldBone(model, pInv, ['tail003']),
    findWorldBone(model, pInv, ['tail004']),
    findWorldBone(model, pInv, ['tail005']),
  ].filter((b): b is WorldBone => b !== null);

  const hairBack: WorldBone[] = [
    findWorldBone(model, pInv, ['HairB001']),
    findWorldBone(model, pInv, ['HairB002']),
    findWorldBone(model, pInv, ['HairB003']),
    findWorldBone(model, pInv, ['HairB004']),
    findWorldBone(model, pInv, ['HairB005']),
  ].filter((b): b is WorldBone => b !== null);
  const hairSideL = findWorldBone(model, pInv, ['Hair_SideL001']);
  const hairSideR = findWorldBone(model, pInv, ['Hair_SideR001']);
  const hairAhoge = findWorldBone(model, pInv, ['Hair_Ahoge001']);
  const phyButt = findWorldBone(model, pInv, ['Phy_Butt']);

  const hipsRestPos = hips ? hips.obj.position.clone() : null;
  const hipsAxisX = new THREE.Vector3(1, 0, 0);
  const hipsAxisY = new THREE.Vector3(0, 1, 0);
  const hipsAxisZ = new THREE.Vector3(0, 0, 1);
  if (hips && hips.obj.parent) {
    pivot.updateMatrixWorld(true);
    _invParentMat.copy(hips.obj.parent.matrixWorld).invert();
    _pivotToParentMat.multiplyMatrices(_invParentMat, pivot.matrixWorld);
    hipsAxisX.setFromMatrixColumn(_pivotToParentMat, 0);
    hipsAxisY.setFromMatrixColumn(_pivotToParentMat, 1);
    hipsAxisZ.setFromMatrixColumn(_pivotToParentMat, 2);
  }

  const setHipsOffsetMeters = (dx: number, dy: number, dz: number): void => {
    if (!hips || !hipsRestPos) return;
    hips.obj.position
      .copy(hipsRestPos)
      .addScaledVector(hipsAxisX, dx)
      .addScaledVector(hipsAxisY, dy)
      .addScaledVector(hipsAxisZ, dz);
  };

  let stalkBlend = 0;
  let windupBlend = 0;
  let gallopBlend = 0;
  let lungeBlend = 0;
  let attackBlend = 0;
  let stunBlend = 0;
  let gallopPhase = 0;
  const tailSegPitches = [0, 0, -0.18, -0.26, -0.20];

  return {
    afterMixer({ dtSec, timeSec, state, speed, distToPlayer, twitch, walkPhase, seed }) {
      const t = timeSec + seed;
      const isStalk = state === 'stalk';
      const isWindup = state === 'windup';
      const isChase = state === 'chase';
      const isFlee = state === 'flee';
      const isLunge = state === 'lunge';
      const isAttack = state === 'attack';
      const isStun = state === 'stunned';
      const isGalloping = isChase || isFlee;
      const closeness = Math.max(0, 1 - distToPlayer / 9.5);

      const lerpFast = Math.min(1, dtSec * 8.5);
      const lerpMed = Math.min(1, dtSec * 6.5);
      stalkBlend = THREE.MathUtils.lerp(stalkBlend, isStalk ? 1 : 0, lerpMed);
      windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, lerpFast);
      gallopBlend = THREE.MathUtils.lerp(gallopBlend, isGalloping ? 1 : 0, lerpFast);
      lungeBlend = THREE.MathUtils.lerp(lungeBlend, isLunge ? 1 : 0, Math.min(1, dtSec * 11.0));
      attackBlend = THREE.MathUtils.lerp(attackBlend, isAttack ? 1 : 0, Math.min(1, dtSec * 12.0));
      stunBlend = THREE.MathUtils.lerp(stunBlend, isStun ? 1 : 0, lerpFast);

      const move = THREE.MathUtils.clamp(speed / 4.2, 0, 1);

      const specialSum = windupBlend + gallopBlend + lungeBlend + attackBlend + stunBlend;
      const invNorm = specialSum > 1 ? 1 / specialSum : 1;
      const windW = windupBlend * invNorm;
      const gallW = gallopBlend * invNorm;
      const lungW = lungeBlend * invNorm;
      const attW = attackBlend * invNorm;
      const stunW = stunBlend * invNorm;
      const baseW = Math.max(0, 1 - specialSum);
      const quadWeight = Math.max(0, 1 - attW * 0.88 - stunW * 0.65);

      const prowlPh = walkPhase * 0.86;
      const sP = Math.sin(prowlPh);
      const cP = Math.cos(prowlPh);
      gallopPhase += dtSec * (7.5 + THREE.MathUtils.clamp(speed, 0, 12) * 0.58);
      const sG = Math.sin(gallopPhase);
      const cG = Math.cos(gallopPhase);

      const pantFreq = 3.2 + stalkBlend * 1.8 + windW * 5.2 + gallW * 4.2 + closeness * 2.4;
      const breathe = Math.sin(t * pantFreq);
      const spasm = (twitch + windW * 0.22) * Math.sin(t * 52) * 0.16;

      const teaseFreq = 2.6 + stalkBlend * 0.8;
      const idleWave = Math.sin(t * teaseFreq);
      const idleBounce = Math.sin(t * teaseFreq * 2.0) * (0.018 + stalkBlend * 0.014) * (1 - gallW);
      const pounceWiggle = Math.sin(t * 13.5);
      const pounceBounce = Math.sin(t * 27.0) * 0.022 * windW;
      const moveWeight = THREE.MathUtils.clamp(move, 0, 1);
      const prowlHipWave = THREE.MathUtils.lerp(idleWave * (0.75 + stalkBlend * 0.25), sP, moveWeight);
      const hipWave = THREE.MathUtils.clamp(
        prowlHipWave * (1 - gallW * 0.85) * (1 - windW) + pounceWiggle * windW,
        -1,
        1,
      );

      const hipsDy =
        -0.60 * baseW +
        -0.56 * windW +
        (-0.54 + Math.max(0, sG) * 0.14) * gallW +
        -0.36 * lungW +
        -0.37 * attW +
        -0.46 * stunW +
        idleBounce * baseW +
        pounceBounce +
        Math.abs(sP) * 0.016 * moveWeight * baseW;

      const hipsDz =
        -0.18 * baseW +
        -0.26 * windW +
        -0.16 * gallW +
        0.10 * lungW +
        -0.08 * attW +
        -0.16 * stunW;

      const hipsDx =
        hipWave * (0.068 + stalkBlend * 0.022 + windW * 0.028) * quadWeight;

      setHipsOffsetMeters(hipsDx, hipsDy, hipsDz);

      const hipsPitch =
        1.88 * baseW +
        (2.30 + Math.cos(t * 13.5) * 0.05) * windW +
        (1.78 + cG * 0.16) * gallW +
        1.44 * lungW +
        (0.72 + Math.sin(t * 7.5) * 0.08) * attW +
        0.96 * stunW;

      const hipsYaw =
        -hipWave * (0.085 + windW * 0.05) * quadWeight +
        attW * Math.sin(t * 14.0) * 0.24;
      const hipsRoll =
        -hipWave * (0.045 + windW * 0.03) * quadWeight +
        stunW * Math.sin(t * 22.0) * 0.12;

      setModelRot(hips, hipsPitch, hipsYaw, hipsRoll);

      const spineArch =
        -0.20 -
        stalkBlend * 0.02 -
        windW * 0.05 +
        sG * 0.22 * gallW +
        breathe * (0.026 + windW * 0.03);
      const chestArch =
        -0.14 -
        stalkBlend * 0.02 -
        windW * 0.05 +
        sG * 0.16 * gallW +
        attW * 0.06 +
        breathe * (0.03 + windW * 0.032);

      const attackTwist = attW * Math.sin(t * 15.5) * 0.42;
      setModelRot(
        spine,
        spineArch,
        -hipsYaw * 0.55 * quadWeight + attackTwist * 0.48,
        -hipsRoll * 1.4 * quadWeight,
      );
      setModelRot(
        chest,
        chestArch,
        -hipsYaw * 0.45 * quadWeight + attackTwist,
        -hipsRoll * 1.1 * quadWeight + spasm * 0.18,
      );

      const neckPitch =
        -0.78 * baseW +
        -0.98 * windW +
        (-0.72 - sG * 0.18) * gallW +
        -0.60 * lungW +
        -0.24 * attW +
        -0.42 * stunW;
      const headPitch =
        -0.84 * baseW +
        -1.06 * windW +
        (-0.72 - sG * 0.14) * gallW +
        -0.52 * lungW +
        (-0.20 + Math.sin(t * 15.5) * 0.18) * attW +
        -0.16 * stunW +
        breathe * 0.05;

      const playfulCock =
        Math.sin(t * (1.45 + stalkBlend * 0.45)) * (0.38 + stalkBlend * 0.18) * (1 - gallW * 0.65) +
        Math.sin(t * 4.4) * 0.32 * windW +
        0.18 * stalkBlend;
      const flirtYaw =
        Math.sin(t * 1.15) * (0.30 * (1 - gallW) + 0.16 * stalkBlend) +
        Math.sin(t * 7.0) * 0.16 * windW +
        (isStun ? Math.sin(t * 24.0) * 0.34 : 0) +
        spasm * 0.35;

      setModelRot(neck, neckPitch, flirtYaw * 0.46, playfulCock * 0.45 + spasm * 0.25);
      setModelRot(head, headPitch, flirtYaw * 0.54 + spasm * 0.3, playfulCock * 0.72 + spasm * 0.55);

      const earFlatten = Math.min(1, gallW * 0.55 + lungW * 0.62 + attW * 0.35 + stunW * 0.72);
      const earPerk = -0.20 * (1 - earFlatten) + earFlatten * 0.50;
      const earFlickL =
        Math.sin(t * 3.1) * 0.12 +
        Math.max(0, Math.sin(t * 6.2)) * 0.20 * stalkBlend +
        Math.sin(t * 14.0) * 0.16 * windW +
        spasm * 0.5;
      const earFlickR =
        Math.sin(t * 3.1 + 1.5) * 0.12 +
        Math.max(0, Math.sin(t * 6.8 + 2.0)) * 0.20 * stalkBlend -
        Math.sin(t * 14.0) * 0.16 * windW -
        spasm * 0.45;
      setModelRot(earL1, earPerk, 0.10 * (stalkBlend + windW), -0.10 * earFlatten + earFlickL);
      setModelRot(earL2, earPerk * 0.45, 0, earFlickL * 0.75);
      setModelRot(earL3, earPerk * 0.3, 0, earFlickL * 0.55);
      setModelRot(earR1, earPerk, -0.10 * (stalkBlend + windW), 0.10 * earFlatten + earFlickR);
      setModelRot(earR2, earPerk * 0.45, 0, earFlickR * 0.75);
      setModelRot(earR3, earPerk * 0.3, 0, earFlickR * 0.55);

      const tongueAct = 0.38 + stalkBlend * 0.55 + windW * 0.90 + attW * 0.85 + closeness * 0.50;
      const pantPulse = (0.5 + 0.5 * breathe) * tongueAct;
      const tongueWag = Math.sin(t * (5.8 + windW * 3.2)) * (0.18 + 0.16 * (stalkBlend + windW));
      setModelRot(tongue1, 0.22 + pantPulse * 0.26, tongueWag, 0);
      setModelRot(tongue2, 0.18 + pantPulse * 0.32, tongueWag * 1.25, 0);
      setModelRot(tongue3, 0.14 + pantPulse * 0.34, tongueWag * 1.45, 0);

      const prowlArmL = -sP * 0.38 * move;
      const prowlArmR = sP * 0.38 * move;
      const prowlLiftL = Math.max(0, cP) * 0.32 * move;
      const prowlLiftR = Math.max(0, -cP) * 0.32 * move;

      const kneadCycle = t * (windW > 0.3 ? 7.0 : 2.6);
      const kneadL = Math.max(0, Math.sin(kneadCycle)) * (0.20 * windW + 0.14 * stalkBlend * (1 - move));
      const kneadR = Math.max(0, Math.sin(kneadCycle + Math.PI)) * (0.20 * windW + 0.14 * stalkBlend * (1 - move));

      const fGallopL = Math.sin(gallopPhase + 0.24);
      const fGallopR = Math.sin(gallopPhase - 0.24);
      const fGallopBendL = Math.max(0, -Math.cos(gallopPhase + 0.24)) * 0.52;
      const fGallopBendR = Math.max(0, -Math.cos(gallopPhase - 0.24)) * 0.52;

      const swipeWave = Math.sin(t * 16.0);
      const swipeL = -1.32 + swipeWave * 0.96;
      const swipeR = -1.32 - swipeWave * 0.96;

      const baseArmPitch =
        -1.78 * baseW +
        -2.36 * windW +
        -1.76 * gallW +
        -2.42 * lungW +
        -1.35 * attW +
        -1.15 * stunW;

      const armPitchL =
        baseArmPitch +
        (prowlArmL - kneadL) * (baseW + windW) -
        fGallopL * 0.58 * gallW +
        (swipeL - baseArmPitch) * attW;
      const armPitchR =
        baseArmPitch +
        (prowlArmR - kneadR) * (baseW + windW) -
        fGallopR * 0.58 * gallW +
        (swipeR - baseArmPitch) * attW;

      const armRollMag =
        1.32 * baseW +
        1.14 * windW +
        1.28 * gallW +
        1.14 * lungW +
        0.96 * attW +
        1.08 * stunW;

      const elbowBendL =
        (0.20 + prowlLiftL + kneadL * 1.4) * baseW +
        (0.36 + kneadL * 1.2) * windW +
        (0.24 + fGallopBendL) * gallW +
        0.30 * lungW +
        (0.68 + Math.max(0, swipeWave) * 0.38) * attW +
        0.78 * stunW;
      const elbowBendR =
        (0.20 + prowlLiftR + kneadR * 1.4) * baseW +
        (0.36 + kneadR * 1.2) * windW +
        (0.24 + fGallopBendR) * gallW +
        0.30 * lungW +
        (0.68 + Math.max(0, -swipeWave) * 0.38) * attW +
        0.78 * stunW;

      const wristPlantL =
        (0.78 - prowlLiftL * 0.65 - kneadL * 1.1) * baseW +
        (0.54 - kneadL * 0.8) * windW +
        0.64 * gallW +
        0.16 * lungW +
        0.18 * attW +
        0.24 * stunW;
      const wristPlantR =
        (0.78 - prowlLiftR * 0.65 - kneadR * 1.1) * baseW +
        (0.54 - kneadR * 0.8) * windW +
        0.64 * gallW +
        0.16 * lungW +
        0.18 * attW +
        0.24 * stunW;

      const shFlare = 0.04 + windW * 0.03 + stalkBlend * 0.02;
      setModelRot(shL, breathe * 0.025, 0, shFlare);
      setModelRot(shR, breathe * 0.025, 0, -shFlare);

      setModelRot(armL, armPitchL, 0.06 * baseW + attW * (0.30 + swipeWave * 0.28), -armRollMag);
      setModelRot(foreL, 0, -elbowBendL, 0);
      setModelRot(handL, 0, -wristPlantL, 0);

      setModelRot(armR, armPitchR, -0.06 * baseW - attW * (0.30 - swipeWave * 0.28), armRollMag);
      setModelRot(foreR, 0, elbowBendR, 0);
      setModelRot(handR, 0, wristPlantR, 0);

      const clawCurl = 0.22 + windW * 0.32 + lungW * 0.48 + attW * 0.62;
      for (let i = 0; i < fingersL.length; i++) {
        setModelRot(fingersL[i], 0, -clawCurl - i * 0.04, 0);
      }
      for (let i = 0; i < fingersR.length; i++) {
        setModelRot(fingersR[i], 0, clawCurl + i * 0.04, 0);
      }

      const prowlLegL = sP * 0.26 * moveWeight;
      const prowlLegR = -sP * 0.26 * moveWeight;
      const prowlLegLiftL = Math.max(0, -cP) * 0.34 * moveWeight;
      const prowlLegLiftR = Math.max(0, cP) * 0.34 * moveWeight;
      const legFwdL = Math.max(0, -sP) * moveWeight;
      const legFwdR = Math.max(0, sP) * moveWeight;

      const hGallopL = Math.sin(gallopPhase + Math.PI + 0.24);
      const hGallopR = Math.sin(gallopPhase + Math.PI - 0.24);

      const baseThigh =
        -1.96 * baseW +
        -2.20 * windW +
        -1.82 * gallW +
        -1.08 * lungW +
        -1.38 * attW +
        -1.56 * stunW;

      const baseCalf =
        1.36 * baseW +
        1.04 * windW +
        1.18 * gallW +
        0.55 * lungW +
        1.32 * attW +
        1.42 * stunW;

      const baseFoot =
        -0.44 * baseW +
        -0.40 * windW +
        -0.38 * gallW +
        -0.25 * lungW +
        -0.54 * attW +
        -0.50 * stunW;

      const baseToe =
        -0.20 * baseW +
        -0.24 * windW +
        -0.18 * gallW +
        0.20 * lungW +
        -0.05 * attW +
        -0.15 * stunW;

      const legSpread = 0.28 * baseW + 0.36 * windW + 0.26 * gallW + 0.26 * lungW + 0.30 * attW + 0.26 * stunW;
      const legTurnOut = 0.15 * baseW + 0.20 * windW + 0.14 * gallW + 0.18 * attW + 0.14 * stunW;

      setModelRot(
        thighL,
        baseThigh + (prowlLegL - prowlLegLiftL * 0.52) * baseW - hGallopL * 0.52 * gallW,
        legTurnOut,
        legSpread,
      );
      setModelRot(
        calfL,
        baseCalf + (legFwdL * 0.32 + prowlLegLiftL) * baseW + Math.max(0, -hGallopL) * 0.50 * gallW,
        0,
        0,
      );
      setModelRot(footL, baseFoot, 0, 0);
      setModelRot(toeL, baseToe, 0, 0);

      setModelRot(
        thighR,
        baseThigh + (prowlLegR - prowlLegLiftR * 0.52) * baseW - hGallopR * 0.52 * gallW,
        -legTurnOut,
        -legSpread,
      );
      setModelRot(
        calfR,
        baseCalf + (legFwdR * 0.32 + prowlLegLiftR) * baseW + Math.max(0, -hGallopR) * 0.50 * gallW,
        0,
        0,
      );
      setModelRot(footR, baseFoot, 0, 0);
      setModelRot(toeR, baseToe, 0, 0);

      const tailBasePitch =
        -1.02 * baseW +
        -1.32 * windW +
        -1.28 * gallW +
        -1.60 * lungW +
        -1.05 * attW +
        -1.45 * stunW;

      const tailFreq = 3.6 + stalkBlend * 1.4 + windW * 9.2 + gallW * 4.8 + attW * 5.6;
      const tailAmp = 0.30 + stalkBlend * 0.16 + windW * 0.26 + attW * 0.16 - lungW * 0.16;
      tailSegPitches[0] = tailBasePitch;
      tailSegPitches[1] = 0.20 - gallW * 0.22;

      for (let i = 0; i < tail.length; i++) {
        const phase = t * tailFreq - i * 0.56;
        const amp = tailAmp * (0.88 + i * 0.20);
        const pitchRipple = Math.cos(phase * 0.85) * (0.05 + i * 0.02);
        setModelRot(tail[i], (tailSegPitches[i] ?? -0.18) + pitchRipple, Math.sin(phase) * amp, 0);
      }

      const hairLag = -0.12 - gallW * 0.36 - lungW * 0.45 + windW * 0.20;
      const hairSway = Math.sin(t * 3.0) * 0.10 + playfulCock * 0.26 + hipWave * 0.14;
      for (let i = 0; i < hairBack.length; i++) {
        setModelRot(
          hairBack[i],
          hairLag * (0.45 + i * 0.14) + sG * 0.08 * gallW,
          0,
          hairSway * (0.38 + i * 0.18),
        );
      }
      setModelRot(hairSideL, 0.14 + windW * 0.22, 0, hairSway * 0.45);
      setModelRot(hairSideR, 0.14 + windW * 0.22, 0, hairSway * 0.45);
      setModelRot(hairAhoge, breathe * 0.16 + windW * 0.26, 0, Math.sin(t * 4.6) * 0.22);

      setModelRot(
        phyButt,
        -breathe * 0.05 - Math.sin(t * 28.0) * 0.08 * windW,
        hipWave * 0.14,
        -hipWave * (0.14 + windW * 0.14),
      );
    },

    onDeath({ progress, timeSec, fallDir }) {
      const drop = Math.min(1, progress * 1.35);
      const ease = drop * (2 - drop);
      const flutter = Math.sin(timeSec * 14.0) * (1 - progress * 0.75);

      setHipsOffsetMeters(fallDir * 0.10 * ease, -0.68 - 0.22 * ease, -0.16 * (1 - ease));
      setModelRot(hips, 1.86 * (1 - ease * 0.92) - 0.18 * ease, fallDir * 0.35 * ease, fallDir * 0.58 * ease);
      setModelRot(spine, -0.18 - 0.22 * ease, -fallDir * 0.20 * ease, fallDir * 0.22 * ease);
      setModelRot(chest, -0.14 - 0.18 * ease, -fallDir * 0.24 * ease, fallDir * 0.16 * ease);

      setModelRot(neck, -0.55 * (1 - ease) - 0.32 * ease, fallDir * 0.38 * ease, fallDir * 0.42 * ease);
      setModelRot(head, -0.55 * (1 - ease) - 0.24 * ease, fallDir * 0.46 * ease, fallDir * 0.68 * ease);
      setModelRot(tongue1, 0.42 * ease + flutter * 0.08, fallDir * 0.28 * ease, 0);
      setModelRot(tongue2, 0.48 * ease + flutter * 0.10, fallDir * 0.34 * ease, 0);
      setModelRot(tongue3, 0.52 * ease + flutter * 0.12, fallDir * 0.38 * ease, 0);

      setModelRot(shL, 0, 0, 0.10 * ease);
      setModelRot(shR, 0, 0, -0.10 * ease);
      setModelRot(armL, -1.82 * (1 - ease) - 2.35 * ease + flutter * 0.10, 0.28 * ease, -0.42 - 0.84 * (1 - ease));
      setModelRot(foreL, 0, -0.35 - 0.42 * ease, 0);
      setModelRot(handL, 0, -0.25, 0);
      setModelRot(armR, -1.82 * (1 - ease) - 1.95 * ease - flutter * 0.10, -0.28 * ease, 0.42 + 0.84 * (1 - ease));
      setModelRot(foreR, 0, 0.35 + 0.48 * ease, 0);
      setModelRot(handR, 0, 0.25, 0);

      setModelRot(thighL, -1.78 * (1 - ease) - 0.92 * ease, 0.34 * ease, 0.34 + 0.36 * ease);
      setModelRot(calfL, 1.28 * (1 - ease) + 1.05 * ease, 0, 0);
      setModelRot(footL, -0.30, 0, 0);
      setModelRot(thighR, -1.78 * (1 - ease) - 0.74 * ease, -0.34 * ease, -0.34 - 0.32 * ease);
      setModelRot(calfR, 1.28 * (1 - ease) + 0.88 * ease, 0, 0);
      setModelRot(footR, -0.30, 0, 0);

      setModelRot(earL1, 0.52 * ease, 0, -0.38 * ease + flutter * 0.12);
      setModelRot(earR1, 0.52 * ease, 0, 0.38 * ease - flutter * 0.12);
      for (let i = 0; i < tail.length; i++) {
        setModelRot(
          tail[i],
          -0.65 * (1 - ease) - 0.12 * ease,
          Math.sin(timeSec * 5.2 - i * 0.6) * (0.28 * (1 - progress * 0.65)) + fallDir * 0.25 * ease,
          0,
        );
      }
      setModelRot(phyButt, 0, 0, fallDir * 0.14 * ease);
    },
  };
}
