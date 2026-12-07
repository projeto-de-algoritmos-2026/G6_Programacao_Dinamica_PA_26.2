import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { applyPS1Material } from '../PS1Renderer.js';
import { getCachedPS1Lambert, gltfCache, stylizePS1Model } from './assetCache.js';
import { createBoneDriver, type SkeletalDriverKind } from './entityBoneDrivers.js';
import type { EntityDeathContext, EntityRig } from './entityRigs.js';
import {
  attachUncannyShaderToModel,
  createUncannyUniformState,
  type UncannyRigParams,
  type UncannyShaderMode,
} from './uncannyShaders.js';

export type GLBAnimMode =
  | 'biped'
  | 'crawler'
  | 'floating'
  | 'stopmotion'
  | 'giant'
  | 'aquatic'
  | 'ceiling'
  | 'glide';

export type MonsterDeathStyle =
  | 'convulse_collapse'
  | 'melt_sink'
  | 'shatter_twitch'
  | 'aerial_plummet'
  | 'serpent_coil'
  | 'heavy_topple';

export type ClipSlot = 'idle' | 'stalk' | 'walk' | 'run' | 'lunge' | 'attack' | 'special' | 'die';

export type ClipPattern = RegExp | readonly RegExp[] | null;

export interface GLBEntityOpts {
  height: number;
  tintColor?: number;
  tintStrength?: number;
  emissiveColor?: number;
  emissiveIntensity?: number;
  animMode?: GLBAnimMode;
  shaderMode?: UncannyShaderMode;
  rigParams?: UncannyRigParams;
  boneDriver?: SkeletalDriverKind;
  deathStyle?: MonsterDeathStyle;
  twitchRate?: number; // 0 = nenhum, 1 = normal, 2 = frequente
  yOffset?: number;
  pitchOffset?: number;
  yawOffset?: number;
  hideNodeNames?: readonly string[];
  attachNodes?: ReadonlyArray<{ nodeName: string; targetBoneName: string }>;
  clipMap?: Partial<Record<ClipSlot, ClipPattern>>;
  bloodOnDeath?: boolean;
}

const tmpBox = new THREE.Box3();
const tmpSize = new THREE.Vector3();
const tmpCenter = new THREE.Vector3();

/** Retorna true para qualquer estado ofensivo / alerta que deva acionar perseguição visual. */
export function isAggressiveEntityState(state: string): boolean {
  return state === 'chase' || state === 'lunge' || state === 'attack' || state === 'windup';
}

/**
 * Verifica se um AnimationClip realmente contém movimento nos seus keyframes
 * (rejeita poses estáticas como `ref`, `static pose` ou `idle standing` congelados!).
 */
export function clipHasMotion(clip: THREE.AnimationClip): boolean {
  if (clip.duration <= 0.05 || clip.tracks.length === 0) return false;
  let movingTracks = 0;
  const minRequired = clip.tracks.length <= 3 ? 1 : 2;
  for (let i = 0; i < clip.tracks.length; i++) {
    const tr = clip.tracks[i];
    const stride = tr.getValueSize();
    const vals = tr.values;
    const count = Math.floor(vals.length / stride);
    if (count <= 1) continue;
    let maxDiff = 0;
    for (let k = 1; k < count; k++) {
      const base = k * stride;
      for (let c = 0; c < stride; c++) {
        const d = Math.abs(vals[base + c] - vals[c]);
        if (d > maxDiff) maxDiff = d;
      }
      if (maxDiff > 0.015) break;
    }
    if (maxDiff > 0.015) {
      movingTracks++;
      if (movingTracks >= minRequired) return true;
    }
  }
  return false;
}

/**
 * Transição blindada entre ações de AnimationMixer: cancela fades pendentes,
 * garante peso = 1 e evita travar em bind-pose / A-pose ou reiniciar em micro-oscilações!
 */
export function crossfadeAction(
  prev: THREE.AnimationAction | null,
  next: THREE.AnimationAction | null,
  fadeSec = 0.16,
  timeScale = 1.0,
): THREE.AnimationAction | null {
  if (!next) return prev;
  if (prev === next) {
    if (!next.enabled || (next.getEffectiveWeight() < 0.02 && !next.isRunning())) {
      next.stopFading();
      next.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1).play();
    } else {
      next.setEffectiveTimeScale(timeScale);
    }
    return next;
  }
  if (prev) {
    prev.stopFading();
    prev.fadeOut(fadeSec);
  }
  next.stopFading();
  next.enabled = true;
  next.paused = false;
  if (!next.isRunning() || next.getEffectiveWeight() < 0.05) {
    next.reset();
  }
  next.setEffectiveTimeScale(timeScale).setEffectiveWeight(1).fadeIn(fadeSec).play();
  return next;
}

/** Watchdog por frame: se a ação ativa desativar ou zerar peso por qualquer razão, reativa imediatamente! */
export function ensureActionAlive(action: THREE.AnimationAction | null, timeScale = 1.0): void {
  if (!action) return;
  if (!action.enabled || (!action.isRunning() && action.getEffectiveWeight() < 0.02)) {
    action.stopFading();
    action.enabled = true;
    action.paused = false;
    action.reset().setEffectiveTimeScale(timeScale).setEffectiveWeight(1).play();
  } else {
    action.setEffectiveTimeScale(timeScale);
  }
}

const _rmParentQuat = new THREE.Quaternion();
const _rmParentInv = new THREE.Quaternion();
const _rmPivotInv = new THREE.Quaternion();
const _rmDelta = new THREE.Vector3();
const _rmRef0 = new THREE.Vector3();

const ROOT_BONE_NAME_RX =
  /^(?:_?rootjoint|armature|metarig(?:\.\d+)?|root(?:_\d+)?|hips(?:ctrl)?(?:_\d+)?|pelvis(?:_\d+)?|valvebiped\.?bip01_pelvis(?:_\d+)?|valvebiped\.?bip01_spine_01|mixamorig:?hips(?:_\d+)?|spine_01|spine\.?004_01|bone_98|bone_05)$/i;

/**
 * Remove deriva horizontal (root-motion XZ) e saltos absurdos de altura (ex.: fly +238u,
 * reveal +257u, crawl +37u) das animações de GLB, mantendo os monstros 100% ancorados na
 * própria hitbox e alinhando a origem entre clipes (idle/walk/run/attack sem teleporte!).
 */
