import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltfCache, normalizeModelToHeight, stylizePS1Model } from './assetCache.js';
import { captureWorldBone, setModelRot, type WorldBone } from './entityBoneDrivers.js';
import type { EntityDeathContext, EntityRig } from './entityRigs.js';
import {
  ensureActionAlive,
  isAggressiveEntityState,
  sanitizeSkeletonClips,
} from './entityRigHelpers.js';

export interface BoneRest {
  obj: THREE.Object3D;
  baseRot: THREE.Euler;
  basePos: THREE.Vector3;
}

export function captureBoneRests(
  model: THREE.Object3D,
  names: readonly string[],
): Record<string, BoneRest> {
  const out: Record<string, BoneRest> = {};
  for (const name of names) {
    const obj = model.getObjectByName(name);
    if (obj) {
      out[name] = {
        obj,
        baseRot: obj.rotation.clone(),
        basePos: obj.position.clone(),
      };
    }
  }
  return out;
}

/**
 * 1. THE LOCUST (Doctor Nowhere — monster_locust.glb — 32 ossos):
 * - Vivo: emboscada agachada respirando pesado + desdobramento explosivo para 3.1m,
 *   passada bípede pesada com torção de ombros, golpes alternados dos braços-foice e mandíbula estalando!
 * - Morte Única (2.9s — "Encolhimento Insetoide / Death-Curl"):
 *   Empina-se rugindo com mandíbula escancarada e foices ao alto, joelhos cedem,
 *   tomba para frente enrolando braços e pernas sobre o tórax como um inseto morto e resseca em cinzas!
 */
