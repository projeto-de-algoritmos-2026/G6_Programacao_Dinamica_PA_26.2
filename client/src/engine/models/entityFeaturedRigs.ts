import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyPS1Material } from '../PS1Renderer.js';
import { getWatcherEyeSheetTexture } from '../TextureFactory.js';
import {
  gltfCache,
  normalizeModelToHeight,
  stylizePS1Model,
} from './assetCache.js';
import type { EntityDeathContext, EntityRig } from './entityRigs.js';
import {
  createGLBEntityRig,
  crossfadeAction,
  ensureActionAlive,
  isAggressiveEntityState,
} from './entityRigHelpers.js';
import { captureBoneRests, type BoneRest } from './entitySkeletalRigs.js';

let cachedPartygoerCalmTex: THREE.CanvasTexture | null = null;
let cachedPartygoerScreamTex: THREE.CanvasTexture | null = null;
function getPartygoerFaceTextures(): { calm: THREE.CanvasTexture; scream: THREE.CanvasTexture } {
  if (cachedPartygoerCalmTex && cachedPartygoerScreamTex) {
    return { calm: cachedPartygoerCalmTex, scream: cachedPartygoerScreamTex };
  }

  const makeFace = (screaming: boolean) => {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 96;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#cfa936';
    ctx.fillRect(0, 0, 96, 96);
    ctx.fillStyle = 'rgba(40, 22, 12, 0.35)';
    ctx.fillRect(0, 70, 96, 26);

    ctx.fillStyle = '#7f1d1d';
    ctx.fillRect(22, 18, 14, screaming ? 28 : 22);
    ctx.fillRect(60, 18, 14, screaming ? 28 : 22);
    ctx.fillStyle = '#120404';
    ctx.fillRect(25, 21, 8, screaming ? 22 : 16);
    ctx.fillRect(63, 21, 8, screaming ? 22 : 16);

    if (screaming) {
      ctx.fillStyle = '#450a0a';
      ctx.beginPath();
      ctx.ellipse(48, 66, 26, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#090202';
      ctx.beginPath();
      ctx.ellipse(48, 66, 20, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e7e5e4';
      for (let tx = 32; tx <= 64; tx += 8) {
        ctx.fillRect(tx - 2, 52, 4, 6);
        ctx.fillRect(tx - 2, 74, 4, 6);
      }
    } else {
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(48, 46, 30, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();
      ctx.strokeStyle = '#1c0505';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(48, 46, 30, 0.18 * Math.PI, 0.82 * Math.PI);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  };

  cachedPartygoerCalmTex = makeFace(false);
  cachedPartygoerScreamTex = makeFace(true);
  return { calm: cachedPartygoerCalmTex, scream: cachedPartygoerScreamTex };
}

/**
 * 1. THE WATCHER — Enxame panóptico de 11 olhos GIF analógicos:
 * - Vivo: espiral predatória convergente, ondas sincronizadas de piscar e dilatação ao fechar distância!
 * - Morte Única (2.7s — "Olhos Estouram em Sequência + Implosão do Olho Central"):
 *   Os 10 olhos orbitais incham e estouram um por um em jatos de sangue, deixando o olho central
 *   piscando em pânico até fechar numa fenda fina e implodir em brasas!
 */
export function createWatcherRig(): EntityRig {
  const root = new THREE.Group();
  const baseSheet = getWatcherEyeSheetTexture();

  const COLS = 6;
  const ROWS = 5;
  const TOTAL_FRAMES = COLS * ROWS;

  interface EyeNode {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    tex: THREE.Texture;
    basePos: THREE.Vector3;
    baseScale: number;
    phase: number;
    speedMul: number;
    orbitRadius: number;
    orbitSpeed: number;
    isCenter: boolean;
    popTime: number;
    popped: boolean;
  }

  const eyes: EyeNode[] = [];

  const specs: Array<{ x: number; y: number; z: number; s: number; center?: boolean }> = [
    { x: 0, y: 1.92, z: 0, s: 1.66, center: true },
    { x: -0.92, y: 2.38, z: 0.28, s: 0.94 },
    { x: 0.96, y: 2.32, z: -0.22, s: 0.9 },
    { x: -1.12, y: 1.58, z: -0.34, s: 0.86 },
    { x: 1.08, y: 1.62, z: 0.32, s: 0.96 },
    { x: -0.48, y: 2.78, z: -0.25, s: 0.74 },
    { x: 0.54, y: 2.74, z: 0.22, s: 0.7 },
    { x: -0.66, y: 1.08, z: 0.36, s: 0.78 },
    { x: 0.68, y: 1.12, z: -0.32, s: 0.76 },
    { x: 0.05, y: 2.98, z: 0.12, s: 0.6 },
    { x: -0.08, y: 0.92, z: -0.18, s: 0.64 },
  ];

  specs.forEach((sp, i) => {
    const tex = baseSheet.clone();
    tex.image = baseSheet.image;
    tex.needsUpdate = true;
    tex.repeat.set(1 / COLS, 1 / ROWS);
    tex.offset.set(0, 1 - 1 / ROWS);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;

    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      alphaTest: 0.05,
      depthWrite: false,
      fog: true,
      opacity: sp.center ? 1.0 : 0.94,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(sp.x, sp.y, sp.z);
    sprite.scale.set(sp.s, sp.s, 1);
    root.add(sprite);

    eyes.push({
      sprite,
      mat,
      tex,
      basePos: new THREE.Vector3(sp.x, sp.y, sp.z),
      baseScale: sp.s,
      phase: i * 3.7 + Math.random() * 10,
      speedMul: sp.center ? 1.0 : 0.75 + (i % 4) * 0.22,
      orbitRadius: sp.center ? 0 : 0.14 + (i % 3) * 0.07,
      orbitSpeed: (i % 2 === 0 ? 1 : -1) * (0.85 + (i % 5) * 0.28),
      isCenter: Boolean(sp.center),
      popTime: sp.center ? 2.35 : 0.16 + (i - 1) * 0.135,
      popped: false,
    });
  });

  let chaseBlend = 0;
  let lastCanvasWidth = 0;
  const tmpEyeWorld = new THREE.Vector3();

  return {
    root,
    deathDuration: 2.7,
    update(dtSec, timeSec, state, _speed, distToPlayer = 99) {
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack' || state === 'lunge';
      const isStalk = state === 'stalk';
      const isFlee = state === 'flee';
      const stunned = state === 'stunned';
      chaseBlend = THREE.MathUtils.lerp(chaseBlend, chasing ? 1 : 0, Math.min(1, dtSec * 6));
      const closeness = Math.max(0, 1 - distToPlayer / 10);
      const fps = stunned ? 4 : isAttack ? 28 : isWindup ? 24 : THREE.MathUtils.lerp(11, 22, chaseBlend);

      const curW = (baseSheet.image as HTMLCanvasElement | undefined)?.width ?? 0;
      const sheetJustLoaded = curW > 4 && curW !== lastCanvasWidth;
      if (sheetJustLoaded) lastCanvasWidth = curW;

      eyes.forEach((e, idx) => {
        if (sheetJustLoaded) {
          e.tex.image = baseSheet.image;
          e.tex.needsUpdate = true;
        }
        const rawFrame = Math.floor((timeSec * fps * e.speedMul + e.phase) % TOTAL_FRAMES);
        const col = rawFrame % COLS;
        const row = Math.floor(rawFrame / COLS);
        e.tex.offset.set(col / COLS, 1 - (row + 1) / ROWS);

        const spread = stunned
          ? 1.58
          : isWindup
            ? 0.68
            : isAttack
              ? 1.38
              : isFlee
                ? 1.44
                : isStalk
                  ? 0.84
                  : THREE.MathUtils.lerp(1.0, 1.3 - closeness * 0.44, chaseBlend);
        const orbitMul = stunned ? 2.6 : isWindup ? 2.8 : isAttack ? 2.2 : 1.0 + chaseBlend * 1.15;
        const ox = e.isCenter
          ? Math.sin(timeSec * (isWindup ? 22 : 2.2)) * (isWindup ? 0.12 : 0.05)
          : Math.cos(timeSec * e.orbitSpeed * orbitMul + e.phase) * e.orbitRadius * (1 + chaseBlend * 0.55);
        const oz = e.isCenter
          ? isAttack
            ? 0.45
            : 0
          : Math.sin(timeSec * e.orbitSpeed * orbitMul + e.phase) * e.orbitRadius * (1 + chaseBlend * 0.55) +
            (isAttack ? 0.25 : 0);
        const bob = Math.sin(timeSec * (1.8 + chaseBlend * 3.0) + e.phase) * (0.14 + chaseBlend * 0.06);
        const jitterX =
          (isWindup || (chasing && Math.sin(timeSec * 43 + idx * 5) > 0.82))
            ? (Math.random() - 0.5) * (isWindup ? 0.3 : 0.24)
            : 0;

        e.sprite.position.set(
          e.basePos.x * spread + ox + jitterX,
          e.basePos.y + bob + (stunned ? Math.sin(timeSec * 28 + idx) * 0.16 : 0),
          e.basePos.z * spread + oz,
        );

        const blinkWave = Math.sin(timeSec * (chasing ? 3.4 : 1.65) - idx * 0.55);
        const blinkSquash = !e.isCenter && !isAttack && blinkWave > 0.95 ? 0.16 : 1.0;

        const baseSz =
          e.baseScale *
          (stunned
            ? 0.62
            : isAttack
              ? 1.42 + Math.sin(timeSec * 24 + idx) * 0.14
              : isWindup
                ? 1.24 + Math.sin(timeSec * 36 + idx) * 0.12
                : 1.0 + chaseBlend * (0.18 + closeness * 0.26 + Math.sin(timeSec * 12 + idx) * 0.09));
        e.sprite.scale.set(baseSz, baseSz * blinkSquash, 1);
        e.mat.opacity = stunned ? 0.45 + Math.sin(timeSec * 25 + idx) * 0.25 : isFlee ? 0.62 : e.isCenter ? 1.0 : 0.92;
      });
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      eyes.forEach((e, idx) => {
        const rawFrame = Math.floor((timeSec * 28 * e.speedMul + e.phase) % TOTAL_FRAMES);
        const col = rawFrame % COLS;
        const row = Math.floor(rawFrame / COLS);
        e.tex.offset.set(col / COLS, 1 - (row + 1) / ROWS);

        if (!e.isCenter) {
          if (ctx.elapsed >= e.popTime) {
            if (!e.popped) {
              e.popped = true;
              e.sprite.getWorldPosition(tmpEyeWorld);
              ctx.spawnBlood(tmpEyeWorld.x, tmpEyeWorld.y, tmpEyeWorld.z, 6, false);
              ctx.spawnAsh(tmpEyeWorld.x, tmpEyeWorld.y, tmpEyeWorld.z, 0.28, 3);
            }
            e.sprite.visible = false;
            return;
          }
          // Incha e treme descontrolado nos 0.25s antes de estourar!
          const pre = Math.max(0, 1 - (e.popTime - ctx.elapsed) / 0.28);
          const swell = e.baseScale * (1.0 + pre * 0.58 + Math.sin(timeSec * 52 + idx) * 0.14);
          e.sprite.position.set(
            e.basePos.x * (1 + pre * 0.22) + (Math.random() - 0.5) * 0.18 * pre,
            e.basePos.y + (Math.random() - 0.5) * 0.18 * pre,
            e.basePos.z * (1 + pre * 0.22),
          );
          e.sprite.scale.set(swell, swell * (1 - pre * 0.15), 1);
        } else {
          // Olho central: entra em pânico, incha gigante, espreme numa fenda fechada e implode!
          if (p < 0.62) {
            const panic = p / 0.62;
            const sz = e.baseScale * (1.1 + panic * 0.45 + Math.sin(timeSec * 44) * 0.12);
            const franticBlink = Math.sin(timeSec * 24) > 0.7 ? 0.15 : 1.0;
            e.sprite.position.set(
              Math.sin(timeSec * 48) * 0.16 * panic,
              e.basePos.y + Math.cos(timeSec * 39) * 0.12 * panic,
              0,
            );
            e.sprite.scale.set(sz, sz * franticBlink, 1);
          } else {
            const imp = Math.min(1, (p - 0.62) / 0.38);
            const sx = e.baseScale * (1.55 * (1 - imp * 0.94));
            const sy = e.baseScale * Math.max(0.03, (1 - imp * 1.45) * 0.55);
            e.sprite.position.set(0, e.basePos.y - imp * 0.42, 0);
            e.sprite.scale.set(Math.max(0.04, sx), Math.max(0.02, sy), 1);
            if (imp > 0.72 && !e.popped) {
              e.popped = true;
              ctx.spawnBlood(ctx.x, e.basePos.y - 0.3, ctx.z, 14, true);
              ctx.spawnAsh(ctx.x, e.basePos.y - 0.3, ctx.z, 0.95, 14);
            }
          }
        }
      });
    },
  };
}

/**
 * Helper genérico para modelos Sketchfab alternativos com animações embutidas.
 */
function createSketchfabMonsterRig(
  gltf: GLTF,
  opts: {
    height: number;
    emissiveColor?: number;
    emissiveIntensity?: number;
    stopMotionFps?: number;
    flipY?: boolean;
  },
): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const model = SkeletonUtils.clone(gltf.scene);
  model.traverse((obj) => {
    const lowName = obj.name.toLowerCase();
    if (lowName.includes('collision')) {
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
    emissiveColor: opts.emissiveColor ?? 0x1a0808,
    emissiveIntensity: opts.emissiveIntensity ?? 0.22,
  });

  let mixer: THREE.AnimationMixer | null = null;
  let idleAct: THREE.AnimationAction | null = null;
  let chaseAct: THREE.AnimationAction | null = null;
  let active: 'idle' | 'chase' = 'idle';

  if (gltf.animations.length > 0) {
    mixer = new THREE.AnimationMixer(model);
    const findBy = (re: RegExp) => gltf.animations.find((c) => re.test(c.name));
    const idleClip = findBy(/idle|walk|patrol|stalk/i) || gltf.animations[0];
    const chaseClip =
      findBy(/run|chase|sprint|attack|scream|jumpscare|grab|lunge/i) ||
      gltf.animations[Math.min(1, gltf.animations.length - 1)] ||
      idleClip;
    idleAct = mixer.clipAction(idleClip);
    chaseAct = mixer.clipAction(chaseClip);
    idleAct.play();
    mixer.update(0.02);
  }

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
  const refHeight = sz.y > 0.001 ? sz.y : Math.max(0.001, sz.x, sz.z);
  model.scale.multiplyScalar(opts.height / refHeight);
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
  if (opts.flipY) model.rotation.y += Math.PI;
  pivot.add(model);

  return {
    root,
    update(dtSec, timeSec, state) {
      const chasing = isAggressiveEntityState(state);
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.22;
        return;
      }

      if (mixer && idleAct && chaseAct) {
        const next: 'idle' | 'chase' = chasing ? 'chase' : 'idle';
        const ts = chasing ? 1.38 : 0.92;
        if (next !== active) {
          const prevA = active === 'idle' ? idleAct : chaseAct;
          const nextA = next === 'idle' ? idleAct : chaseAct;
          active = next;
          crossfadeAction(prevA, nextA, 0.16, ts);
        } else {
          ensureActionAlive(active === 'idle' ? idleAct : chaseAct, ts);
        }
        mixer.update(dtSec);
        pivot.rotation.z = chasing ? Math.sin(timeSec * 14) * 0.055 : 0;
      } else {
        pivot.position.y = Math.abs(Math.sin(timeSec * (chasing ? 10 : 4))) * (chasing ? 0.14 : 0.05);
        pivot.rotation.z = Math.sin(timeSec * 6) * (chasing ? 0.12 : 0.04);
      }
    },
  };
}

/**
 * 5. BACTERIA (Kane Pixels Backrooms — monster_bacteria.glb):
 * - Vivo: passada longa e fluida com braços-gancho arremessando à frente, surtos Jacob's Ladder
 *   na cabeça, garras tremendo e 8 cabos chicoteando com inércia!
 * - Morte Única (2.8s — "Curto-Circuito de Fios & Desabamento em Pilha"):
 *   Convulsiona como eletrocutada abrindo braços e chicoteando todos os 8 cabos, depois
 *   perde toda a tensão estrutural e desmorona achatada numa pilha de fios negros!
 */
export function createBacteriaRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const gltf = gltfCache.get('monster_bacteria');
  let parts: Record<string, BoneRest> = {};
  const cables: BoneRest[] = [];
  const leftFingers: BoneRest[] = [];
  const rightFingers: BoneRest[] = [];

  if (gltf) {
    const model = gltf.scene.clone(true);
    stylizePS1Model(model, {
      tintColor: 0x070609,
      tintStrength: 0.96,
      emissiveColor: 0x1a0909,
      emissiveIntensity: 0.18,
    });
    normalizeModelToHeight(model, 2.72);
    pivot.add(model);

    parts = captureBoneRests(model, ['Head', 'Neck', 'Neck2', 'LeftArm', 'RightArm', 'Legs']);
    for (const cn of [
      'CableHead',
      'CableTorso1',
      'CableTorso2',
      'CableLeftLeg',
      'CableShoulder',
      'CableRightLeg1',
      'CableRightLeg2',
      'CableLeftHand',
    ]) {
      const o = model.getObjectByName(cn);
      if (o) cables.push({ obj: o, baseRot: o.rotation.clone(), basePos: o.position.clone() });
    }
    for (const fn of ['LeftFinger1', 'LeftFinger2', 'LeftFinger3']) {
      const o = model.getObjectByName(fn);
      if (o) leftFingers.push({ obj: o, baseRot: o.rotation.clone(), basePos: o.position.clone() });
    }
    for (const fn of ['RightFinger1', 'RightFinger2', 'RightFinger3']) {
      const o = model.getObjectByName(fn);
      if (o) rightFingers.push({ obj: o, baseRot: o.rotation.clone(), basePos: o.position.clone() });
    }
  }

  let stridePhase = Math.random() * 12;
  let collapseBurstDone = false;

  return {
    root,
    deathDuration: 2.8,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 40) * 0.24;
        pivot.scale.set(0.92, 0.85, 0.92);
        cables.forEach((c, idx) => {
          c.obj.rotation.z = c.baseRot.z + Math.sin(timeSec * 32 + idx) * 0.45;
        });
        return;
      }
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack';
      const isLunge = state === 'lunge';
      const isStalk = state === 'stalk';
      const isFlee = state === 'flee';
      const closeness = Math.max(0, 1 - distToPlayer / 8.0);
      const effSpeed = Math.max(isWindup ? 0.6 : isLunge ? 8.0 : chasing ? 5.4 : isFlee ? 5.0 : 1.4, speed);
      stridePhase += dtSec * effSpeed * 1.72;

      const stride = Math.sin(stridePhase);
      const strideCos = Math.cos(stridePhase);
      const headBurst = isWindup || isAttack || (chasing && Math.sin(timeSec * 19) * Math.cos(timeSec * 7.3) > 0.65);

      pivot.position.y = isWindup
        ? 0.14 + Math.sin(timeSec * 42) * 0.05
        : isLunge
          ? 0.24
          : Math.abs(stride) * (chasing ? 0.22 : 0.075) - (isStalk ? 0.14 : 0);
      pivot.rotation.x = isWindup
        ? -0.26
        : isLunge
          ? 0.42
          : isAttack
            ? 0.34
            : isStalk
              ? 0.18
              : (chasing ? 0.24 + closeness * 0.16 : 0.08) + Math.sin(stridePhase * 2) * 0.05;
      pivot.rotation.z = isWindup ? Math.sin(timeSec * 52) * 0.16 : stride * (chasing ? 0.18 : 0.08);
      const stretch = isWindup ? 1.12 : isLunge ? 1.14 : chasing ? 1.0 + Math.sin(stridePhase * 2) * 0.08 : 1.0 + Math.sin(timeSec * 2.2) * 0.025;
      pivot.scale.set(1 / Math.sqrt(stretch), stretch, 1.0 + (chasing ? 0.08 : 0));

      // Cabeça e pescoço: balanço orgânico + surtos pontuais estilo Jacob's Ladder!
      if (parts.Head) {
        const shake = headBurst ? Math.sin(timeSec * 74) * 0.46 : Math.sin(timeSec * (chasing ? 7 : 2.8)) * 0.16;
        parts.Head.obj.rotation.set(
          parts.Head.baseRot.x + (headBurst ? Math.cos(timeSec * 56) * 0.28 : isStalk ? 0.22 : 0.06),
          parts.Head.baseRot.y + shake,
          parts.Head.baseRot.z + Math.sin(stridePhase) * (chasing ? 0.34 : 0.12) + (isStalk ? 0.26 : 0),
        );
      }
      if (parts.Neck) {
        parts.Neck.obj.rotation.z = parts.Neck.baseRot.z + Math.sin(stridePhase - 0.4) * (chasing ? 0.24 : 0.09);
      }
      if (parts.Neck2) {
        parts.Neck2.obj.rotation.y = parts.Neck2.baseRot.y + Math.cos(stridePhase) * (chasing ? 0.22 : 0.07);
      }

      // Braços compridos de fios avançando como ganchos predatórios (golpe alternado no attack!)
      const slash = isAttack ? Math.sin(timeSec * 22) * 0.95 : 0;
      const lungeReach = isLunge ? 0.95 : isAttack ? 0.72 : isWindup ? -0.45 : isFlee ? 0.25 : chasing ? 0.38 + closeness * 0.42 : 0.08;
      if (parts.LeftArm) {
        parts.LeftArm.obj.rotation.set(
          parts.LeftArm.baseRot.x + stride * (chasing ? 0.62 : 0.24) + lungeReach + slash,
          parts.LeftArm.baseRot.y + strideCos * (chasing ? 0.28 : 0.09),
          parts.LeftArm.baseRot.z + Math.sin(stridePhase + 0.5) * (chasing ? 0.22 : 0.07) + (isWindup ? 0.45 : 0),
        );
      }
      if (parts.RightArm) {
        parts.RightArm.obj.rotation.set(
          parts.RightArm.baseRot.x - stride * (chasing ? 0.62 : 0.24) + lungeReach - slash,
          parts.RightArm.baseRot.y - strideCos * (chasing ? 0.28 : 0.09),
          parts.RightArm.baseRot.z - Math.sin(stridePhase + 0.5) * (chasing ? 0.22 : 0.07) - (isWindup ? 0.45 : 0),
        );
      }
      if (parts.Legs) {
        parts.Legs.obj.rotation.x = parts.Legs.baseRot.x + Math.sin(stridePhase * 2) * (chasing ? 0.16 : 0.06);
      }

      leftFingers.forEach((f, idx) => {
        f.obj.rotation.x = f.baseRot.x + Math.sin(timeSec * (chasing ? 22 : 6) + idx * 1.4) * (chasing ? 0.42 : 0.12);
      });
      rightFingers.forEach((f, idx) => {
        f.obj.rotation.x = f.baseRot.x + Math.cos(timeSec * (chasing ? 22 : 6) + idx * 1.4) * (chasing ? 0.42 : 0.12);
      });

      cables.forEach((c, idx) => {
        c.obj.rotation.z = c.baseRot.z + Math.sin(stridePhase * 1.3 - idx * 0.7) * (chasing ? 0.34 : 0.11);
        c.obj.rotation.x = c.baseRot.x + Math.cos(stridePhase * 1.1 + idx * 0.9) * (chasing ? 0.22 : 0.07);
      });
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.34) {
        // Estágio 1: Eletrocussão de fios! Braços escancarados, cabeça disparando e 8 cabos chicoteando!
        const shock = p / 0.34;
        const jolt = Math.sin(timeSec * 62);
        pivot.position.y = 0.08 + Math.abs(jolt) * 0.12;
        pivot.rotation.z = jolt * 0.22;
        pivot.rotation.x = -0.24 * shock;
        if (parts.Head) {
          parts.Head.obj.rotation.set(
            parts.Head.baseRot.x + Math.cos(timeSec * 70) * 0.5,
            parts.Head.baseRot.y + Math.sin(timeSec * 82) * 0.72,
            parts.Head.baseRot.z + jolt * 0.65,
          );
        }
        if (parts.LeftArm) {
          parts.LeftArm.obj.rotation.z = parts.LeftArm.baseRot.z + 0.85 * shock + jolt * 0.32;
          parts.LeftArm.obj.rotation.x = parts.LeftArm.baseRot.x - 0.6 * shock;
        }
        if (parts.RightArm) {
          parts.RightArm.obj.rotation.z = parts.RightArm.baseRot.z - 0.85 * shock - jolt * 0.32;
          parts.RightArm.obj.rotation.x = parts.RightArm.baseRot.x - 0.6 * shock;
        }
        cables.forEach((c, idx) => {
          c.obj.rotation.z = c.baseRot.z + Math.sin(timeSec * 48 + idx * 1.9) * 0.85;
          c.obj.rotation.x = c.baseRot.x + Math.cos(timeSec * 42 - idx) * 0.65;
        });
      } else {
        // Estágio 2 & 3: Fios perdem tensão e desabam em pilha achatada no chão!
        const c = Math.min(1, (p - 0.34) / 0.66);
        const drop = 1 - Math.pow(1 - c, 2.5);
        if (c > 0.38 && !collapseBurstDone) {
          collapseBurstDone = true;
          ctx.spawnBlood(ctx.x, 0.28, ctx.z, 10, true);
          ctx.spawnPool(ctx.x, ctx.z, 1.7);
        }
        const dyingJitter = Math.sin(timeSec * 24) * Math.max(0, 1 - c * 1.4) * 0.14;

        pivot.position.y = THREE.MathUtils.lerp(0.1, 0.04, drop);
        pivot.rotation.x = THREE.MathUtils.lerp(-0.24, 0.25, drop);
        pivot.rotation.z = ctx.fallDir * drop * 1.38 + dyingJitter;
        // Esmaga em pilha plana de fios negros
        const flatY = Math.max(0.1, 1 - drop * 0.82);
        const spreadXZ = 1 + drop * 0.35 - Math.max(0, c - 0.55) * 0.9;
        pivot.scale.set(Math.max(0.1, spreadXZ), flatY, Math.max(0.1, spreadXZ));

        if (parts.LeftArm) parts.LeftArm.obj.rotation.x = parts.LeftArm.baseRot.x + drop * 1.2;
        if (parts.RightArm) parts.RightArm.obj.rotation.x = parts.RightArm.baseRot.x + drop * 1.1;
        cables.forEach((cb, idx) => {
          cb.obj.rotation.z = cb.baseRot.z + (idx % 2 === 0 ? 1 : -1) * drop * 0.72 + dyingJitter;
          cb.obj.rotation.x = cb.baseRot.x + drop * 0.58;
        });
      }
    },
  };
}