export function sanitizeSkeletonClips(
  model: THREE.Object3D,
  pivot: THREE.Object3D,
  rawClips: readonly THREE.AnimationClip[],
  dieClip?: THREE.AnimationClip,
  refClip?: THREE.AnimationClip,
): Map<THREE.AnimationClip, THREE.AnimationClip> {
  const result = new Map<THREE.AnimationClip, THREE.AnimationClip>();
  if (rawClips.length === 0) return result;

  pivot.updateMatrixWorld(true);
  pivot.getWorldQuaternion(_rmPivotInv).invert();

  // Mede a altura bruta do modelo para escalar limites verticais de forma proporcional
  tmpBox.makeEmpty();
  model.traverse((obj) => {
    if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
    tmpBox.expandByObject(obj);
  });
  const rawHeight = tmpBox.isEmpty() ? 2.0 : Math.max(0.2, tmpBox.max.y - tmpBox.min.y);

  // Coleta ossos raiz reais da hierarquia (e seus filhos imediatos de pelve/quadril)
  const rootNodeNames = new Set<string>();
  model.traverse((obj) => {
    if (!obj.name) return;
    const isBone = Boolean((obj as THREE.Bone).isBone);
    if (ROOT_BONE_NAME_RX.test(obj.name)) {
      rootNodeNames.add(obj.name);
    }
    if (isBone && obj.parent && !(obj.parent as THREE.Bone).isBone) {
      rootNodeNames.add(obj.name);
      for (const ch of obj.children) {
        if ((ch as THREE.Bone).isBone && ch.name) {
          rootNodeNames.add(ch.name);
        }
      }
    }
  });

  // Captura frame-0 de referência (do idle/walk) por faixa de posição raiz para alinhar todos os clipes
  const refAnchorByTrack = new Map<string, [number, number, number]>();
  const anchorSource = refClip ?? rawClips[0];
  if (anchorSource) {
    for (const tr of anchorSource.tracks) {
      if (!tr.name.endsWith('.position') || tr.values.length < 3) continue;
      const nodeName = tr.name.slice(0, tr.name.lastIndexOf('.'));
      if (rootNodeNames.has(nodeName)) {
        refAnchorByTrack.set(tr.name, [tr.values[0], tr.values[1], tr.values[2]]);
      }
    }
  }

  const maxBobUp = rawHeight * 0.24;
  const maxBobDown = rawHeight * 0.24;
  const maxDieXZ = rawHeight * 0.55;

  for (const src of rawClips) {
    const isDie = src === dieClip || /(?:^|[\s_|-])(die|death|fall|despawn)(?:$|[\s_|-])/i.test(src.name);
    const cleanedTracks: THREE.KeyframeTrack[] = [];

    for (const tr of src.tracks) {
      const dotIdx = tr.name.lastIndexOf('.');
      const nodeName = dotIdx >= 0 ? tr.name.slice(0, dotIdx) : tr.name;
      const prop = dotIdx >= 0 ? tr.name.slice(dotIdx + 1) : '';

      // Remove trilhas soltas de câmera exportadas do Blender/Source (ex.: camera_0105)
      if (/^camera(?:_\d+)?$/i.test(nodeName)) continue;

      if (prop !== 'position' || !rootNodeNames.has(nodeName)) {
        cleanedTracks.push(tr);
        continue;
      }

      const targetObj = findNodeFlexible(model, nodeName);
      if (!targetObj || tr.values.length < 3) {
        cleanedTracks.push(tr);
        continue;
      }

      // Converte deslocamentos locais do osso raiz para o espaço do pivot (+Y = cima real!)
      if (targetObj.parent) {
        targetObj.parent.getWorldQuaternion(_rmParentQuat);
        _rmParentQuat.premultiply(_rmPivotInv);
      } else {
        _rmParentQuat.identity();
      }
      _rmParentInv.copy(_rmParentQuat).invert();

      const parentScale = targetObj.parent
        ? targetObj.parent.getWorldScale(tmpSize).length() / Math.sqrt(3)
        : 1;
      const invScale = 1 / Math.max(0.0001, parentScale);
      const localMaxUp = maxBobUp * invScale;
      const localMaxDown = maxBobDown * invScale;
      const localMaxDieXZ = maxDieXZ * invScale;

      const cloned = tr.clone();
      const vals = cloned.values;
      const f0x = vals[0];
      const f0y = vals[1];
      const f0z = vals[2];
      const ref0 = !isDie ? refAnchorByTrack.get(tr.name) : undefined;
      _rmRef0.set(ref0 ? ref0[0] : f0x, ref0 ? ref0[1] : f0y, ref0 ? ref0[2] : f0z);

      for (let i = 0; i < vals.length; i += 3) {
        _rmDelta.set(vals[i] - f0x, vals[i + 1] - f0y, vals[i + 2] - f0z);
        _rmDelta.applyQuaternion(_rmParentQuat);

        if (isDie) {
          _rmDelta.x = THREE.MathUtils.clamp(_rmDelta.x, -localMaxDieXZ, localMaxDieXZ);
          _rmDelta.z = THREE.MathUtils.clamp(_rmDelta.z, -localMaxDieXZ, localMaxDieXZ);
          _rmDelta.y = THREE.MathUtils.clamp(_rmDelta.y, -rawHeight * invScale, localMaxUp);
        } else {
          // Zera deriva horizontal XZ (mantém 100% no lugar) e limita saltos verticais extremos!
          _rmDelta.x = 0;
          _rmDelta.z = 0;
          _rmDelta.y = THREE.MathUtils.clamp(_rmDelta.y, -localMaxDown, localMaxUp);
        }

        _rmDelta.applyQuaternion(_rmParentInv);
        vals[i] = _rmRef0.x + _rmDelta.x;
        vals[i + 1] = _rmRef0.y + _rmDelta.y;
        vals[i + 2] = _rmRef0.z + _rmDelta.z;
      }

      cleanedTracks.push(cloned);
    }

    result.set(src, new THREE.AnimationClip(src.name, src.duration, cleanedTracks));
  }

  return result;
}

function updateAllSkeletons(root: THREE.Object3D): void {
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      (obj as THREE.SkinnedMesh).skeleton?.update();
    }
  });
}

function findNodeFlexible(root: THREE.Object3D, name: string): THREE.Object3D | null {
  return (
    root.getObjectByName(name) ??
    root.getObjectByName(name.replace(/\./g, '')) ??
    root.getObjectByName(name.replace(/[.:]/g, '')) ??
    null
  );
}

/**
 * Instancia um modelo 3D real (.glb) previamente carregado via `/models/manifest.json`,
 * aplicando estilo PS1, shader de de-A-pose & deformação GPU uncanny (em modelos estáticos),
 * drivers procedurais em espaço do modelo (nos esqueletos sem clipes ou híbridos),
 * multi-clipes de AnimationMixer (idle/stalk/walk/run/lunge/attack/special/die) com
 * normalização pós-animação (ZERO monstros gigantes/flutuando!), espasmos aditivos seguros
 * (ZERO giro infinito!) e 6 mortes únicas — 0 alocações/frame!
 */