export function createTheLocustRig(): EntityRig {
  const sfGltf = gltfCache.get('monster_locust');
  if (!sfGltf) return { root: new THREE.Group(), update() {} };

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const model = SkeletonUtils.clone(sfGltf.scene);
  model.traverse((obj) => {
    const low = obj.name.toLowerCase();
    if (low.includes('collision')) {
      obj.visible = false;
      return;
    }
    if ((obj as THREE.Mesh).isMesh) {
      const mesh = obj as THREE.Mesh;
      mesh.frustumCulled = false;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      if (mats.some((m) => m && m.name === 'material_0')) {
        obj.visible = false;
      }
    }
  });
  stylizePS1Model(model, {
    emissiveColor: 0x1e1822,
    emissiveIntensity: 0.24,
  });

  model.updateMatrixWorld(true);
  model.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      (obj as THREE.SkinnedMesh).skeleton?.update();
    }
  });
  const box = new THREE.Box3();
  model.traverse((obj) => {
    if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
    box.expandByObject(obj);
  });
  const sz = new THREE.Vector3();
  box.getSize(sz);
  model.scale.multiplyScalar(3.08 / Math.max(0.001, sz.y));
  model.updateMatrixWorld(true);
  model.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      (obj as THREE.SkinnedMesh).skeleton?.update();
    }
  });
  const sBox = new THREE.Box3();
  model.traverse((obj) => {
    if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
    sBox.expandByObject(obj);
  });
  const ctr = new THREE.Vector3();
  sBox.getCenter(ctr);
  model.position.x -= ctr.x;
  model.position.z -= ctr.z;
  model.position.y -= sBox.min.y;
  pivot.add(model);

  // Usa o clipe real embutido (`locust_metarig|locust_metarigAction`, 22 canais!) sanitizado contra root-motion!
  let mixer: THREE.AnimationMixer | null = null;
  let mainAction: THREE.AnimationAction | null = null;
  if (sfGltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    const sanitized = sanitizeSkeletonClips(model, pivot, sfGltf.animations, undefined, sfGltf.animations[0]);
    const clip = sanitized.get(sfGltf.animations[0]) ?? sfGltf.animations[0];
    mainAction = mixer.clipAction(clip);
    mainAction.setLoop(THREE.LoopRepeat, Infinity);
    mainAction.reset().setEffectiveWeight(1).play();
    mixer.update(0.05);
  }

  const seed = Math.random() * 25;
  let uncoilBlend = 0;
  let slamBurstDone = false;

  return {
    root,
    deathDuration: 2.9,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isLunge = state === 'lunge';
      const isAttack = state === 'attack';
      const isFlee = state === 'flee';
      const stunned = state === 'stunned';
      const closeness = Math.max(0, 1 - distToPlayer / 7.2);
      const t = timeSec + seed;
      const clampedDt = Math.min(0.08, Math.max(0.001, dtSec));

      uncoilBlend = THREE.MathUtils.lerp(
        uncoilBlend,
        chasing || isFlee ? 1.0 : 0.0,
        Math.min(1, clampedDt * (chasing ? 6.2 : 2.8)),
      );

      if (stunned) {
        pivot.position.y = -0.18;
        pivot.rotation.z = Math.sin(timeSec * 22) * 0.14;
        pivot.rotation.x = -0.2;
        if (mixer && mainAction) {
          ensureActionAlive(mainAction, 0.25);
          mixer.update(clampedDt * 0.25);
        }
        return;
      }

      if (mixer && mainAction) {
        const animSpeed = isAttack
          ? 2.0
          : isLunge
            ? 1.85
            : isWindup
              ? 0.55
              : chasing || isFlee
                ? 1.45 + closeness * 0.3
                : speed > 0.35
                  ? THREE.MathUtils.clamp(speed / 2.8, 0.75, 1.25)
                  : 0.42;
        ensureActionAlive(mainAction, animSpeed);
        mixer.update(clampedDt * animSpeed);
      }

      const crouchDrop = (1 - uncoilBlend) * -0.18 + (isWindup ? 0.14 : 0);
      pivot.position.y = crouchDrop;
      pivot.rotation.z = isWindup ? Math.sin(t * 28) * 0.06 : 0;
      pivot.rotation.x = isWindup
        ? -0.14
        : isLunge
          ? 0.22
          : isAttack
            ? 0.18
            : THREE.MathUtils.lerp(0.04, 0.1 + closeness * 0.08, uncoilBlend);
    },
    updateDeath(dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (mixer && mainAction) {
        mixer.update(Math.min(0.08, dtSec) * Math.max(0.05, 0.6 * (1 - p)));
      }
      if (p < 0.3) {
        const r = p / 0.3;
        const ease = 1 - Math.pow(1 - r, 2);
        const tremor = Math.sin(timeSec * 36) * 0.1;
        pivot.position.y = ease * 0.18;
        pivot.rotation.x = -ease * 0.35;
        pivot.rotation.z = tremor * 0.5;
      } else {
        const c = Math.min(1, (p - 0.3) / 0.42);
        const fallEase = c * c * (3 - 2 * c);
        if (c > 0.62 && !slamBurstDone) {
          slamBurstDone = true;
          ctx.spawnBlood(ctx.x, 0.35, ctx.z, 12, true);
          ctx.spawnPool(ctx.x, ctx.z, 1.8);
        }
        const dyingTwitch = Math.sin(timeSec * 24) * Math.max(0, 1 - p) * 0.12;
        pivot.position.y = THREE.MathUtils.lerp(0.18, 0.14, fallEase);
        pivot.rotation.x = THREE.MathUtils.lerp(-0.35, 1.48, fallEase);
        pivot.rotation.z = ctx.fallDir * fallEase * 0.45 + dyingTwitch * 0.25;

        if (p > 0.72) {
          const shrink = (p - 0.72) / 0.28;
          pivot.scale.set(1 - shrink * 0.65, 1 - shrink * 0.75, 1 - shrink * 0.65);
        }
      }
    },
  };
}

/**
 * 2. THE BOILED ONE (Doctor Nowhere / Phen-228 — monster_boiled.glb, 16 ossos):
 * - Vivo: coluna ondulante hipnótica, espasmos VHS no pescoço/cabeça, braço estendendo
 *   com dedos (Finger1..3) abrindo e fechando em sintonia psíquica.
 * - Morte Única (3.0s — "Sobrecarga de Transmissão & Derretimento em Espiral"):
 *   Levita em arco tenso com a cabeça chicoteando em curto-circuito CRT, depois a coluna
 *   enrola em saca-rolha colapsando verticalmente como cera derretida e implode numa brasa rubra!
 */
