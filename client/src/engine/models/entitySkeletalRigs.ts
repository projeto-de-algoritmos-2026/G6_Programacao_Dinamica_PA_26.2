import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { gltfCache, normalizeModelToHeight, stylizePS1Model } from './assetCache.js';
import type { EntityDeathContext, EntityRig } from './entityRigs.js';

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

  const bones = captureBoneRests(model, [
    'spine_01',
    'spine001_02',
    'spine002_03',
    'spine003_04',
    'spine004_05',
    'spine005_06',
    'spine006_07',
    'jaw_08',
    'face_09',
    'shoulderL_010',
    'upper_armL_011',
    'forearmL_012',
    'handL_013',
    'shoulderR_014',
    'upper_armR_015',
    'forearmR_016',
    'handR_017',
    'thighL_020',
    'shinL_021',
    'thighR_022',
    'shinR_023',
  ]);

  const spineChain = [
    'spine001_02',
    'spine002_03',
    'spine003_04',
    'spine004_05',
    'spine005_06',
  ];

  const seed = Math.random() * 25;
  let uncoilBlend = 0;
  let walkPhase = seed;
  let slamBurstDone = false;

  return {
    root,
    deathDuration: 2.9,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      const chasing = state === 'chase';
      const stunned = state === 'stunned';
      const closeness = Math.max(0, 1 - distToPlayer / 7.2);
      const t = timeSec + seed;

      uncoilBlend = THREE.MathUtils.lerp(
        uncoilBlend,
        chasing ? 1.0 : 0.0,
        Math.min(1, dtSec * (chasing ? 6.2 : 2.8)),
      );

      if (stunned) {
        // Recuo defensivo curvado: braços protegem o rosto e mandíbula estala furiosa
        pivot.position.y = -0.22;
        pivot.rotation.z = Math.sin(timeSec * 32) * 0.18;
        pivot.rotation.x = -0.22;
        if (bones.jaw_08) {
          bones.jaw_08.obj.rotation.x = bones.jaw_08.baseRot.x + 0.56 + Math.sin(timeSec * 44) * 0.18;
        }
        if (bones.upper_armL_011 && bones.upper_armR_015) {
          bones.upper_armL_011.obj.rotation.x = bones.upper_armL_011.baseRot.x + 0.65;
          bones.upper_armR_015.obj.rotation.x = bones.upper_armR_015.baseRot.x + 0.65;
          bones.upper_armL_011.obj.rotation.z = bones.upper_armL_011.baseRot.z + 0.65;
          bones.upper_armR_015.obj.rotation.z = bones.upper_armR_015.baseRot.z - 0.65;
        }
        return;
      }

      const effSpeed = Math.max(chasing ? 4.8 : 0.0, speed);
      walkPhase += dtSec * (effSpeed * 1.52);
      const strideSin = Math.sin(walkPhase);
      const strideCos = Math.cos(walkPhase);
      const moveAmt = THREE.MathUtils.clamp(effSpeed / 5.2, 0, 1);

      const crouchDrop = (1 - uncoilBlend) * -0.46;
      const strideBounce = Math.abs(strideSin) * 0.18 * moveAmt;
      pivot.position.y = crouchDrop + strideBounce;
      pivot.rotation.z = strideSin * 0.1 * moveAmt + Math.sin(t * 2.1) * 0.025;
      pivot.rotation.x = THREE.MathUtils.lerp(0.14, 0.22 + closeness * 0.14, uncoilBlend);

      if (bones.spine_01) {
        bones.spine_01.obj.rotation.x =
          bones.spine_01.baseRot.x + (1 - uncoilBlend) * 0.24 + uncoilBlend * 0.15;
        bones.spine_01.obj.rotation.y = bones.spine_01.baseRot.y + strideSin * 0.22 * moveAmt;
        bones.spine_01.obj.rotation.z = bones.spine_01.baseRot.z + strideCos * 0.09 * moveAmt;
      }

      spineChain.forEach((bn, idx) => {
        const b = bones[bn];
        if (!b) return;
        const crouchBend = (1 - uncoilBlend) * (0.14 + idx * 0.022);
        const chaseLunge = uncoilBlend * (0.06 + closeness * 0.06);
        const breathe = Math.sin(t * (chasing ? 6.8 : 2.0) - idx * 0.6) * (chasing ? 0.075 : 0.038);
        const slither = Math.sin(walkPhase - idx * 0.52) * 0.09 * moveAmt;
        b.obj.rotation.x = b.baseRot.x + crouchBend + chaseLunge + breathe;
        b.obj.rotation.z = b.baseRot.z + slither;
      });

      if (bones.spine006_07) {
        const twitch =
          Math.sin(t * 29) * Math.sin(t * 11) > 0.8 ? Math.sin(t * 92) * 0.34 : 0;
        bones.spine006_07.obj.rotation.y =
          bones.spine006_07.baseRot.y +
          (1 - uncoilBlend) * Math.sin(t * 1.4) * 0.52 +
          uncoilBlend * Math.sin(t * 7.5) * 0.12;
        bones.spine006_07.obj.rotation.z = bones.spine006_07.baseRot.z + twitch;
        bones.spine006_07.obj.rotation.x =
          bones.spine006_07.baseRot.x - (1 - uncoilBlend) * 0.36 - uncoilBlend * 0.16;
      }

      if (bones.jaw_08) {
        const chitter = Math.abs(Math.sin(t * (chasing ? 21 : 7.5))) * (chasing ? 0.26 : 0.07);
        const wideOpen = uncoilBlend * (0.26 + closeness * 0.58);
        bones.jaw_08.obj.rotation.x = bones.jaw_08.baseRot.x + wideOpen + chitter;
      }
      if (bones.face_09) {
        const faceTwitch = chasing && Math.sin(t * 37) > 0.84 ? Math.sin(t * 108) * 0.16 : 0;
        bones.face_09.obj.rotation.z = bones.face_09.baseRot.z + faceTwitch;
      }

      const crouchThigh = (1 - uncoilBlend) * -0.6;
      const crouchShin = (1 - uncoilBlend) * 1.08;
      const legSwingL = -strideSin * 0.72 * moveAmt;
      const legSwingR = strideSin * 0.72 * moveAmt;
      const kneeLiftL = Math.max(0, strideCos) * 0.82 * moveAmt;
      const kneeLiftR = Math.max(0, -strideCos) * 0.82 * moveAmt;

      if (bones.thighL_020) bones.thighL_020.obj.rotation.x = bones.thighL_020.baseRot.x + crouchThigh + legSwingL;
      if (bones.shinL_021) bones.shinL_021.obj.rotation.x = bones.shinL_021.baseRot.x + crouchShin + kneeLiftL;
      if (bones.thighR_022) bones.thighR_022.obj.rotation.x = bones.thighR_022.baseRot.x + crouchThigh + legSwingR;
      if (bones.shinR_023) bones.shinR_023.obj.rotation.x = bones.shinR_023.baseRot.x + crouchShin + kneeLiftR;

      // Golpe alternado de foices quando fecha distância!
      const closeSlash = closeness > 0.35 ? Math.sin(t * 13.5) * 0.55 * closeness : 0;
      const slashL = uncoilBlend * (0.68 + closeness * 0.55 + Math.sin(walkPhase + 0.5) * 0.52) + closeSlash;
      const slashR = uncoilBlend * (0.68 + closeness * 0.55 - Math.sin(walkPhase + 0.5) * 0.52) - closeSlash;
      const idleArmTwitchL = (1 - uncoilBlend) * (0.28 + Math.sin(t * 3.4) * 0.08);
      const idleArmTwitchR = (1 - uncoilBlend) * (0.28 + Math.cos(t * 3.1) * 0.08);

      if (bones.shoulderL_010) {
        bones.shoulderL_010.obj.rotation.y = bones.shoulderL_010.baseRot.y - strideSin * 0.16 * moveAmt;
      }
      if (bones.shoulderR_014) {
        bones.shoulderR_014.obj.rotation.y = bones.shoulderR_014.baseRot.y + strideSin * 0.16 * moveAmt;
      }

      if (bones.upper_armL_011) {
        bones.upper_armL_011.obj.rotation.x = bones.upper_armL_011.baseRot.x + idleArmTwitchL + slashL;
        bones.upper_armL_011.obj.rotation.z =
          bones.upper_armL_011.baseRot.z + uncoilBlend * (0.24 + Math.cos(walkPhase) * 0.16);
      }
      if (bones.forearmL_012) {
        bones.forearmL_012.obj.rotation.x =
          bones.forearmL_012.baseRot.x +
          (1 - uncoilBlend) * 0.85 +
          uncoilBlend * (0.45 - closeness * 0.35 + Math.cos(walkPhase) * 0.38);
      }
      if (bones.handL_013) {
        bones.handL_013.obj.rotation.x =
          bones.handL_013.baseRot.x + Math.sin(t * (chasing ? 12 : 4)) * (chasing ? 0.42 : 0.14);
        bones.handL_013.obj.rotation.z =
          bones.handL_013.baseRot.z + Math.cos(t * (chasing ? 9 : 3)) * 0.22;
      }

      if (bones.upper_armR_015) {
        bones.upper_armR_015.obj.rotation.x = bones.upper_armR_015.baseRot.x + idleArmTwitchR + slashR;
        bones.upper_armR_015.obj.rotation.z =
          bones.upper_armR_015.baseRot.z - uncoilBlend * (0.24 - Math.cos(walkPhase) * 0.16);
      }
      if (bones.forearmR_016) {
        bones.forearmR_016.obj.rotation.x =
          bones.forearmR_016.baseRot.x +
          (1 - uncoilBlend) * 0.85 +
          uncoilBlend * (0.45 - closeness * 0.35 - Math.cos(walkPhase) * 0.38);
      }
      if (bones.handR_017) {
        bones.handR_017.obj.rotation.x =
          bones.handR_017.baseRot.x + Math.cos(t * (chasing ? 12 : 4)) * (chasing ? 0.42 : 0.14);
        bones.handR_017.obj.rotation.z =
          bones.handR_017.baseRot.z - Math.sin(t * (chasing ? 9 : 3)) * 0.22;
      }
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.3) {
        // Estágio 1: Empina-se gritando com mandíbula escancarada e foices jogadas para o alto!
        const r = p / 0.3;
        const ease = 1 - Math.pow(1 - r, 2);
        const tremor = Math.sin(timeSec * 44) * 0.14;
        pivot.position.y = ease * 0.24;
        pivot.rotation.x = -ease * 0.42;
        pivot.rotation.z = tremor * 0.6;
        spineChain.forEach((bn, idx) => {
          const b = bones[bn];
          if (!b) return;
          b.obj.rotation.x = b.baseRot.x - ease * (0.12 + idx * 0.03);
          b.obj.rotation.z = b.baseRot.z + tremor * (idx % 2 === 0 ? 1 : -1);
        });
        if (bones.jaw_08) {
          bones.jaw_08.obj.rotation.x = bones.jaw_08.baseRot.x + 0.92 + Math.sin(timeSec * 36) * 0.14;
        }
        if (bones.upper_armL_011 && bones.upper_armR_015) {
          bones.upper_armL_011.obj.rotation.x = bones.upper_armL_011.baseRot.x - ease * 1.35 + tremor;
          bones.upper_armR_015.obj.rotation.x = bones.upper_armR_015.baseRot.x - ease * 1.35 - tremor;
          bones.upper_armL_011.obj.rotation.z = bones.upper_armL_011.baseRot.z + ease * 0.72;
          bones.upper_armR_015.obj.rotation.z = bones.upper_armR_015.baseRot.z - ease * 0.72;
        }
      } else {
        // Estágio 2 & 3: Joelhos cedem, desaba no chão e enrola-se em "death-curl" insetoide!
        const c = Math.min(1, (p - 0.3) / 0.42);
        const fallEase = c * c * (3 - 2 * c);
        if (c > 0.62 && !slamBurstDone) {
          slamBurstDone = true;
          ctx.spawnBlood(ctx.x, 0.35, ctx.z, 12, true);
          ctx.spawnPool(ctx.x, ctx.z, 1.8);
        }
        const dyingTwitch = Math.sin(timeSec * 28) * Math.max(0, 1 - p) * 0.18;

        pivot.position.y = THREE.MathUtils.lerp(0.24, 0.22, fallEase);
        pivot.rotation.x = THREE.MathUtils.lerp(-0.42, 1.48, fallEase);
        pivot.rotation.z = ctx.fallDir * fallEase * 0.48 + dyingTwitch * 0.3;

        // Coluna enrola em arco fechado
        spineChain.forEach((bn, idx) => {
          const b = bones[bn];
          if (!b) return;
          b.obj.rotation.x = b.baseRot.x + fallEase * (0.28 + idx * 0.04);
          b.obj.rotation.z = b.baseRot.z + dyingTwitch * 0.4;
        });
        // Pernas e braços-foice recolhem apertados contra o peito como um gafanhoto morto
        if (bones.thighL_020) bones.thighL_020.obj.rotation.x = bones.thighL_020.baseRot.x - fallEase * 1.25 + dyingTwitch;
        if (bones.thighR_022) bones.thighR_022.obj.rotation.x = bones.thighR_022.baseRot.x - fallEase * 1.18 - dyingTwitch;
        if (bones.shinL_021) bones.shinL_021.obj.rotation.x = bones.shinL_021.baseRot.x + fallEase * 1.85;
        if (bones.shinR_023) bones.shinR_023.obj.rotation.x = bones.shinR_023.baseRot.x + fallEase * 1.75;

        if (bones.upper_armL_011) {
          bones.upper_armL_011.obj.rotation.x = bones.upper_armL_011.baseRot.x + fallEase * 1.1 + dyingTwitch;
          bones.upper_armL_011.obj.rotation.z = bones.upper_armL_011.baseRot.z - fallEase * 0.32;
        }
        if (bones.upper_armR_015) {
          bones.upper_armR_015.obj.rotation.x = bones.upper_armR_015.baseRot.x + fallEase * 1.1 - dyingTwitch;
          bones.upper_armR_015.obj.rotation.z = bones.upper_armR_015.baseRot.z + fallEase * 0.32;
        }
        if (bones.forearmL_012) bones.forearmL_012.obj.rotation.x = bones.forearmL_012.baseRot.x + fallEase * 1.55;
        if (bones.forearmR_016) bones.forearmR_016.obj.rotation.x = bones.forearmR_016.baseRot.x + fallEase * 1.55;
        if (bones.jaw_08) {
          bones.jaw_08.obj.rotation.x = bones.jaw_08.baseRot.x + 0.35 + Math.abs(dyingTwitch) * 1.4;
        }

        // Resseca no terço final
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

  const bones = captureBoneRests(model, [
    'Root_00',
    'Body_01',
    'Body1_02',
    'Body2_03',
    'Body3_04',
    'Body4_05',
    'Body5_06',
    'Neck_07',
    'Head_08',
    'Arm_09',
    'Elbow_010',
    'Hand_011',
    'Finger1_014',
    'Finger2_012',
    'Finger3_013',
  ]);

  const spineNames = ['Body_01', 'Body1_02', 'Body2_03', 'Body3_04', 'Body4_05', 'Body5_06'];
  const fingerNames = ['Finger1_014', 'Finger2_012', 'Finger3_013'];
  const seed = Math.random() * 20;
  let reachBlend = 0;
  let implodeBurstDone = false;

  return {
    root,
    deathDuration: 3.0,
    update(dtSec, timeSec, state, _speed, distToPlayer = 99) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.2;
        if (bones.Head_08) {
          bones.Head_08.obj.rotation.x = bones.Head_08.baseRot.x - 0.38;
          bones.Head_08.obj.rotation.z = bones.Head_08.baseRot.z + Math.sin(timeSec * 52) * 0.35;
        }
        return;
      }
      const chasing = state === 'chase';
      const closeness = Math.max(0, 1 - distToPlayer / 13.0);
      reachBlend = THREE.MathUtils.lerp(reachBlend, chasing ? 1 : 0, Math.min(1, dtSec * 4.5));
      const t = timeSec + seed;

      // Ondulação fluida com micro-glitches de transmissão (sem travar em baixo FPS!)
      const glitchSnap =
        chasing && Math.sin(t * 29) * Math.cos(t * 17) > 0.78 ? Math.sin(t * 113) * 0.34 : 0;

      pivot.position.y = Math.sin(t * 1.75) * 0.1 + closeness * 0.16;
      pivot.rotation.z = Math.sin(t * 1.35) * 0.045;
      const loom = 1.0 + closeness * 0.08 * Math.sin(t * 5.2);
      pivot.scale.set(1.0, loom, 1.0);

      spineNames.forEach((bn, idx) => {
        const entry = bones[bn];
        if (!entry) return;
        const amp = (0.045 + reachBlend * 0.055) * (1 + idx * 0.14);
        entry.obj.rotation.z =
          entry.baseRot.z + Math.sin(t * (1.8 + reachBlend * 2.1) - idx * 0.52) * amp;
        entry.obj.rotation.x =
          entry.baseRot.x + Math.cos(t * 1.9 - idx * 0.42) * 0.038 + reachBlend * 0.035;
      });

      if (bones.Neck_07) {
        bones.Neck_07.obj.rotation.z = bones.Neck_07.baseRot.z + Math.sin(t * 1.9) * 0.14;
        bones.Neck_07.obj.rotation.x = bones.Neck_07.baseRot.x + closeness * 0.18;
      }
      if (bones.Head_08) {
        bones.Head_08.obj.rotation.z =
          bones.Head_08.baseRot.z + Math.sin(t * 2.2) * 0.2 + glitchSnap;
        bones.Head_08.obj.rotation.y = bones.Head_08.baseRot.y + Math.sin(t * 1.5) * 0.18;
        bones.Head_08.obj.rotation.x = bones.Head_08.baseRot.x + Math.sin(t * 3.1) * 0.08;
      }

      if (bones.Arm_09) {
        bones.Arm_09.obj.rotation.x =
          bones.Arm_09.baseRot.x + reachBlend * (0.45 + closeness * 0.52) + Math.sin(t * 4.2) * 0.16;
        bones.Arm_09.obj.rotation.z =
          bones.Arm_09.baseRot.z + Math.cos(t * 3.0) * (0.09 + reachBlend * 0.14);
      }
      if (bones.Elbow_010) {
        bones.Elbow_010.obj.rotation.z =
          bones.Elbow_010.baseRot.z + Math.sin(t * 5.2) * (0.1 + reachBlend * 0.24);
        bones.Elbow_010.obj.rotation.x =
          bones.Elbow_010.baseRot.x + reachBlend * (0.26 + closeness * 0.24);
      }
      if (bones.Hand_011) {
        bones.Hand_011.obj.rotation.z = bones.Hand_011.baseRot.z + Math.sin(t * 7.2) * 0.28;
        bones.Hand_011.obj.rotation.x = bones.Hand_011.baseRot.x + Math.cos(t * 5.0) * 0.22;
      }
      fingerNames.forEach((fn, idx) => {
        const f = bones[fn];
        if (!f) return;
        const grasp = Math.sin(t * (chasing ? 11 : 3.4) + idx * 0.9) * (0.26 + reachBlend * 0.52);
        f.obj.rotation.x = f.baseRot.x + grasp + closeness * 0.36;
      });
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.36) {
        // Estágio 1: Sobrecarga de sinal! Levita em arco tenso, cabeça chicoteando e mão implorando!
        const r = p / 0.36;
        const ease = 1 - Math.pow(1 - r, 2);
        pivot.position.y = ease * 0.44 + Math.sin(timeSec * 40) * 0.04;
        pivot.scale.set(1 - ease * 0.08, 1 + ease * 0.16, 1 - ease * 0.08);
        spineNames.forEach((bn, idx) => {
          const e = bones[bn];
          if (!e) return;
          e.obj.rotation.x = e.baseRot.x - ease * (0.09 + idx * 0.025);
          e.obj.rotation.z = e.baseRot.z + Math.sin(timeSec * 34 + idx * 1.1) * 0.12;
        });
        if (bones.Head_08) {
          bones.Head_08.obj.rotation.z = bones.Head_08.baseRot.z + Math.sin(timeSec * 58) * 0.62;
          bones.Head_08.obj.rotation.x = bones.Head_08.baseRot.x - 0.45 * ease;
        }
        if (bones.Arm_09) {
          bones.Arm_09.obj.rotation.x = bones.Arm_09.baseRot.x + 1.05 * ease + Math.sin(timeSec * 30) * 0.2;
        }
        fingerNames.forEach((fn, idx) => {
          const f = bones[fn];
          if (f) f.obj.rotation.x = f.baseRot.x + Math.sin(timeSec * 36 + idx) * 0.85;
        });
      } else {
        // Estágio 2 & 3: Coluna dobra em espiral saca-rolha derretendo verticalmente e implode!
        const m = Math.min(1, (p - 0.36) / 0.64);
        const meltEase = m * m;
        pivot.position.y = THREE.MathUtils.lerp(0.44, -0.08, Math.min(1, m * 1.4));
        pivot.rotation.y += 0.04 * (1 - m * 0.5) * ctx.fallDir;

        // Saca-rolha agonizante nas 6 vértebras
        spineNames.forEach((bn, idx) => {
          const e = bones[bn];
          if (!e) return;
          e.obj.rotation.y = e.baseRot.y + m * (0.55 + idx * 0.28) * ctx.fallDir;
          e.obj.rotation.x = e.baseRot.x + m * (0.34 + idx * 0.08);
          e.obj.rotation.z = e.baseRot.z + (idx % 2 === 0 ? 1 : -1) * m * 0.36;
        });
        if (bones.Head_08) {
          bones.Head_08.obj.rotation.x = bones.Head_08.baseRot.x + 0.85 * m;
          bones.Head_08.obj.rotation.z = bones.Head_08.baseRot.z + 0.72 * m * ctx.fallDir;
        }
        if (bones.Arm_09) {
          bones.Arm_09.obj.rotation.x = bones.Arm_09.baseRot.x + (1 - m) * 0.9 - m * 0.5;
        }

        // Derrete verticalmente primeiro e depois implode num ponto estreito
        const sy = Math.max(0.06, 1.14 * (1 - meltEase * 0.92));
        const sxz = m < 0.6 ? 1 + m * 0.35 : Math.max(0.05, 1.21 * (1 - (m - 0.6) / 0.4));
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
      const chasing = state === 'chase';
      const closeness = Math.max(0, 1 - distToPlayer / 9.5);
      rageBlend = THREE.MathUtils.lerp(rageBlend, chasing ? 1 : 0, Math.min(1, dtSec * 3.8));

      const speedMul = THREE.MathUtils.lerp(2.5, 8.2 + closeness * 2.4, rageBlend);
      phaseAcc += dtSec * speedMul;
      const amp = THREE.MathUtils.lerp(0.28, 0.44 + closeness * 0.12, rageBlend);

      pivot.position.y = Math.sin(phaseAcc * 0.7) * 0.09 * rageBlend;
      pivot.rotation.x = rageBlend * (0.2 + closeness * 0.14);
      const stretchY = 1.0 + rageBlend * (0.09 + Math.sin(phaseAcc * 1.5) * 0.06);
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