export function createGLBEntityRig(modelKey: string, opts: GLBEntityOpts): EntityRig | null {
  const gltf = gltfCache.get(modelKey);
  if (!gltf) return null;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const model = SkeletonUtils.clone(gltf.scene);
  const hideSet = opts.hideNodeNames ? new Set(opts.hideNodeNames.map((n) => n.toLowerCase())) : null;
  let hasSkinnedMesh = false;

  model.traverse((obj) => {
    const low = obj.name.toLowerCase();
    if (low.includes('collision') || low.includes('collider') || (hideSet && hideSet.has(low))) {
      obj.visible = false;
      return;
    }
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
      hasSkinnedMesh = true;
    }
    if ((obj as THREE.Mesh).isMesh) {
      (obj as THREE.Mesh).frustumCulled = false;
    }
  });

  stylizePS1Model(model, {
    tintColor: opts.tintColor,
    tintStrength: opts.tintStrength,
    emissiveColor: opts.emissiveColor,
    emissiveIntensity: opts.emissiveIntensity ?? 0.16,
  });

  // Reparenta malhas soltas (ex.: FBHead do Hound presa ao osso Head_027!) ANTES do AnimationMixer!
  if (opts.attachNodes && opts.attachNodes.length > 0) {
    model.updateMatrixWorld(true);
    for (const pair of opts.attachNodes) {
      const child = findNodeFlexible(model, pair.nodeName);
      const target = findNodeFlexible(model, pair.targetBoneName);
      if (child && target && child !== target) {
        target.attach(child);
      }
    }
  }

  // Aplica orientação frontal/vertical em ordem 'YXZ' (Ry(yaw) * Rx(pitch)) antes do Box3 e shaders!
  if (opts.pitchOffset || opts.yawOffset) {
    model.rotation.order = 'YXZ';
    if (opts.pitchOffset) model.rotation.x += opts.pitchOffset;
    if (opts.yawOffset) model.rotation.y += opts.yawOffset;
  }

  // Salva quaternions do bind-pose ANTES de qualquer mixer.update() (vital para drivers híbridos como Skin-Stealer!)
  const rawBindPose: Array<{ obj: THREE.Object3D; quat: THREE.Quaternion }> = [];
  if (hasSkinnedMesh) {
    model.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) {
        rawBindPose.push({ obj, quat: obj.quaternion.clone() });
      }
    });
  }

  // 1. Configura AnimationMixer ANTES de medir Box3 para evitar escala errada em bind-poses deitados/T-pose!
  const allNonEmptyClips = gltf.animations.filter((c) => c.duration > 0.05 && c.tracks.length > 0);
  const movingClips = allNonEmptyClips.filter(clipHasMotion);
  const validClips = movingClips.length > 0 ? movingClips : allNonEmptyClips;
  const mixer = validClips.length > 0 ? new THREE.AnimationMixer(model) : null;

  let idlePool: THREE.AnimationAction[] = [];
  let stalkAction: THREE.AnimationAction | null = null;
  let walkAction: THREE.AnimationAction | null = null;
  let runAction: THREE.AnimationAction | null = null;
  let lungeAction: THREE.AnimationAction | null = null;
  let attackPool: THREE.AnimationAction[] = [];
  let specialPool: THREE.AnimationAction[] = [];
  let dieAction: THREE.AnimationAction | null = null;
  let activeAction: THREE.AnimationAction | null = null;

  if (mixer && validClips.length > 0) {
    const pickClips = (
      slot: ClipSlot,
      defaults: RegExp[],
      fallback?: THREE.AnimationClip,
    ): THREE.AnimationClip[] => {
      if (opts.clipMap && Object.prototype.hasOwnProperty.call(opts.clipMap, slot)) {
        const override = opts.clipMap[slot];
        if (override === null) return [];
        if (Array.isArray(override)) {
          const hits: THREE.AnimationClip[] = [];
          for (const rx of override) {
            const hit = validClips.find((c) => rx.test(c.name)) ?? allNonEmptyClips.find((c) => rx.test(c.name));
            if (hit && !hits.includes(hit)) hits.push(hit);
          }
          if (hits.length > 0) return hits;
        } else if (override) {
          const rx = override as RegExp;
          const hit = validClips.find((c) => rx.test(c.name)) ?? allNonEmptyClips.find((c) => rx.test(c.name));
          if (hit) return [hit];
        }
      }
      for (const rx of defaults) {
        const match = validClips.find((c) => rx.test(c.name));
        if (match) return [match];
      }
      return fallback ? [fallback] : [];
    };

    const runClip =
      pickClips(
        'run',
        [
          /run_angry|sprint\s*fwd|standing run|run\s*fwd/i,
          /(?:^|[\s_|-])(run|sprint|chase)(?:$|[\s_|-])/i,
          /crawl/i,
          /bitingtwo|biting/i,
          /(?:^|[\s_|-])(walk|trot)(?:$|[\s_|-])/i,
        ],
        validClips[0],
      )[0] ?? validClips[0];

    const walkClip =
      pickClips(
        'walk',
        [
          /walk_angry|trot\s*fwd|walk\s*fwd|sneak\s*fwd/i,
          /(?:^|[\s_|-])(walk|trot)(?:$|[\s_|-])/i,
          /crawl/i,
        ],
        runClip,
      )[0] ?? runClip;

    const stalkClip =
      pickClips('stalk', [/sneak\s*fwd|search|taunt1|idle\s*2|idle02/i], walkClip)[0] ?? walkClip;

    const idleClips = pickClips(
      'idle',
      [
        /idle_angry|idle smell|idle shake|idle\s*1|idle01|(?:^|[\s_|-])idle(?:$|[\s_|-])/i,
        /default|defualt/i,
      ],
      walkClip,
    );

    const lungeClip = pickClips('lunge', [/^BLODHUND\|jump_BLODHUND$|leap|grab/i])[0];

    const attackClips = pickClips('attack', [
      /slap1|attack\s*1|bitingone|3199_attack|(?:^|[\s_|-])attack(?:$|[\s_|-])/i,
      /grab|slap|biting/i,
    ]);

    const specialClips = pickClips('special', [
      /screech|vocal|taunt|hurt|releasecrab|scream/i,
      /attack\s*2|bitingtwo/i,
    ]);

    const dieClip = pickClips('die', [/3199_die|(?:^|[\s_|-])(die|fall)(?:$|[\s_|-])/i])[0];

    // Sanitiza root-motion de todos os clipes (ZERO teleporte, deriva horizontal ou voo de 200m!)
    pivot.add(model);
    updateAllSkeletons(pivot);
    const usedClips = Array.from(
      new Set<THREE.AnimationClip>(
        [
          runClip,
          walkClip,
          stalkClip,
          ...idleClips,
          lungeClip,
          ...attackClips,
          ...specialClips,
          dieClip,
        ].filter((c): c is THREE.AnimationClip => Boolean(c)),
      ),
    );
    const sanitizedMap = sanitizeSkeletonClips(model, pivot, usedClips, dieClip, idleClips[0] ?? walkClip);
    const getSanitized = (clip?: THREE.AnimationClip) => (clip ? sanitizedMap.get(clip) ?? clip : undefined);

    const actionCache = new Map<THREE.AnimationClip, THREE.AnimationAction>();
    const toAction = (rawClip?: THREE.AnimationClip): THREE.AnimationAction | null => {
      const clip = getSanitized(rawClip);
      if (!clip) return null;
      let act = actionCache.get(clip);
      if (!act) {
        act = mixer.clipAction(clip);
        act.setLoop(THREE.LoopRepeat, Infinity);
        actionCache.set(clip, act);
      }
      return act;
    };

    runAction = toAction(runClip);
    walkAction = toAction(walkClip);
    stalkAction = toAction(stalkClip);
    idlePool = idleClips.map((c) => toAction(c)).filter((a): a is THREE.AnimationAction => a !== null);
    if (idlePool.length === 0 && walkAction) idlePool = [walkAction];
    lungeAction = toAction(lungeClip);
    attackPool = attackClips.map((c) => toAction(c)).filter((a): a is THREE.AnimationAction => a !== null);
    specialPool = specialClips.map((c) => toAction(c)).filter((a): a is THREE.AnimationAction => a !== null);

    const sDieClip = getSanitized(dieClip);
    if (sDieClip) {
      dieAction = mixer.clipAction(sDieClip);
      dieAction.setLoop(THREE.LoopOnce, 1);
      dieAction.clampWhenFinished = true;
    }

    activeAction = idlePool[0] ?? walkAction ?? runAction;
    activeAction?.reset().setEffectiveWeight(1).play();
    // Avalia 1 frame da animação real antes de medir a caixa delimitadora!
    mixer.update(0.05);
  } else {
    pivot.add(model);
  }

  // 2. Normaliza escala e encosta os pés no piso (y = 0) usando a pose já avaliada!
  updateAllSkeletons(pivot);

  let entityRadius = opts.height * 0.4;
  tmpBox.makeEmpty();
  model.traverse((obj) => {
    if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
    tmpBox.expandByObject(obj);
  });
  if (!tmpBox.isEmpty()) {
    tmpBox.getSize(tmpSize);
    const scale = opts.height / Math.max(0.001, tmpSize.y);
    model.scale.multiplyScalar(scale);
    updateAllSkeletons(pivot);

    tmpBox.makeEmpty();
    model.traverse((obj) => {
      if (!obj.visible || !(obj as THREE.Mesh).isMesh) return;
      tmpBox.expandByObject(obj);
    });
    tmpBox.getSize(tmpSize);
    tmpBox.getCenter(tmpCenter);
    model.position.x -= tmpCenter.x;
    model.position.z -= tmpCenter.z;
    model.position.y -= tmpBox.min.y;
    entityRadius = Math.max(0.25, Math.max(tmpSize.x, tmpSize.z) * 0.5);
  }

  updateAllSkeletons(pivot);

  // 3. Anexa shader de de-A-pose & deformação GPU uncanny a modelos estáticos (sem SkinnedMesh)
  const shaderMode = opts.shaderMode ?? 'none';
  const uncannyUniforms =
    !hasSkinnedMesh && shaderMode !== 'none'
      ? createUncannyUniformState(shaderMode, opts.height, entityRadius, opts.rigParams)
      : null;
  if (uncannyUniforms) {
    attachUncannyShaderToModel(model, pivot, uncannyUniforms);
  }

  // 4. Cria driver procedural de ossos SOMENTE quando explicitamente necessário!
  //    GLBs que já têm AnimationMixer real rodam limpos (sem 'additive_twitch' entortando cabeça/coluna!).
  const resolvedDriverKind: SkeletalDriverKind = opts.boneDriver ?? 'none';
  const needsTrueBindPose =
    resolvedDriverKind === 'skin_stealer' ||
    resolvedDriverKind === 'malo_entity' ||
    resolvedDriverKind === 'party_host' ||
    resolvedDriverKind === 'partygoer' ||
    resolvedDriverKind === 'siren_head' ||
    resolvedDriverKind === 'vita_mimic' ||
    resolvedDriverKind === 'hollow_faceling' ||
    resolvedDriverKind === 'kitty_stalker';

  if (needsTrueBindPose && rawBindPose.length > 0) {
    for (let i = 0; i < rawBindPose.length; i++) {
      rawBindPose[i].obj.quaternion.copy(rawBindPose[i].quat);
    }
    updateAllSkeletons(pivot);
  }

  const boneDriver = createBoneDriver(model, pivot, resolvedDriverKind);
  const hasRealSkeletalAnim = Boolean(mixer || boneDriver);

  const mode = opts.animMode ?? 'biped';
  const yBase = opts.yOffset ?? 0;
  const deathStyle: MonsterDeathStyle = opts.deathStyle ?? 'convulse_collapse';
  const twitchRate = opts.twitchRate ?? 1.0;
  const seed = Math.random() * 47.0;

  // Pose inicial imediata no frame 0 (ZERO entidades nascendo em T-pose ou A-pose!)
  if (boneDriver) {
    boneDriver.afterMixer({
      dtSec: 0.016,
      timeSec: 0,
      state: 'patrol',
      speed: 0,
      distToPlayer: 30,
      twitch: 0,
      walkPhase: seed,
      seed,
    });
    updateAllSkeletons(pivot);
  }

  let walkPhase = seed;
  let submergeBlend = 0;
  let stalkBlend = 0;
  let windupBlend = 0;
  let aggroBlend = 0;
  let attackBlend = 0;
  let lungeBlend = 0;
  let fleeBlend = 0;
  let stunBlend = 0;
  let twitchTimer = 0.8 + Math.random() * 2.2;
  let twitchActive = 0;
  let deathStarted = false;
  let deathBurstDone = false;
  let lastState = '';
  let attackVariantIdx = 0;
  let specialVariantIdx = 0;
  let idleVariantIdx = 0;
  let idleVariantTimer = 4.0 + Math.random() * 4.0;
  let attackCycleTimer = 0;
  let isWalkingHyst = false;

  const deathDur =
    deathStyle === 'heavy_topple'
      ? 2.2
      : deathStyle === 'melt_sink'
        ? 2.0
        : deathStyle === 'convulse_collapse'
          ? 1.9
          : 1.65;

  return {
    root,
    deathDuration: deathDur,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      const isChase = state === 'chase';
      const isLunge = state === 'lunge';
      const isAttack = state === 'attack';
      const isWindup = state === 'windup';
      const isStalk = state === 'stalk';
      const isSubmerged = state === 'submerged';
      const isFlee = state === 'flee';
      const isStunned = state === 'stunned';
      const aggressive = isChase || isLunge || isAttack || isWindup;

      const rawT = mode === 'stopmotion' ? Math.floor(timeSec * 6.0) / 6.0 : timeSec;
      const t = rawT + seed;
      const clampedDt = Math.min(0.08, Math.max(0.001, Number.isFinite(dtSec) ? dtSec : 0.016));

      // Troca variante de ataque / taunt / idle a cada nova entrada no estado (ou fim de ciclo)
      if (state !== lastState) {
        if (isAttack && attackPool.length > 1) {
          attackVariantIdx = (attackVariantIdx + 1) % attackPool.length;
          attackCycleTimer = 0;
        } else if (isWindup && specialPool.length > 1) {
          specialVariantIdx = (specialVariantIdx + 1) % specialPool.length;
        }
        lastState = state;
      }
      if (!aggressive && speed <= 0.35 && idlePool.length > 1) {
        idleVariantTimer -= clampedDt;
        if (idleVariantTimer <= 0) {
          idleVariantIdx = (idleVariantIdx + 1) % idlePool.length;
          idleVariantTimer = 4.5 + Math.random() * 4.5;
        }
      }

      // Gerador de espasmos uncanny imprevisíveis (rajadas de 140–240ms estilo Silent Hill / Jacob's Ladder)
      if (twitchRate > 0) {
        twitchTimer -= clampedDt * (aggressive ? 1.55 : isStalk ? 0.95 : 0.72) * twitchRate;
        if (twitchTimer <= 0) {
          twitchActive = 1.0;
          twitchTimer = (1.3 + Math.random() * 2.5) / Math.max(0.25, twitchRate);
        }
        twitchActive = Math.max(0, twitchActive - clampedDt * 4.8);
      } else {
        twitchActive = 0;
      }
      const effTwitch = Math.min(
        1,
        twitchActive + (isWindup ? 0.6 : 0) + (isStunned ? 0.85 : 0),
      );

      // Suavização contínua de todos os 8 estados (sem alocações!)
      submergeBlend = THREE.MathUtils.lerp(submergeBlend, isSubmerged ? 1 : 0, Math.min(1, clampedDt * 5.0));
      stalkBlend = THREE.MathUtils.lerp(stalkBlend, isStalk ? 1 : 0, Math.min(1, clampedDt * 6.0));
      windupBlend = THREE.MathUtils.lerp(windupBlend, isWindup ? 1 : 0, Math.min(1, clampedDt * 7.5));
      aggroBlend = THREE.MathUtils.lerp(aggroBlend, aggressive ? 1 : 0, Math.min(1, clampedDt * 5.5));
      attackBlend = THREE.MathUtils.lerp(attackBlend, isAttack ? 1 : 0, Math.min(1, clampedDt * 12.0));
      lungeBlend = THREE.MathUtils.lerp(lungeBlend, isLunge ? 1 : 0, Math.min(1, clampedDt * 11.0));
      fleeBlend = THREE.MathUtils.lerp(fleeBlend, isFlee ? 1 : 0, Math.min(1, clampedDt * 8.0));
      stunBlend = THREE.MathUtils.lerp(stunBlend, isStunned ? 1 : 0, Math.min(1, clampedDt * 10.0));

      const effSpeed = Math.max(isLunge ? 9.5 : isChase ? 4.8 : isFlee ? 5.2 : 0, speed);
      walkPhase +=
        clampedDt * (effSpeed * (mode === 'giant' ? 0.85 : mode === 'crawler' ? 1.9 : 1.35));

      // Histerese limpa para caminhada (impede flicker idle <-> walk em micro-oscilações de rede!)
      if (speed > 0.42) isWalkingHyst = true;
      else if (speed < 0.18) isWalkingHyst = false;

      // 1. Atualiza AnimationMixer blindado com pools de variantes + watchdog anti-A-pose!
      const mixerAllowed = boneDriver?.shouldUpdateMixer ? boneDriver.shouldUpdateMixer(state) : true;
      if (mixer && mixerAllowed) {
        boneDriver?.beforeMixer?.(state);

        const curIdle = idlePool[idleVariantIdx] ?? idlePool[0] ?? walkAction ?? runAction;
        const curAttack = attackPool[attackVariantIdx] ?? attackPool[0] ?? null;
        const curSpecial = specialPool[specialVariantIdx] ?? specialPool[0] ?? null;

        let targetAction: THREE.AnimationAction | null = curIdle;
        if (isAttack && curAttack) {
          targetAction = curAttack;
        } else if (isWindup && curSpecial) {
          targetAction = curSpecial;
        } else if (isLunge && (lungeAction || curSpecial)) {
          targetAction = lungeAction ?? curSpecial;
        } else if (isChase || isLunge || isFlee) {
          targetAction = runAction;
        } else if (isStalk && stalkAction) {
          targetAction = stalkAction;
        } else if (isWalkingHyst) {
          targetAction = walkAction;
        }

        const singleClipOnly = walkAction === idlePool[0] && runAction === walkAction;
        const clipSpeed = isStunned
          ? 0.25
          : isAttack
            ? 1.35
            : isLunge
              ? 1.4
              : isWindup
                ? 1.0
                : isChase || isFlee
                  ? 1.22
                  : isStalk
                    ? isWalkingHyst
                      ? 0.8
                      : singleClipOnly
                        ? 0.35
                        : 0.65
                    : isWalkingHyst
                      ? THREE.MathUtils.clamp(speed / 3.0, 0.72, 1.15)
                      : singleClipOnly
                        ? 0.28
                        : 0.82;

        if (isAttack && attackPool.length > 1) {
          attackCycleTimer += clampedDt * clipSpeed;
          const curDur = Math.max(0.45, attackPool[attackVariantIdx]?.getClip().duration ?? 0.9);
          if (attackCycleTimer >= curDur * 0.92) {
            attackCycleTimer = 0;
            attackVariantIdx = (attackVariantIdx + 1) % attackPool.length;
          }
        }

        if (targetAction && targetAction !== activeAction) {
          activeAction = crossfadeAction(activeAction, targetAction, 0.16, 1.0);
        } else {
          ensureActionAlive(activeAction, 1.0);
        }
        mixer.update(clampedDt * clipSpeed);
      }

      // 2. Executa driver procedural de ossos em espaço do modelo (ou overlay aditivo específico!)
      if (boneDriver) {
        boneDriver.afterMixer({
          dtSec: clampedDt,
          timeSec: rawT,
          state,
          speed: effSpeed,
          distToPlayer,
          twitch: effTwitch,
          walkPhase,
          seed,
        });
      }

      // 3. Atualiza uniforms do shader GPU uncanny (para todos os modelos estáticos!)
      if (uncannyUniforms) {
        uncannyUniforms.uUncannyTime.value = t;
        uncannyUniforms.uUncannyMove.value = THREE.MathUtils.clamp(effSpeed / 6.5, 0, 1);
        uncannyUniforms.uUncannyAggro.value = aggroBlend;
        uncannyUniforms.uUncannyWindup.value = windupBlend;
        uncannyUniforms.uUncannyStalk.value = stalkBlend;
        uncannyUniforms.uUncannyTwitch.value = effTwitch;
        uncannyUniforms.uUncannyAttack.value = attackBlend;
        uncannyUniforms.uUncannyLunge.value = lungeBlend;
        uncannyUniforms.uUncannyFlee.value = fleeBlend;
        uncannyUniforms.uUncannyStun.value = stunBlend;
      }

      // 4. Coreografia corporal do pivot:
      //    - Em GLBs com animação esquelética real (`hasRealSkeletalAnim`), mantém os pés plantados no chão
      //      sem balanço artificial exagerado (apenas submersão, flutuação real, leve recuo de windup e stun!).
      const submergeDrop = -submergeBlend * opts.height * 0.54;
      const windupShakeX = windupBlend * Math.sin(t * 36) * (hasRealSkeletalAnim ? 0.018 : 0.045);
      const lungePitch = isLunge ? 0.14 : isAttack ? 0.12 : 0;

      if (isStunned) {
        pivot.position.set(Math.sin(t * 24) * 0.04, yBase - 0.1, 0);
        pivot.rotation.set(-0.18, 0, Math.sin(t * 14) * 0.12);
        return;
      }

      if (hasRealSkeletalAnim) {
        if (mode === 'floating') {
          pivot.position.set(
            windupShakeX,
            yBase + submergeDrop + Math.sin(t * (aggressive ? 3.8 : 2.2)) * 0.14,
            0,
          );
          pivot.rotation.set(
            (aggressive ? 0.1 : 0.02) + lungePitch * 0.5 - windupBlend * 0.1,
            0,
            Math.sin(t * 2.0) * 0.05,
          );
        } else if (mode === 'aquatic') {
          pivot.position.set(windupShakeX, yBase + submergeDrop + Math.sin(t * 2.2) * 0.05, 0);
          pivot.rotation.set(lungePitch * 0.4 - windupBlend * 0.08, 0, 0);
        } else {
          // Mantém o esqueleto animado 100% firme no piso — deixa o AnimationMixer / BoneDriver brilhar!
          pivot.position.set(windupShakeX, yBase + submergeDrop, 0);
          pivot.rotation.set(
            (isLunge ? 0.09 : 0) - windupBlend * 0.06,
            0,
            0,
          );
        }
        return;
      }

      if (mode === 'floating') {
        pivot.position.set(
          Math.sin(t * 2.1) * 0.1 + windupShakeX,
          yBase + submergeDrop + Math.sin(t * (aggressive ? 4.2 : 2.4)) * 0.16,
          0,
        );
        pivot.rotation.set(
          (aggressive ? 0.16 : 0.04) + lungePitch - windupBlend * 0.16,
          Math.sin(t * 1.5) * 0.08,
          Math.sin(t * 2.4) * (0.07 + aggroBlend * 0.05),
        );
      } else if (mode === 'aquatic') {
        const swimFreq = aggressive ? 5.2 : 2.2;
        pivot.position.set(
          Math.sin(t * swimFreq * 0.5) * 0.06 + windupShakeX,
          yBase + submergeDrop + Math.sin(t * 2.2) * 0.09,
          0,
        );
        pivot.rotation.set(
          (aggressive ? 0.1 : 0.02) + lungePitch - windupBlend * 0.16,
          Math.sin(t * swimFreq) * (0.1 + aggroBlend * 0.05),
          Math.cos(t * swimFreq) * 0.05,
        );
      } else if (mode === 'crawler') {
        const freq = isLunge ? 11.0 : aggressive ? 8.5 : 3.6;
        const moving = isWalkingHyst || aggressive;
        pivot.position.set(
          windupShakeX,
          yBase + submergeDrop + (moving ? Math.abs(Math.sin(t * freq)) * 0.04 : 0),
          0,
        );
        pivot.rotation.set(
          (aggressive ? 0.1 : 0.02) + lungePitch * 0.6 - windupBlend * 0.12,
          Math.sin(t * freq) * (moving ? 0.07 : 0.02),
          Math.sin(t * freq * 0.5) * (moving ? 0.06 : 0.015),
        );
      } else if (mode === 'ceiling') {
        pivot.position.set(windupShakeX, yBase + submergeDrop + Math.sin(t * 2.4) * 0.06, 0);
        pivot.rotation.set(
          lungePitch * 0.5,
          Math.sin(t * (aggressive ? 3.2 : 1.3)) * 0.14,
          Math.sin(t * (aggressive ? 4.8 : 2.4)) * 0.08,
        );
      } else if (mode === 'giant') {
        const stride = aggressive ? 4.2 : 2.0;
        const moving = isWalkingHyst || aggressive;
        pivot.position.set(
          windupShakeX,
          yBase + submergeDrop + (moving ? Math.abs(Math.sin(t * stride)) * 0.07 : 0),
          0,
        );
        pivot.rotation.set(
          (aggressive ? 0.08 : 0.02) + lungePitch * 0.4 - windupBlend * 0.1,
          0,
          Math.sin(t * stride) * (moving ? 0.04 : 0.01),
        );
      } else if (mode === 'glide') {
        pivot.position.set(
          windupShakeX,
          yBase + submergeDrop + Math.sin(t * 1.6) * 0.02,
          0,
        );
        pivot.rotation.set(
          (isChase || isLunge ? 0.08 : 0.01) + lungePitch * 0.4 - windupBlend * 0.08,
          0,
          Math.sin(t * 1.2) * 0.03,
        );
      } else if (mode === 'stopmotion') {
        const moving = isWalkingHyst || aggressive;
        pivot.position.set(
          moving ? Math.sin(t * 7.0) * 0.04 : 0,
          yBase + submergeDrop + (moving ? Math.abs(Math.sin(t * 6.5)) * 0.08 : 0),
          0,
        );
        pivot.rotation.set(
          (aggressive ? 0.1 : 0.02) + lungePitch * 0.4,
          Math.sin(t * 4.5) * 0.1,
          Math.sin(t * 6.5) * (moving ? 0.1 : 0.03),
        );
      } else {
        const freq = isLunge ? 9.0 : aggressive ? 7.2 : 3.0;
        const moving = isWalkingHyst || aggressive;
        const asymBob = moving ? Math.abs(Math.sin(t * freq)) * 0.05 : 0;
        pivot.position.set(
          windupShakeX,
          yBase + submergeDrop + asymBob - stalkBlend * 0.1,
          0,
        );
        pivot.rotation.set(
          (aggressive ? 0.1 : 0.02) + lungePitch * 0.5 - windupBlend * 0.1,
          0,
          moving ? Math.sin(t * freq) * 0.05 : 0,
        );
      }
    },
    updateDeath(dtSec, timeSec, ctx) {
      if (!deathStarted) {
        deathStarted = true;
        if (mixer && dieAction) {
          activeAction?.fadeOut(0.1);
          dieAction.enabled = true;
          dieAction.paused = false;
          dieAction.reset().setEffectiveWeight(1).play();
          activeAction = dieAction;
        }
      }
      if (mixer && dieAction) {
        mixer.update(dtSec);
      }
      const p = Math.min(1, ctx.elapsed / ctx.duration);
      boneDriver?.onDeath?.({ progress: p, timeSec, fallDir: ctx.fallDir, seed });

      if (uncannyUniforms) {
        uncannyUniforms.uUncannyTime.value = timeSec + seed;
        uncannyUniforms.uUncannyTwitch.value = Math.max(0, 1 - ctx.elapsed / (ctx.duration * 0.65));
        uncannyUniforms.uUncannyAggro.value = 0;
        uncannyUniforms.uUncannyWindup.value = 0;
        uncannyUniforms.uUncannyAttack.value = 0;
        uncannyUniforms.uUncannyLunge.value = 0;
        uncannyUniforms.uUncannyFlee.value = 0;
        uncannyUniforms.uUncannyStun.value = 0;
      }

      const bloody = opts.bloodOnDeath ?? true;

      if (!deathBurstDone && ctx.elapsed >= 0.02) {
        deathBurstDone = true;
        if (bloody) {
          ctx.spawnBlood(ctx.x, Math.min(2.2, opts.height * 0.55), ctx.z, 12, true);
          ctx.spawnPool(ctx.x, ctx.z, Math.min(1.8, 0.9 + opts.height * 0.18));
        } else {
          ctx.spawnAsh(ctx.x, Math.min(2.0, opts.height * 0.5), ctx.z, 0.75, 14);
        }
      }

      // Se o GLB já possui clipe de morte real (`dieAction`), só aplica o encolhimento final suave
      if (dieAction) {
        if (p > 0.68) {
          const s = Math.max(0.04, 1 - (p - 0.68) / 0.32);
          pivot.scale.setScalar(s);
        }
        return;
      }

      switch (deathStyle) {
        case 'convulse_collapse': {
          if (p < 0.32) {
            const k = p / 0.32;
            pivot.rotation.set(
              -0.28 * k,
              Math.sin(timeSec * 38) * 0.22,
              Math.sin(timeSec * 46) * 0.28,
            );
            pivot.position.y = yBase + Math.sin(timeSec * 52) * 0.05;
          } else {
            const f = Math.min(1, (p - 0.32) / 0.38);
            const ease = f * f;
            pivot.rotation.x = ease * (Math.PI / 2) * ctx.fallDir;
            pivot.rotation.z = ease * 0.35 + (1 - f) * Math.sin(timeSec * 34) * 0.15;
            pivot.position.y = yBase - ease * 0.28;
          }
          if (p > 0.7) pivot.scale.setScalar(Math.max(0.04, 1 - (p - 0.7) / 0.3));
          break;
        }

        case 'melt_sink': {
          const sink = p * p;
          pivot.position.y = yBase - sink * opts.height * 0.88;
          pivot.rotation.y = p * 1.45 * ctx.fallDir;
          pivot.rotation.z = Math.sin(timeSec * 24) * 0.12 * (1 - p);
          pivot.scale.set(1 + p * 0.24, Math.max(0.06, 1 - sink * 0.85), 1 + p * 0.24);
          break;
        }

        case 'shatter_twitch': {
          const qp = Math.floor(p * 12) / 12;
          if (p < 0.4) {
            pivot.rotation.set(Math.sin(qp * 45) * 0.32, qp * 2.2, Math.cos(qp * 38) * 0.38);
          } else {
            const f = (p - 0.4) / 0.6;
            pivot.scale.set(1 + f * 0.35, Math.max(0.05, 1 - f * 0.94), 1 + f * 0.35);
            pivot.position.y = yBase - f * 0.2;
          }
          break;
        }

        case 'aerial_plummet': {
          const f = Math.min(1, p / 0.58);
          pivot.position.y = yBase * (1 - f * f);
          pivot.rotation.set(
            f * (Math.PI * 0.62),
            p * 4.5,
            Math.sin(timeSec * 30) * 0.35 * (1 - f),
          );
          if (p > 0.65) pivot.scale.setScalar(Math.max(0.04, 1 - (p - 0.65) / 0.35));
          break;
        }

        case 'serpent_coil': {
          const thrash = (1 - p) * Math.sin(timeSec * 26);
          pivot.rotation.set(
            Math.min(1, p * 1.4) * (Math.PI * 0.45),
            thrash * 0.55,
            thrash * 0.35,
          );
          pivot.position.y = yBase - Math.min(1, p * 1.3) * 0.35;
          if (p > 0.6) pivot.scale.setScalar(Math.max(0.04, 1 - (p - 0.6) / 0.4));
          break;
        }

        case 'heavy_topple': {
          const fall = Math.min(1, p / 0.72);
          const accel = fall * fall * fall;
          pivot.rotation.x = accel * (Math.PI / 2) * ctx.fallDir;
          pivot.rotation.z = Math.sin(timeSec * 18) * 0.06 * (1 - fall);
          pivot.position.y = yBase - accel * 0.4;
          if (p > 0.76) pivot.scale.setScalar(Math.max(0.04, 1 - (p - 0.76) / 0.24));
          break;
        }
      }
    },
  };
}