/**
 * 7. MANNEQUIN (Silent Hill 2 / Weeping Angel — monster_mannequin.glb):
 * - Vivo: congela 100% na pose grotesca em que foi flagrado; avança em estalos bruscos quando ninguém olha!
 * - Morte Única (2.6s — "Fissura & Estilhaçamento Explosivo de Porcelana"):
 *   Vibra rígido enquanto rachaduras percorrem o gesso e então ESTILHAÇA-SE — cada peça do manequim
 *   voa para fora em trajetória própria, girando e quicando no chão como cacos de porcelana!
 */
export function createMannequinRig(): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  interface MannequinShard {
    obj: THREE.Object3D;
    basePos: THREE.Vector3;
    baseRot: THREE.Euler;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    rz: number;
  }

  const subMeshes: MannequinShard[] = [];
  const sfGltf = gltfCache.get('monster_mannequin');
  if (sfGltf) {
    const model = SkeletonUtils.clone(sfGltf.scene);
    stylizePS1Model(model, { emissiveColor: 0x262018, emissiveIntensity: 0.22 });
    normalizeModelToHeight(model, 2.28);
    let shardIdx = 0;
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) {
        const ang = shardIdx * 2.39996 + 0.4;
        const speed = 1.6 + (shardIdx % 4) * 0.65;
        subMeshes.push({
          obj: o,
          basePos: o.position.clone(),
          baseRot: o.rotation.clone(),
          vx: Math.cos(ang) * speed,
          vy: 1.8 + (shardIdx % 3) * 0.85,
          vz: Math.sin(ang) * speed,
          rx: (shardIdx % 2 === 0 ? 1 : -1) * (3.5 + (shardIdx % 3) * 1.4),
          ry: (shardIdx % 3 === 0 ? 1 : -1) * (4.0 + (shardIdx % 4)),
          rz: (shardIdx % 2 === 1 ? 1 : -1) * (3.2 + (shardIdx % 5) * 0.7),
        });
        shardIdx++;
      }
    });
    pivot.add(model);
  }

  let poseIndex = Math.floor(Math.random() * 6);
  let poseTimer = 0;
  let shatterBurstDone = false;
  const poses: Array<{ rx: number; ry: number; rz: number; y: number }> = [
    { rx: 0.18, ry: 0.22, rz: -0.24, y: 0.05 },
    { rx: -0.14, ry: -0.28, rz: 0.26, y: 0.12 },
    { rx: 0.28, ry: 0.12, rz: 0.19, y: 0.02 },
    { rx: 0.08, ry: -0.34, rz: -0.28, y: 0.14 },
    { rx: 0.24, ry: 0.3, rz: 0.14, y: 0.07 },
    { rx: -0.06, ry: -0.15, rz: -0.22, y: 0.0 },
  ];

  const initPose = poses[poseIndex];
  pivot.rotation.set(initPose.rx, initPose.ry, initPose.rz);

  return {
    root,
    deathDuration: 2.6,
    update(dtSec, timeSec, state, speed) {
      if (state === 'stunned') {
        pivot.rotation.z = poses[poseIndex].rz + Math.sin(timeSec * 46) * 0.2;
        pivot.rotation.x = poses[poseIndex].rx - 0.25;
        return;
      }
      if (state === 'windup') {
        // Estalo de porcelana sob tensão iminente!
        const p = poses[poseIndex];
        pivot.rotation.set(p.rx - 0.12, p.ry + Math.sin(timeSec * 52) * 0.1, p.rz + Math.cos(timeSec * 60) * 0.12);
        for (let i = 0; i < subMeshes.length; i++) {
          const sm = subMeshes[i];
          const vib = Math.sin(timeSec * 64 + i * 1.7) * 0.06;
          sm.obj.rotation.set(sm.baseRot.x + vib, sm.baseRot.y - vib, sm.baseRot.z + vib);
        }
        return;
      }
      if (state === 'attack') {
        // Avanço súbito travado em pose de agarre grotesca!
        pivot.rotation.set(0.46, ((poseIndex % 2 === 0 ? 1 : -1) * 0.24), ((poseIndex % 2 === 0 ? -1 : 1) * 0.34));
        pivot.position.y = 0.08;
        for (let i = 0; i < subMeshes.length; i++) {
          const sm = subMeshes[i];
          const s = (i % 2 === 0 ? 1 : -1) * 0.16;
          sm.obj.rotation.set(sm.baseRot.x + s, sm.baseRot.y, sm.baseRot.z - s * 0.8);
        }
        return;
      }
      const moving = isAggressiveEntityState(state) && speed > 0.35;
      if (!moving) {
        // Congela como Weeping Angel na pose grotesca atual (mas garante peças contorcidas!)
        return;
      }

      poseTimer += dtSec;
      if (poseTimer >= 0.09) {
        poseTimer = 0;
        poseIndex = (poseIndex + 1 + Math.floor(Math.random() * 2)) % poses.length;
        const p = poses[poseIndex];
        pivot.position.y = p.y;
        pivot.rotation.set(p.rx, p.ry, p.rz);

        for (let i = 0; i < subMeshes.length; i++) {
          const sm = subMeshes[i];
          const jx = (((poseIndex * 3 + i) % 5) - 2) * 0.09;
          const jz = (((poseIndex * 2 + i * 3) % 5) - 2) * 0.08;
          sm.obj.rotation.set(sm.baseRot.x + jx, sm.baseRot.y + jz * 0.5, sm.baseRot.z - jz);
        }
      }
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.28) {
        // Estágio 1: Tensão de porcelana trincando! Vibração rígida em alta frequência!
        const stress = p / 0.28;
        const vib = Math.sin(timeSec * 85) * 0.09 * (0.4 + stress);
        pivot.rotation.z = poses[poseIndex].rz + vib;
        pivot.position.x = Math.cos(timeSec * 92) * 0.04 * stress;
        for (let i = 0; i < subMeshes.length; i++) {
          const sm = subMeshes[i];
          const gap = stress * 0.08;
          sm.obj.position.set(
            sm.basePos.x + sm.vx * gap,
            sm.basePos.y + sm.vy * gap * 0.5,
            sm.basePos.z + sm.vz * gap,
          );
        }
      } else {
        // Estágio 2 & 3: ESTILHAÇA EM CACOS VOANDO E QUICANDO NO CHÃO!
        const t = ctx.elapsed - ctx.duration * 0.28;
        if (!shatterBurstDone) {
          shatterBurstDone = true;
          ctx.spawnAsh(ctx.x, 1.25, ctx.z, 0.9, 14);
          ctx.spawnBlood(ctx.x, 1.1, ctx.z, 10, true);
        }
        pivot.position.x = 0;
        const gravity = 9.8;
        for (let i = 0; i < subMeshes.length; i++) {
          const sm = subMeshes[i];
          const drag = Math.min(t, 1.05);
          const rawY = sm.basePos.y + sm.vy * t - 0.5 * gravity * t * t;
          const floorY = -0.85;
          const hitFloor = rawY < floorY;
          const bounceY = hitFloor ? floorY + Math.abs(Math.sin(t * 9 + i)) * Math.max(0, 0.14 - t * 0.12) : rawY;
          sm.obj.position.set(
            sm.basePos.x + sm.vx * drag * 0.65,
            bounceY,
            sm.basePos.z + sm.vz * drag * 0.65,
          );
          const spinMul = hitFloor ? 0.25 : 1.0;
          sm.obj.rotation.set(
            sm.baseRot.x + sm.rx * t * spinMul,
            sm.baseRot.y + sm.ry * t * spinMul,
            sm.baseRot.z + sm.rz * t * spinMul,
          );
        }
      }
    },
  };
}