export function createBoiledOneRig(): EntityRig {
  const sfGltf = gltfCache.get('monster_boiled');
  if (!sfGltf) return { root: new THREE.Group(), update() {} };

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const model = SkeletonUtils.clone(sfGltf.scene);
  stylizePS1Model(model, {
    emissiveColor: 0x3b0707,
    emissiveIntensity: 0.3,
  });
  normalizeModelToHeight(model, 3.18);
  pivot.add(model);
  pivot.updateMatrixWorld(true);
  const pivotInv = pivot.getWorldQuaternion(new THREE.Quaternion()).invert();

  const wb = (name: string): WorldBone | null => captureWorldBone(model.getObjectByName(name) || null, pivotInv);
  const spineBones = ['Body_01', 'Body1_02', 'Body2_03', 'Body3_04', 'Body4_05', 'Body5_06'].map(wb);
  const neckBone = wb('Neck_07');
  const headBone = wb('Head_08');
  const armBone = wb('Arm_09');
  const elbowBone = wb('Elbow_010');
  const handBone = wb('Hand_011');
  const fingerBones = ['Finger1_014', 'Finger2_012', 'Finger3_013'].map(wb);

  const seed = Math.random() * 20;
  let reachBlend = 0;
  let implodeBurstDone = false;

  return {
    root,
    deathDuration: 3.0,
    update(dtSec, timeSec, state, _speed, distToPlayer = 99) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 22) * 0.14;
        setModelRot(headBone, -0.32, 0, Math.sin(timeSec * 28) * 0.28);
        return;
      }
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack' || state === 'lunge';
      const closeness = Math.max(0, 1 - distToPlayer / 13.0);
      reachBlend = THREE.MathUtils.lerp(reachBlend, chasing ? 1 : 0, Math.min(1, dtSec * 4.5));
      const t = timeSec + seed;

      const glitchSnap =
        isWindup || isAttack
          ? Math.sin(t * 28) * 0.24
          : Math.sin(t * 13) * Math.cos(t * 7) > 0.84
            ? Math.sin(t * 36) * 0.2
            : 0;

      pivot.position.y = Math.sin(t * (isWindup ? 3.0 : 1.7)) * 0.08 + closeness * 0.14 + (isWindup ? 0.18 : 0);
      pivot.rotation.z = Math.sin(t * 1.35) * 0.035;
      pivot.rotation.x = isAttack ? 0.16 : isWindup ? -0.1 : 0;
      const loom = 1.0 + (closeness * 0.06 + (isWindup ? 0.08 : 0)) * Math.sin(t * 4.6) + (isWindup ? 0.05 : 0);
      pivot.scale.set(1.0, loom, 1.0);

      for (let idx = 0; idx < spineBones.length; idx++) {
        const amp = (0.04 + reachBlend * 0.045) * (1 + idx * 0.12);
        setModelRot(
          spineBones[idx],
          Math.cos(t * 1.9 - idx * 0.42) * 0.032 + reachBlend * 0.028,
          0,
          Math.sin(t * (1.8 + reachBlend * 1.8) - idx * 0.52) * amp,
        );
      }

      setModelRot(neckBone, closeness * 0.15, 0, Math.sin(t * 1.9) * 0.12);
      setModelRot(headBone, Math.sin(t * 2.6) * 0.07, Math.sin(t * 1.5) * 0.16, Math.sin(t * 2.1) * 0.16 + glitchSnap);

      setModelRot(
        armBone,
        -(reachBlend * (0.42 + closeness * 0.48) + (isAttack ? 0.45 + Math.sin(t * 14) * 0.22 : 0) + Math.sin(t * 3.2) * 0.12),
        0,
        Math.cos(t * 2.6) * (0.08 + reachBlend * 0.12),
      );
      setModelRot(elbowBone, -reachBlend * (0.24 + closeness * 0.2), 0, Math.sin(t * 4.2) * (0.08 + reachBlend * 0.18));
      setModelRot(handBone, Math.cos(t * 4.2) * 0.18, 0, Math.sin(t * 5.6) * 0.22);

      for (let idx = 0; idx < fingerBones.length; idx++) {
        const grasp = Math.sin(t * (chasing ? 8.5 : 3.0) + idx * 0.9) * (0.22 + reachBlend * 0.4);
        setModelRot(fingerBones[idx], grasp + closeness * 0.28, 0, 0);
      }
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.36) {
        const r = p / 0.36;
        const ease = 1 - Math.pow(1 - r, 2);
        pivot.position.y = ease * 0.38 + Math.sin(timeSec * 32) * 0.035;
        pivot.scale.set(1 - ease * 0.08, 1 + ease * 0.15, 1 - ease * 0.08);
        for (let idx = 0; idx < spineBones.length; idx++) {
          setModelRot(spineBones[idx], -ease * (0.08 + idx * 0.022), 0, Math.sin(timeSec * 28 + idx) * 0.1);
        }
        setModelRot(headBone, -0.4 * ease, 0, Math.sin(timeSec * 42) * 0.45);
        setModelRot(armBone, -0.95 * ease, 0, Math.sin(timeSec * 24) * 0.18);
      } else {
        const m = Math.min(1, (p - 0.36) / 0.64);
        const meltEase = m * m;
        pivot.position.y = THREE.MathUtils.lerp(0.38, -0.08, Math.min(1, m * 1.4));
        pivot.rotation.y += 0.035 * (1 - m * 0.5) * ctx.fallDir;

        for (let idx = 0; idx < spineBones.length; idx++) {
          setModelRot(
            spineBones[idx],
            m * (0.28 + idx * 0.06),
            m * (0.45 + idx * 0.2) * ctx.fallDir,
            (idx % 2 === 0 ? 1 : -1) * m * 0.28,
          );
        }
        setModelRot(headBone, 0.72 * m, 0, 0.62 * m * ctx.fallDir);
        setModelRot(armBone, -(1 - m) * 0.8 + m * 0.45, 0, 0);

        const sy = Math.max(0.06, 1.12 * (1 - meltEase * 0.92));
        const sxz = m < 0.6 ? 1 + m * 0.32 : Math.max(0.05, 1.19 * (1 - (m - 0.6) / 0.4));
        pivot.scale.set(sxz, sy, sxz);

        if (m > 0.75 && !implodeBurstDone) {
          implodeBurstDone = true;
          ctx.spawnAsh(ctx.x, 0.5, ctx.z, 1.0, 16);
          ctx.spawnBlood(ctx.x, 0.4, ctx.z, 10, true);
        }
      }
    },
  };
}