export function makeEntityMat(
  hex: number,
  emissiveHex = 0x000000,
  emissiveIntensity = 0,
): THREE.MeshLambertMaterial {
  if (emissiveIntensity <= 0) return getCachedPS1Lambert(hex);
  return applyPS1Material(
    new THREE.MeshLambertMaterial({
      color: hex,
      emissive: emissiveHex,
      emissiveIntensity,
    }),
  );
}

export function addEyePair(
  parent: THREE.Object3D,
  xOff: number,
  y: number,
  z: number,
  radius: number,
  colorHex: number,
): void {
  const mat = new THREE.MeshBasicMaterial({ color: colorHex });
  const geo = new THREE.SphereGeometry(radius, 6, 5);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(geo, mat);
    eye.position.set(s * xOff, y, z);
    parent.add(eye);
  }
}

export function defaultMonsterDeath(
  pivot: THREE.Group,
  ctx: EntityDeathContext,
  bloodColor = true,
): void {
  const p = Math.min(1, ctx.elapsed / ctx.duration);
  const fall = Math.min(1, p / 0.55);
  pivot.rotation.x = fall * (Math.PI / 2) * ctx.fallDir;
  pivot.position.y = -fall * 0.28;
  if (p > 0.45) {
    const shrink = 1 - (p - 0.45) / 0.55;
    pivot.scale.setScalar(Math.max(0.05, shrink));
  }
  if (ctx.elapsed < 0.08) {
    if (bloodColor) {
      ctx.spawnBlood(ctx.x, 1.1, ctx.z, 10, true);
      ctx.spawnPool(ctx.x, ctx.z, 1.15);
    } else {
      ctx.spawnAsh(ctx.x, 0.9, ctx.z, 0.7, 12);
    }
  }
}