/**
 * 8. PARTYGOER ('=)' — Level Fun — monster_partygoer.glb 45 ossos + 11 clips reais!):
 * - Vivo: reprodução esquelética fluida em 60 FPS (`idle`, `walk`, `run`, `dash`, `fight_punch`, `fight_kick`),
 *   inclinação sinistra suave da máscara '=)' e balão vermelho acompanhando a mão esquerda!
 * - Morte Única (2.95s — "Fios de Marionete Cortados & Balão Sobe Sozinho"):
 *   Grita em agonia, solta o balão vermelho que flutua inocentemente para o teto enquanto o corpo
 *   desaba mole para o lado como um boneco sem fios!
 */
export function createPartygoerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_partygoer', {
    height: 2.35,
    animMode: 'biped',
    boneDriver: 'partygoer',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.0,
    emissiveColor: 0x3b2604,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  const pgGltf = gltfCache.get('monster_partygoer');
  if (pgGltf && !pgGltf.scene.getObjectByName('head')) {
    return createSketchfabMonsterRig(pgGltf, {
      height: 2.65,
      emissiveColor: 0x3b2604,
      emissiveIntensity: 0.22,
    });
  }

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  let mixer: THREE.AnimationMixer | null = null;
  const acts: Record<string, THREE.AnimationAction | null> = {
    idle: null,
    walk: null,
    run: null,
    dash: null,
    windup: null,
    lunge: null,
    punch: null,
    kick: null,
  };
  let activeClip = 'walk';
  let headBone: THREE.Object3D | null = null;
  let handLBone: THREE.Object3D | null = null;

  const faces = getPartygoerFaceTextures();
  const headGroup = new THREE.Group();
  const maskMat = applyPS1Material(
    new THREE.MeshLambertMaterial({
      map: faces.calm,
      emissive: 0x452d04,
      emissiveIntensity: 0.35,
    }),
  );
  const faceSphere = new THREE.Mesh(new THREE.SphereGeometry(0.29, 9, 8), maskMat);
  faceSphere.scale.set(0.92, 1.18, 0.92);
  faceSphere.rotation.y = -Math.PI / 2;
  headGroup.add(faceSphere);

  const partyHat = new THREE.Mesh(
    new THREE.ConeGeometry(0.18, 0.44, 7),
    applyPS1Material(
      new THREE.MeshLambertMaterial({
        color: 0xdb2777,
        emissive: 0x3f0921,
        emissiveIntensity: 0.25,
      }),
    ),
  );
  partyHat.position.set(0.05, 0.46, 0.0);
  partyHat.rotation.z = -0.22;
  headGroup.add(partyHat);

  // Balão vermelho de festa flutuando — filho do `root` para poder subir livremente na morte!
  const balloonGroup = new THREE.Group();
  const balloonMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 9, 8),
    applyPS1Material(
      new THREE.MeshLambertMaterial({
        color: 0xdc2626,
        emissive: 0x5c0909,
        emissiveIntensity: 0.45,
      }),
    ),
  );
  balloonMesh.scale.set(0.92, 1.15, 0.92);
  const stringMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.008, 0.008, 1.15, 4),
    new THREE.MeshBasicMaterial({ color: 0xe5e5e5 }),
  );
  stringMesh.position.y = -0.66;
  balloonGroup.add(balloonMesh, stringMesh);
  balloonGroup.position.set(0.65, 2.55, 0.2);
  root.add(balloonGroup);

  const tmpHandWorld = new THREE.Vector3();
  const tmpHeadWorld = new THREE.Vector3();

  if (pgGltf) {
    const model = SkeletonUtils.clone(pgGltf.scene);
    stylizePS1Model(model, {
      tintColor: 0xc99c28,
      tintStrength: 0.95,
      emissiveColor: 0x3b2604,
      emissiveIntensity: 0.22,
    });

    headBone = model.getObjectByName('head') || model.getObjectByName('neck_01') || null;
    handLBone = model.getObjectByName('handl') || model.getObjectByName('hand.l') || null;

    mixer = new THREE.AnimationMixer(model);
    const findClip = (n: string) => THREE.AnimationClip.findByName(pgGltf.animations, n);
    const wClip = findClip('walk') || pgGltf.animations[0];
    const iClip = findClip('idle') || wClip;
    const rClip = findClip('run') || wClip;
    const dClip = findClip('dash') || rClip;
    const wuClip = findClip('idle_to_fight') || findClip('air_jump_anticipation') || iClip;
    const lgClip = findClip('air_jump') || dClip;
    const pClip = findClip('fight_punch') || rClip;
    const kClip = findClip('fight_kick') || pClip;

    if (iClip) acts.idle = mixer.clipAction(iClip);
    if (wClip) {
      acts.walk = mixer.clipAction(wClip);
      acts.walk.reset().setEffectiveWeight(1).play();
    }
    if (rClip) acts.run = mixer.clipAction(rClip);
    if (dClip) acts.dash = mixer.clipAction(dClip);
    if (wuClip) acts.windup = mixer.clipAction(wuClip);
    if (lgClip) acts.lunge = mixer.clipAction(lgClip);
    if (pClip) acts.punch = mixer.clipAction(pClip);
    if (kClip) acts.kick = mixer.clipAction(kClip);

    // Avalia 1 frame do walk ANTES de medir Box3 (impede T-pose inicial e garante altura real!)
    mixer.update(0.05);
    model.updateMatrixWorld(true);
    model.traverse((obj) => {
      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        (obj as THREE.SkinnedMesh).skeleton?.update();
      }
    });
    normalizeModelToHeight(model, 2.68);
    model.scale.x *= 0.78;
    model.scale.z *= 0.78;
    pivot.add(model);
  }

  headGroup.position.set(0, 2.44, 0.06);
  pivot.add(headGroup);

  let smoothHeadTilt = 0;
  let deathStarted = false;
  let collapseBloodDone = false;

  return {
    root,
    deathDuration: 2.95,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 34) * 0.22;
        headGroup.rotation.z = Math.sin(timeSec * 28) * 0.45;
        mixer?.update(dtSec * 0.25);
        return;
      }
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      maskMat.map = chasing ? faces.scream : faces.calm;

      if (mixer) {
        let nextMode = 'walk';
        if (isWindup) {
          nextMode = 'windup';
        } else if (state === 'lunge') {
          nextMode = 'lunge';
        } else if (chasing) {
          if (state === 'attack' || distToPlayer < 3.4) {
            nextMode = Math.floor(timeSec * 1.65) % 2 === 0 ? 'punch' : 'kick';
          } else if (distToPlayer < 9.0) {
            nextMode = 'dash';
          } else {
            nextMode = 'run';
          }
        } else if (state === 'flee') {
          nextMode = 'run';
        } else if (speed < 0.3) {
          nextMode = 'idle';
        }

        const ts =
          nextMode === 'punch' || nextMode === 'kick'
            ? 1.5
            : nextMode === 'lunge'
              ? 1.35
              : nextMode === 'dash'
                ? 1.4
                : nextMode === 'windup'
                  ? 1.15
                  : chasing || state === 'flee'
                    ? 1.28
                    : 0.94;

        if (nextMode !== activeClip) {
          const prev = acts[activeClip];
          const next = acts[nextMode];
          activeClip = nextMode;
          crossfadeAction(prev, next, 0.14, ts);
        } else {
          ensureActionAlive(acts[activeClip], ts);
        }
        // Reprodução esquelética fluida em 60 FPS!
        mixer.update(dtSec);
      }

      pivot.rotation.z = Math.sin(timeSec * (chasing ? 7.5 : 3.4)) * (chasing ? 0.09 : 0.035);

      if (headBone) {
        headBone.scale.set(0.01, 0.01, 0.01);
        pivot.updateMatrixWorld(true);
        headBone.getWorldPosition(tmpHeadWorld);
        pivot.worldToLocal(tmpHeadWorld);
        headGroup.position.set(tmpHeadWorld.x, tmpHeadWorld.y + 0.12, tmpHeadWorld.z + 0.04);
      }

      // Inclinação sinistra suave da cabeça (em vez de estalo binário duro!)
      const desiredTilt = chasing
        ? Math.sin(timeSec * 4.2) * 0.46
        : Math.sin(timeSec * 1.35) * 0.34;
      smoothHeadTilt = THREE.MathUtils.lerp(smoothHeadTilt, desiredTilt, Math.min(1, dtSec * 8));
      headGroup.rotation.z = smoothHeadTilt;
      headGroup.rotation.x = chasing ? -0.16 + Math.sin(timeSec * 16) * 0.08 : 0.04;

      // Balão segue a mão esquerda suavemente
      if (handLBone) {
        handLBone.getWorldPosition(tmpHandWorld);
        root.worldToLocal(tmpHandWorld);
        balloonGroup.position.set(
          THREE.MathUtils.lerp(balloonGroup.position.x, tmpHandWorld.x + 0.12, 0.18),
          THREE.MathUtils.lerp(balloonGroup.position.y, tmpHandWorld.y + 1.15 + Math.sin(timeSec * 2.4) * 0.12, 0.18),
          THREE.MathUtils.lerp(balloonGroup.position.z, tmpHandWorld.z + 0.06, 0.18),
        );
      } else {
        balloonGroup.position.y = 2.58 + Math.sin(timeSec * 2.4) * 0.14;
      }
      balloonGroup.rotation.z = Math.sin(timeSec * 1.9) * 0.18;
    },
    updateDeath(dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      // Atualiza textura para o rosto gritando (mesmo após clone de material!)
      const faceMat = faceSphere.material as THREE.MeshLambertMaterial;
      if (faceMat && faceMat.map !== faces.scream) {
        faceMat.map = faces.scream;
        faceMat.needsUpdate = true;
      }

      if (!deathStarted) {
        deathStarted = true;
        const fi = acts.windup || acts.idle;
        if (fi) {
          const prev = acts[activeClip];
          activeClip = 'windup';
          crossfadeAction(prev, fi, 0.12, 0.45);
        }
      }

      if (p < 0.32) {
        // Estágio 1: Cambaleia para trás gritando, chapéu de festa escorrega torto!
        const r = p / 0.32;
        mixer?.update(dtSec * 0.55);
        pivot.rotation.x = -r * 0.36;
        pivot.rotation.z = Math.sin(timeSec * 24) * 0.18;
        partyHat.rotation.z = -0.22 - r * 0.55;
        partyHat.position.x = 0.05 + r * 0.12;
        if (headBone) {
          pivot.updateMatrixWorld(true);
          headBone.getWorldPosition(tmpHeadWorld);
          pivot.worldToLocal(tmpHeadWorld);
          headGroup.position.set(tmpHeadWorld.x, tmpHeadWorld.y + 0.12, tmpHeadWorld.z + 0.04);
        }
        headGroup.rotation.z = Math.sin(timeSec * 28) * 0.52;
      } else {
        // Estágio 2 & 3: Fios de marionete cortados — desaba mole pro lado enquanto o BALÃO SOBE SOZINHO!
        const c = Math.min(1, (p - 0.32) / 0.42);
        const ragdollEase = c * c * (3 - 2 * c);
        if (c > 0.65 && !collapseBloodDone) {
          collapseBloodDone = true;
          ctx.spawnBlood(ctx.x, 0.3, ctx.z, 10, true);
          ctx.spawnPool(ctx.x, ctx.z, 1.5);
        }
        mixer?.update(dtSec * Math.max(0.02, 0.25 * (1 - c)));
        pivot.rotation.x = THREE.MathUtils.lerp(-0.36, 0.35, ragdollEase);
        pivot.rotation.z = ctx.fallDir * ragdollEase * 1.48;
        pivot.position.y = THREE.MathUtils.lerp(0, 0.18, ragdollEase);
        headGroup.rotation.z = ctx.fallDir * (0.55 + ragdollEase * 0.65);
        headGroup.rotation.x = ragdollEase * 0.45;
      }

      // Balão solto flutua suavemente em direção ao teto balançando inocente!
      if (p > 0.24) {
        balloonGroup.position.y += dtSec * 1.45;
        balloonGroup.position.x += Math.sin(timeSec * 2.6) * dtSec * 0.32;
        balloonGroup.rotation.z = Math.sin(timeSec * 3.1) * 0.28;
      }
    },
  };
}