/**
 * 3. くねくね (KUNEKUNE — Lenda Urbana Japonesa — monster_kunekune.glb):
 * - Vivo: contorção hipnótica em figura-8 no campo de trigo que acelera em chicoteamento furioso!
 * - Morte Única (2.75s — "Chicote de Alta Voltagem, Nó Apertado e Papel Desfeito"):
 *   Entra em chicoteamento frenético fora de fase, depois enrosca-se num nó espiralado caindo
 *   mole no chão e achata como papel molhado desfazendo-se em farrapos!
 */
export function createKunekuneRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const gltf = gltfCache.get('monster_kunekune');
  const spineSegs: THREE.Object3D[] = [];
  const armsL: THREE.Object3D[] = [];
  const armsR: THREE.Object3D[] = [];
  let head: THREE.Object3D | null = null;

  if (gltf) {
    const model = gltf.scene.clone(true);
    stylizePS1Model(model, {
      emissiveColor: 0x454e48,
      emissiveIntensity: 0.42,
    });
    normalizeModelToHeight(model, 3.35);
    pivot.add(model);

    for (let i = 0; i < 6; i++) {
      const s = model.getObjectByName(`Seg${i}`);
      if (s) spineSegs.push(s);
    }
    for (let i = 0; i < 3; i++) {
      const al = model.getObjectByName(`ArmL${i}`);
      const ar = model.getObjectByName(`ArmR${i}`);
      if (al) armsL.push(al);
      if (ar) armsR.push(ar);
    }
    head = model.getObjectByName('Head') || null;
  }

  let phaseAcc = Math.random() * 20;
  let rageBlend = 0;

  return {
    root,
    deathDuration: 2.75,
    update(dtSec, timeSec, state, _speed, distToPlayer = 99) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.24;
        spineSegs.forEach((seg, idx) => {
          seg.rotation.z = Math.sin(timeSec * 30 + idx) * 0.45;
        });
        return;
      }
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack' || state === 'lunge';
      const closeness = Math.max(0, 1 - distToPlayer / 9.5);
      rageBlend = THREE.MathUtils.lerp(rageBlend, chasing ? 1 : 0, Math.min(1, dtSec * 3.8));

      const speedMul = isAttack
        ? 14.5
        : isWindup
          ? 12.0
          : THREE.MathUtils.lerp(2.5, 8.2 + closeness * 2.4, rageBlend);
      phaseAcc += dtSec * speedMul;
      const amp = isAttack
        ? 0.62
        : isWindup
          ? 0.22
          : THREE.MathUtils.lerp(0.28, 0.44 + closeness * 0.12, rageBlend);

      pivot.position.y = Math.sin(phaseAcc * 0.7) * 0.09 * rageBlend;
      pivot.rotation.x = isAttack ? 0.38 : isWindup ? -0.18 : rageBlend * (0.2 + closeness * 0.14);
      const stretchY = 1.0 + (isWindup ? 0.16 : rageBlend * (0.09 + Math.sin(phaseAcc * 1.5) * 0.06));
      pivot.scale.set(1 / Math.sqrt(stretchY), stretchY, 1);

      spineSegs.forEach((seg, idx) => {
        const w1 = Math.sin(phaseAcc - idx * 0.82) * amp;
        const w2 = Math.sin(phaseAcc * 1.73 - idx * 1.2) * (amp * 0.26);
        seg.rotation.z = w1 + w2;
        seg.rotation.x = Math.cos(phaseAcc * 0.72 - idx * 0.62) * (amp * 0.6);
        seg.rotation.y =
          Math.sin(phaseAcc * 0.55 + idx * 0.9) * THREE.MathUtils.lerp(0.26, 0.56, rageBlend);
      });

      if (head) {
        head.rotation.z = Math.sin(phaseAcc - 5.1) * (amp * 1.52);
        head.rotation.x = Math.sin(phaseAcc * 1.35) * (0.26 + rageBlend * 0.24);
        head.rotation.y = Math.cos(phaseAcc * 0.9) * (0.28 + rageBlend * 0.38);
      }

      armsL.forEach((arm, idx) => {
        arm.rotation.z =
          0.25 +
          Math.sin(phaseAcc * 1.22 - idx * 1.08) * THREE.MathUtils.lerp(0.54, 0.92, rageBlend);
        arm.rotation.y = Math.cos(phaseAcc * 0.92 - idx * 0.88) * (0.48 + rageBlend * 0.32);
        arm.rotation.x = rageBlend * (0.38 + closeness * 0.35) + Math.sin(phaseAcc + idx) * 0.26;
      });
      armsR.forEach((arm, idx) => {
        arm.rotation.z =
          -0.25 -
          Math.sin(phaseAcc * 1.22 - idx * 1.08 + 1.4) *
            THREE.MathUtils.lerp(0.54, 0.92, rageBlend);
        arm.rotation.y = -Math.cos(phaseAcc * 0.92 - idx * 0.88 + 1.4) * (0.48 + rageBlend * 0.32);
        arm.rotation.x = rageBlend * (0.38 + closeness * 0.35) + Math.cos(phaseAcc + idx) * 0.26;
      });
    },
    updateDeath(dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.35) {
        // Estágio 1: Chicoteamento hiper-frenético fora de fase (cabo de alta tensão solto!)
        phaseAcc += dtSec * 24;
        const whip = 0.82;
        spineSegs.forEach((seg, idx) => {
          seg.rotation.z = Math.sin(phaseAcc - idx * 1.15) * whip;
          seg.rotation.x = Math.cos(phaseAcc * 1.3 + idx) * 0.52;
          seg.rotation.y = Math.sin(phaseAcc * 0.9 + idx * 1.4) * 0.85;
        });
        armsL.forEach((arm, idx) => {
          arm.rotation.z = Math.sin(phaseAcc * 1.6 + idx * 1.3) * 1.35;
          arm.rotation.x = Math.cos(phaseAcc * 1.4 - idx) * 0.95;
        });
        armsR.forEach((arm, idx) => {
          arm.rotation.z = -Math.sin(phaseAcc * 1.6 + idx * 1.3 + 0.8) * 1.35;
          arm.rotation.x = Math.sin(phaseAcc * 1.4 + idx) * 0.95;
        });
        if (head) {
          head.rotation.z = Math.sin(timeSec * 38) * 1.15;
          head.rotation.y = Math.cos(timeSec * 31) * 0.95;
        }
      } else {
        // Estágio 2 & 3: Enrosca num nó espiralado apertado, tomba mole e achata como papel!
        const k = Math.min(1, (p - 0.35) / 0.65);
        const knotEase = 1 - Math.pow(1 - k, 2.2);
        const residual = Math.sin(timeSec * 16) * Math.max(0, 1 - k * 1.3) * 0.16;

        pivot.position.y = THREE.MathUtils.lerp(0.06, 0.12, knotEase);
        pivot.rotation.x = knotEase * 1.32;
        pivot.rotation.z = ctx.fallDir * knotEase * 0.55;

        spineSegs.forEach((seg, idx) => {
          seg.rotation.z = knotEase * (0.68 + idx * 0.1) * ctx.fallDir + residual;
          seg.rotation.x = knotEase * 0.56;
          seg.rotation.y = knotEase * (0.72 + idx * 0.22) * ctx.fallDir;
        });
        armsL.forEach((arm) => {
          arm.rotation.z = -knotEase * 1.15 + residual;
          arm.rotation.x = knotEase * 0.95;
        });
        armsR.forEach((arm) => {
          arm.rotation.z = knotEase * 1.15 - residual;
          arm.rotation.x = knotEase * 0.95;
        });
        if (head) {
          head.rotation.x = knotEase * 1.1;
          head.rotation.z = ctx.fallDir * knotEase * 0.9;
        }

        // Achata como tira de papel molhado dissolvendo
        const flat = Math.max(0.05, 1 - Math.max(0, (k - 0.4) / 0.6) * 0.92);
        pivot.scale.set(1 + k * 0.25, flat, flat);
      }
    },
  };
}