export interface BipedRigSpec {
  height?: number;
  bodyHex: number;
  limbHex?: number;
  headHex?: number;
  eyeHex?: number;
  emissiveHex?: number;
  emissiveIntensity?: number;
  torsoW?: number;
  torsoH?: number;
  torsoD?: number;
  headRadius?: number;
  armLen?: number;
  legLen?: number;
  stopMotion?: boolean;
  bloodOnDeath?: boolean;
}

/** Constrói um rig humanoide articulado PS1 reutilizável com variações de proporção e animação. */
export function buildArticulatedBipedRig(
  spec: BipedRigSpec,
  decorate?: (parts: {
    pivot: THREE.Group;
    torso: THREE.Group;
    head: THREE.Group;
    armL: THREE.Group;
    armR: THREE.Group;
    legL: THREE.Group;
    legR: THREE.Group;
  }) => ((dtSec: number, timeSec: number, state: string, speed: number) => void) | void,
): EntityRig {
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const bodyMat = makeEntityMat(spec.bodyHex, spec.emissiveHex ?? 0, spec.emissiveIntensity ?? 0);
  const limbMat = makeEntityMat(
    spec.limbHex ?? spec.bodyHex,
    spec.emissiveHex ?? 0,
    (spec.emissiveIntensity ?? 0) * 0.8,
  );
  const headMat = makeEntityMat(
    spec.headHex ?? spec.bodyHex,
    spec.emissiveHex ?? 0,
    spec.emissiveIntensity ?? 0,
  );

  const legLen = spec.legLen ?? 0.95;
  const torsoH = spec.torsoH ?? 0.85;
  const torsoW = spec.torsoW ?? 0.44;
  const torsoD = spec.torsoD ?? 0.26;
  const armLen = spec.armLen ?? 0.9;
  const headR = spec.headRadius ?? 0.22;

  const legGeo = new THREE.CylinderGeometry(0.085, 0.065, legLen, 6);
  const legL = new THREE.Group();
  legL.position.set(-torsoW * 0.34, legLen, 0);
  const legLMesh = new THREE.Mesh(legGeo, limbMat);
  legLMesh.position.y = -legLen * 0.5;
  legL.add(legLMesh);

  const legR = new THREE.Group();
  legR.position.set(torsoW * 0.34, legLen, 0);
  const legRMesh = new THREE.Mesh(legGeo, limbMat);
  legRMesh.position.y = -legLen * 0.5;
  legR.add(legRMesh);

  const torso = new THREE.Group();
  torso.position.set(0, legLen, 0);
  const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(torsoW, torsoH, torsoD), bodyMat);
  torsoMesh.position.y = torsoH * 0.5;
  torso.add(torsoMesh);

  const armGeo = new THREE.CylinderGeometry(0.068, 0.052, armLen, 6);
  const armL = new THREE.Group();
  armL.position.set(-torsoW * 0.62, torsoH * 0.9, 0);
  const armLMesh = new THREE.Mesh(armGeo, limbMat);
  armLMesh.position.y = -armLen * 0.5;
  armL.add(armLMesh);

  const armR = new THREE.Group();
  armR.position.set(torsoW * 0.62, torsoH * 0.9, 0);
  const armRMesh = new THREE.Mesh(armGeo, limbMat);
  armRMesh.position.y = -armLen * 0.5;
  armR.add(armRMesh);

  const head = new THREE.Group();
  head.position.set(0, torsoH + headR * 0.85, 0.02);
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headR, 9, 8), headMat);
  head.add(headMesh);
  if (spec.eyeHex !== undefined) {
    addEyePair(head, headR * 0.4, headR * 0.12, headR * 0.86, headR * 0.18, spec.eyeHex);
  }

  torso.add(armL, armR, head);
  pivot.add(legL, legR, torso);

  const customUpdater = decorate?.({ pivot, torso, head, armL, armR, legL, legR });

  if (spec.height) {
    pivot.scale.setScalar(spec.height / (legLen + torsoH + headR * 1.8));
  }

  return {
    root,
    deathDuration: 1.5,
    update(dtSec, timeSec, state, speed) {
      const t = spec.stopMotion ? Math.floor(timeSec * 6.5) / 6.5 : timeSec;
      const isChase = isAggressiveEntityState(state);
      const freq = isChase ? 8.5 : 3.2;
      const amp = Math.min(0.9, 0.25 + speed * 0.07);

      if (state === 'stunned') {
        torso.rotation.x = 0.45;
        head.rotation.z = Math.sin(t * 14) * 0.25;
      } else if (speed > 0.25) {
        legL.rotation.x = Math.sin(t * freq) * amp;
        legR.rotation.x = -Math.sin(t * freq) * amp;
        armL.rotation.x = (isChase ? -1.1 : -0.3) - Math.sin(t * freq) * amp * 0.7;
        armR.rotation.x = (isChase ? -1.1 : -0.3) + Math.sin(t * freq) * amp * 0.7;
        torso.rotation.x = isChase ? 0.22 : 0.05;
        torso.position.y = legLen + Math.abs(Math.sin(t * freq)) * 0.08;
      } else {
        legL.rotation.x = 0;
        legR.rotation.x = 0;
        armL.rotation.x = Math.sin(t * 1.5) * 0.08;
        armR.rotation.x = -Math.sin(t * 1.5) * 0.08;
        torso.rotation.x = Math.sin(t * 1.8) * 0.04;
        torso.position.y = legLen;
      }
      customUpdater?.(dtSec, t, state, speed);
    },
    updateDeath(_dtSec, _timeSec, ctx) {
      defaultMonsterDeath(pivot, ctx, spec.bloodOnDeath ?? true);
    },
  };
}
