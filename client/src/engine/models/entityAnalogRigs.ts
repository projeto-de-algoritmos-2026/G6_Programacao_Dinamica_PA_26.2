import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { getSmilerPhotoTexture, getSoftShadowDiscTexture } from '../TextureFactory.js';
import {
  getCachedPS1Lambert,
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

let cachedGlitchCanvas: {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  lastUpdate: number;
  frame: number;
} | null = null;

function getVhsGlitchTexture(timeSec: number): THREE.CanvasTexture {
  if (!cachedGlitchCanvas) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;
    cachedGlitchCanvas = { canvas, ctx, tex, lastUpdate: -1, frame: 0 };
  }
  if (timeSec - cachedGlitchCanvas.lastUpdate > 0.065) {
    cachedGlitchCanvas.lastUpdate = timeSec;
    cachedGlitchCanvas.frame++;
    const { ctx, frame } = cachedGlitchCanvas;
    ctx.clearRect(0, 0, 64, 96);

    for (let y = 4; y < 92; y += 3) {
      const w = y < 26 ? 22 : y < 60 ? 36 : 24;
      const sliceShift = Math.sin(y * 0.25 + frame * 1.9) * 8 + (Math.random() - 0.5) * 10;
      const x = 32 - w / 2 + sliceShift;
      const roll = Math.random();
      ctx.fillStyle =
        roll < 0.24
          ? 'rgba(239, 68, 68, 0.94)'
          : roll < 0.38
            ? 'rgba(255, 255, 255, 0.88)'
            : 'rgba(10, 4, 8, 0.94)';
      ctx.fillRect(x, y, w + (Math.random() - 0.5) * 8, 3);
    }

    if (frame % 23 === 0) {
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 16px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('RUN', 32, 52);
    } else {
      ctx.fillStyle = Math.random() > 0.25 ? '#ffffff' : '#ef4444';
      ctx.fillRect(21, 16, 6, 4);
      ctx.fillRect(37, 16, 6, 4);
    }
    cachedGlitchCanvas.tex.needsUpdate = true;
  }
  return cachedGlitchCanvas.tex;
}

interface ShadowCrowdClips {
  idle: THREE.AnimationClip;
  stalk: THREE.AnimationClip;
  walk: THREE.AnimationClip;
  run: THREE.AnimationClip;
  windup: THREE.AnimationClip;
  attack1: THREE.AnimationClip;
  attack2: THREE.AnimationClip;
  kick: THREE.AnimationClip;
  stunned: THREE.AnimationClip;
}

let cachedShadowClips: ShadowCrowdClips | null = null;
function getShadowCrowdClips(): ShadowCrowdClips | null {
  if (cachedShadowClips) return cachedShadowClips;
  const animGltf = gltfCache.get('player');
  if (!animGltf) return null;

  const retarget = (clipName: string): THREE.AnimationClip | null => {
    const raw = animGltf.animations.find((c) => c.name === clipName);
    if (!raw) return null;
    const tracks: THREE.KeyframeTrack[] = [];
    for (const tr of raw.tracks) {
      if (!tr.name.endsWith('.quaternion')) continue;
      if (
        tr.name.startsWith('PTL.') ||
        tr.name.startsWith('PTR.') ||
        tr.name.startsWith('PT.') ||
        tr.name.startsWith('FootL.') ||
        tr.name.startsWith('FootR.')
      ) {
        continue;
      }
      const cloned = tr.clone();
      if (cloned.name.startsWith('Body.')) {
        cloned.name = cloned.name.replace(/^Body\./, 'Hips.');
      }
      tracks.push(cloned);
    }
    return new THREE.AnimationClip(raw.name, raw.duration, tracks);
  };

  const walk = retarget('CharacterArmature|Walk') || retarget('CharacterArmature|Run');
  const run = retarget('CharacterArmature|Run') || walk;
  if (!walk || !run) return null;
  const idle = retarget('CharacterArmature|Idle_Neutral') || walk;
  const stalk = retarget('CharacterArmature|Wave') || idle;
  const windup = retarget('CharacterArmature|Idle_Sword') || retarget('CharacterArmature|HitRecieve') || idle;
  const attack1 = retarget('CharacterArmature|Punch_Left') || run;
  const attack2 = retarget('CharacterArmature|Punch_Right') || attack1;
  const kick = retarget('CharacterArmature|Kick_Left') || attack2;
  const stunned = retarget('CharacterArmature|HitRecieve') || idle;
  cachedShadowClips = { idle, stalk, walk, run, windup, attack1, attack2, kick, stunned };
  return cachedShadowClips;
}

/**
 * 3. SHADOW CROWD (Os Vultos — 3 Ecos Temporais Animados Esqueleticamente!):
 * - Vivo: reprodução esquelética fluida em 60 FPS nos 3 ecos defasados no tempo, com reset de
 *   restQuat antes do mixer (ZERO acúmulo/torção nos braços ou cabeça!) e braços estendendo ao caçar.
 * - Morte Única (2.65s — "Desincronização Temporal & Dispersão dos 3 Ecos"):
 *   Os 3 ecos rasgam-se em direções radiais opostas esticando para o alto; os dois ecos externos
 *   evaporam primeiro enquanto o núcleo ajoelha-se colapsando e seus 2 olhos brancos apagam por último!
 */
export function createShadowCrowdRig(): EntityRig {
  const glb = createGLBEntityRig('monster_shadow_crowd', {
    height: 2.85,
    animMode: 'giant',
    deathStyle: 'melt_sink',
    twitchRate: 1.1,
    clipMap: {
      idle: /\|idle$/i,
      stalk: /\|walk$/i,
      walk: /\|walk$/i,
      run: /\|walk$/i,
      lunge: /\|grab$/i,
      attack: [/\|attack1$/i, /\|attack2$/i, /\|stomp1$/i, /\|stomp2$/i],
      special: /\|roar$/i,
      die: null,
    },
    emissiveColor: 0x100e18,
    emissiveIntensity: 0.2,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const swatGltf = gltfCache.get('player_swat');
  const clips = getShadowCrowdClips();

  type ShadowMode = 'idle' | 'stalk' | 'walk' | 'run' | 'windup' | 'attack1' | 'attack2' | 'kick' | 'stunned';
  interface ShadowEcho {
    group: THREE.Group;
    mixer: THREE.AnimationMixer | null;
    acts: Partial<Record<ShadowMode, THREE.AnimationAction>>;
    active: ShadowMode;
    headBone: THREE.Object3D | null;
    armL: THREE.Object3D | null;
    armR: THREE.Object3D | null;
    restHead: THREE.Quaternion | null;
    restArmL: THREE.Quaternion | null;
    restArmR: THREE.Quaternion | null;
    phaseOffset: number;
    eyesGroup: THREE.Group | null;
  }

  const echoes: ShadowEcho[] = [];
  const tmpEuler = new THREE.Euler();
  const tmpQuat = new THREE.Quaternion();

  for (let i = 0; i < 3; i++) {
    const g = new THREE.Group();
    let mixer: THREE.AnimationMixer | null = null;
    const acts: Partial<Record<ShadowMode, THREE.AnimationAction>> = {};
    let headBone: THREE.Object3D | null = null;
    let armL: THREE.Object3D | null = null;
    let armR: THREE.Object3D | null = null;
    let restHead: THREE.Quaternion | null = null;
    let restArmL: THREE.Quaternion | null = null;
    let restArmR: THREE.Quaternion | null = null;
    let eyesGroup: THREE.Group | null = null;

    if (swatGltf) {
      const m = SkeletonUtils.clone(swatGltf.scene);
      m.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.frustumCulled = false;
          mesh.material = new THREE.MeshBasicMaterial({
            color: i === 0 ? 0x050508 : 0x0e0b18,
            transparent: true,
            opacity: i === 0 ? 0.9 : 0.44,
            depthWrite: i === 0,
          });
        }
      });
      normalizeModelToHeight(m, 2.18 + i * 0.08);
      m.scale.x *= 0.82;
      g.add(m);

      headBone = m.getObjectByName('Head') || null;
      armL = m.getObjectByName('UpperArmL') || null;
      armR = m.getObjectByName('UpperArmR') || null;
      restHead = headBone ? headBone.quaternion.clone() : null;
      restArmL = armL ? armL.quaternion.clone() : null;
      restArmR = armR ? armR.quaternion.clone() : null;

      if (clips) {
        mixer = new THREE.AnimationMixer(m);
        acts.idle = mixer.clipAction(clips.idle);
        acts.stalk = mixer.clipAction(clips.stalk);
        acts.walk = mixer.clipAction(clips.walk);
        acts.run = mixer.clipAction(clips.run);
        acts.windup = mixer.clipAction(clips.windup);
        acts.attack1 = mixer.clipAction(clips.attack1);
        acts.attack2 = mixer.clipAction(clips.attack2);
        acts.kick = mixer.clipAction(clips.kick);
        acts.stunned = mixer.clipAction(clips.stunned);
        acts.walk.reset().setEffectiveWeight(1).play();
        mixer.update(i * 0.35 + 0.05);
      }
    }

    if (i === 0) {
      eyesGroup = new THREE.Group();
      const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const eL = new THREE.Mesh(new THREE.SphereGeometry(0.032, 5, 5), eyeMat);
      eL.position.set(-0.07, 1.94, 0.18);
      const eR = eL.clone();
      eR.position.x = 0.07;
      eyesGroup.add(eL, eR);
      g.add(eyesGroup);
    }

    root.add(g);
    echoes.push({
      group: g,
      mixer,
      acts,
      active: 'walk',
      headBone,
      armL,
      armR,
      restHead,
      restArmL,
      restArmR,
      phaseOffset: i * 1.15,
      eyesGroup,
    });
  }

  let desyncBurstDone = false;

  return {
    root,
    deathDuration: 2.65,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack';
      const isLunge = state === 'lunge';
      const isStalk = state === 'stalk';
      const isFlee = state === 'flee';
      const stunned = state === 'stunned';
      const closeness = Math.max(0, 1 - distToPlayer / 9.0);

      echoes.forEach((e, idx) => {
        // Restaura pose base antes do mixer.update para impedir acúmulo de rotação!
        if (e.headBone && e.restHead) e.headBone.quaternion.copy(e.restHead);
        if (e.armL && e.restArmL) e.armL.quaternion.copy(e.restArmL);
        if (e.armR && e.restArmR) e.armR.quaternion.copy(e.restArmR);

        if (e.mixer) {
          let nextMode: ShadowMode = 'walk';
          if (stunned) {
            nextMode = 'stunned';
          } else if (isAttack) {
            const combo = (Math.floor(timeSec * 2.1) + idx) % 3;
            nextMode = combo === 0 ? 'attack1' : combo === 1 ? 'attack2' : 'kick';
          } else if (isWindup) {
            nextMode = 'windup';
          } else if (chasing || isFlee) {
            nextMode = 'run';
          } else if (isStalk && speed < 0.35) {
            nextMode = idx === 0 ? 'stalk' : 'idle';
          } else if (speed < 0.3) {
            nextMode = 'idle';
          }

          const ts = stunned
            ? 0.45
            : isAttack
              ? 1.5 + idx * 0.1
              : isLunge
                ? 1.55
                : chasing || isFlee
                  ? 1.25 + idx * 0.12
                  : nextMode === 'stalk'
                    ? 0.65
                    : 0.88;

          if (nextMode !== e.active) {
            const prevA = e.acts[e.active] ?? null;
            const nextA = e.acts[nextMode] ?? null;
            e.active = nextMode;
            crossfadeAction(prevA, nextA, 0.15, ts);
          } else {
            ensureActionAlive(e.acts[e.active] ?? null, ts);
          }
          // Sempre atualiza mixer (mesmo em stunned com HitRecieve lento -> ZERO snap em T-pose!)
          e.mixer.update(dtSec * (1.0 - idx * 0.08));
        }

        // Sobreposição controlada (aplicada 1x após mixer.update — sem girar infinito!)
        if (chasing && !stunned && !isAttack) {
          const reach = (isLunge ? 0.92 : isWindup ? 0.35 : 0.55) + closeness * 0.48;
          if (e.armL) {
            tmpEuler.set(-reach, 0, -0.18);
            tmpQuat.setFromEuler(tmpEuler);
            e.armL.quaternion.multiply(tmpQuat);
          }
          if (e.armR) {
            tmpEuler.set(-reach, 0, 0.18);
            tmpQuat.setFromEuler(tmpEuler);
            e.armR.quaternion.multiply(tmpQuat);
          }
          if (e.headBone) {
            const snap =
              isWindup || Math.sin(timeSec * 31 + idx * 4) > 0.86
                ? Math.sin(timeSec * 52 + idx) * 0.4
                : Math.sin(timeSec * 4.5 + idx) * 0.15;
            tmpEuler.set(0, 0, snap);
            tmpQuat.setFromEuler(tmpEuler);
            e.headBone.quaternion.multiply(tmpQuat);
          }
        }

        if (idx === 0) {
          e.group.position.y = Math.sin(timeSec * 3.0) * 0.08;
          e.group.rotation.x = isLunge ? 0.25 : isWindup ? -0.16 : 0;
          e.group.rotation.z = stunned ? Math.sin(timeSec * 35) * 0.26 : Math.sin(timeSec * 3.8) * 0.06;
        } else {
          const spread = stunned
            ? 1.55
            : isWindup
              ? 0.26 + Math.sin(timeSec * 28 + idx) * 0.12
              : isAttack
                ? 0.34
                : chasing
                  ? 0.56 + Math.sin(timeSec * 4.8 + idx) * 0.32
                  : 0.38;
          const angle = timeSec * (idx === 1 ? 2.1 : -1.9) + idx * Math.PI;
          e.group.position.set(
            Math.cos(angle) * spread,
            Math.sin(timeSec * 3.5 + idx) * 0.12,
            Math.sin(angle) * spread * 0.65 - (chasing ? idx * 0.2 : 0) + (isLunge ? 0.28 : 0),
          );
          e.group.rotation.y = Math.sin(timeSec * 4.2 + idx) * 0.28;
        }
      });
    },
    updateDeath(dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p > 0.18 && !desyncBurstDone) {
        desyncBurstDone = true;
        ctx.spawnAsh(ctx.x, 1.3, ctx.z, 1.1, 14);
      }

      echoes.forEach((e, idx) => {
        if (e.headBone && e.restHead) e.headBone.quaternion.copy(e.restHead);
        if (e.armL && e.restArmL) e.armL.quaternion.copy(e.restArmL);
        if (e.armR && e.restArmR) e.armR.quaternion.copy(e.restArmR);
        e.mixer?.update(dtSec * Math.max(0.05, 0.55 * (1 - p)));

        if (idx === 0) {
          // Núcleo: estica-se para o céu num espasmo e desaba ajoelhado; olhos brancos piscam por último!
          if (p < 0.36) {
            const r = p / 0.36;
            e.group.scale.set(1 - r * 0.22, 1 + r * 0.28, 1 - r * 0.22);
            e.group.rotation.x = -r * 0.28;
            e.group.rotation.z = Math.sin(timeSec * 42) * 0.12;
          } else {
            const c = Math.min(1, (p - 0.36) / 0.64);
            const sink = c * c;
            e.group.position.y = -sink * 0.62;
            e.group.rotation.x = THREE.MathUtils.lerp(-0.28, 0.72, Math.min(1, c * 1.4));
            e.group.scale.set(Math.max(0.08, 0.78 * (1 - sink * 0.85)), Math.max(0.08, 1.28 * (1 - sink * 0.88)), Math.max(0.08, 0.78 * (1 - sink * 0.85)));
          }
          if (e.eyesGroup) {
            e.eyesGroup.visible = p < 0.86 || Math.sin(timeSec * 48) > 0;
          }
        } else {
          // Ecos temporais #1 e #2: rasgam-se para longe em espiral e evaporam em fumaça antes do núcleo!
          const dir = idx === 1 ? 1 : -1;
          const scatter = Math.min(1, p * 1.35);
          const ease = 1 - Math.pow(1 - scatter, 2);
          e.group.position.set(
            dir * (0.45 + ease * 1.85),
            ease * 0.65 + Math.sin(timeSec * 22 + idx) * 0.08,
            -ease * 0.9 * dir,
          );
          e.group.rotation.y = dir * ease * 2.2;
          const stretchY = 1 + ease * 0.75;
          const thin = Math.max(0.04, 1 - scatter * 0.92);
          e.group.scale.set(thin, stretchY * (1 - Math.max(0, p - 0.55) * 2), thin);
          e.group.visible = p < 0.76;
        }
      });
    },
  };
}

/**
 * 4. INVERTED CRAWLER (Ponte Invertida estilo O Exorcista — Barriga pra Cima!):
 * - Vivo: galope diagonal fluido de aranha em 60 FPS com 4 membros alternados, arco dorsal
 *   bombeando e cabeça invertida em convulsão mirando o jogador!
 * - Morte Única (2.75s — "Virada de Aranha & Espasmos das Patas no Ar"):
 *   Capota de costas com os 4 membros chutando freneticamente no ar como uma aranha tombada,
 *   desacelera em espasmos irregulares e encolhe todas as patas sobre o peito!
 */
export function createInvertedCrawlerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_inverted_crawler', {
    height: 1.55,
    animMode: 'crawler',
    deathStyle: 'convulse_collapse',
    twitchRate: 1.75,
    clipMap: {
      idle: /ArmatureAction/i,
      stalk: /ArmatureAction/i,
      walk: /ArmatureAction/i,
      run: /subjectAction|ArmatureAction/i,
      lunge: /subjectAction/i,
      attack: /subjectAction/i,
      die: null,
    },
    emissiveColor: 0x261212,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const swatGltf = gltfCache.get('player_swat');
  const getBone = (m: THREE.Object3D, a: string, b: string) =>
    m.getObjectByName(a) || m.getObjectByName(b) || null;

  let armL: THREE.Object3D | null = null;
  let armR: THREE.Object3D | null = null;
  let foreL: THREE.Object3D | null = null;
  let foreR: THREE.Object3D | null = null;
  let handL: THREE.Object3D | null = null;
  let handR: THREE.Object3D | null = null;
  let legL: THREE.Object3D | null = null;
  let legR: THREE.Object3D | null = null;
  let shinL: THREE.Object3D | null = null;
  let shinR: THREE.Object3D | null = null;
  let abdomen: THREE.Object3D | null = null;
  let torso: THREE.Object3D | null = null;
  let head: THREE.Object3D | null = null;

  if (swatGltf) {
    const model = SkeletonUtils.clone(swatGltf.scene);
    stylizePS1Model(model, {
      tintColor: 0x1e1717,
      tintStrength: 0.9,
      emissiveColor: 0x3b0909,
      emissiveIntensity: 0.24,
    });
    normalizeModelToHeight(model, 1.9);
    model.rotation.set(-Math.PI * 0.44, Math.PI, 0);
    model.position.set(0, 0.74, 0.35);
    pivot.add(model);

    armL = getBone(model, 'UpperArmL', 'UpperArm.L');
    armR = getBone(model, 'UpperArmR', 'UpperArm.R');
    foreL = getBone(model, 'LowerArmL', 'LowerArm.L');
    foreR = getBone(model, 'LowerArmR', 'LowerArm.R');
    handL = getBone(model, 'HandL', 'Hand.L');
    handR = getBone(model, 'HandR', 'Hand.R');
    legL = getBone(model, 'UpperLegL', 'UpperLeg.L');
    legR = getBone(model, 'UpperLegR', 'UpperLeg.R');
    shinL = getBone(model, 'LowerLegL', 'LowerLeg.L');
    shinR = getBone(model, 'LowerLegR', 'LowerLeg.R');
    abdomen = model.getObjectByName('Abdomen') || null;
    torso = model.getObjectByName('Torso') || null;
    head = model.getObjectByName('Head') || null;
  }

  let gaitPhase = Math.random() * 12;
  let kickPhase = 0;

  return {
    root,
    deathDuration: 2.75,
    update(dtSec, timeSec, state, speed) {
      if (state === 'stunned') {
        pivot.rotation.z = Math.sin(timeSec * 36) * 0.32;
        pivot.position.y = 0.08 + Math.abs(Math.sin(timeSec * 22)) * 0.12;
        if (armL && armR) {
          armL.rotation.x = 2.1 + Math.sin(timeSec * 26) * 0.5;
          armR.rotation.x = 2.1 - Math.sin(timeSec * 26) * 0.5;
        }
        return;
      }
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack';
      const isLunge = state === 'lunge';
      const isStalk = state === 'stalk';
      const isFlee = state === 'flee';
      const effSpeed = Math.max(isLunge ? 9.0 : chasing ? 6.4 : isFlee ? 6.8 : isStalk ? 0.4 : 2.1, speed);
      gaitPhase += dtSec * effSpeed * 2.55;

      // Movimento diagonal fluido e rápido em 60 FPS com 8 estados distintos!
      const diagA = Math.sin(gaitPhase);
      const diagB = Math.cos(gaitPhase);

      pivot.position.y = isWindup
        ? 0.26 + Math.sin(timeSec * 38) * 0.04
        : isLunge
          ? 0.34
          : isAttack
            ? 0.22
            : isStalk
              ? -0.14 + Math.sin(timeSec * 2.2) * 0.03
              : Math.abs(diagA) * (chasing ? 0.16 : 0.065);
      pivot.rotation.x = isAttack ? -0.35 : isLunge ? 0.22 : isWindup ? -0.18 : 0;
      pivot.rotation.z = isWindup ? Math.sin(timeSec * 46) * 0.14 : diagA * (chasing ? 0.16 : 0.075);

      if (abdomen) abdomen.rotation.x = (isWindup ? -0.52 : -0.26) + diagB * 0.13;
      if (torso) {
        torso.rotation.x = (isWindup ? -0.68 : isAttack ? -0.18 : -0.4) + diagA * 0.16;
        torso.rotation.y = diagB * 0.16;
      }
      if (armL && armR) {
        const swipe = isAttack ? Math.sin(timeSec * 24) * 1.15 : 0;
        const armAmp = isStalk ? 0.12 : chasing || isFlee ? 0.82 : 0.44;
        armL.rotation.x = (isAttack ? 0.85 : isLunge ? 2.25 : 1.72) + diagA * armAmp + swipe;
        armR.rotation.x = (isAttack ? 0.85 : isLunge ? 2.25 : 1.72) - diagA * armAmp - swipe;
        armL.rotation.z = 0.52 + Math.max(0, diagB) * 0.34 + (isWindup ? 0.3 : 0);
        armR.rotation.z = -0.52 - Math.max(0, -diagB) * 0.34 - (isWindup ? 0.3 : 0);
      }
      if (foreL && foreR) {
        foreL.rotation.x = -0.55 - Math.max(0, diagB) * 0.48;
        foreR.rotation.x = -0.55 - Math.max(0, -diagB) * 0.48;
      }
      if (handL && handR) {
        handL.rotation.x = 0.5 + diagA * 0.35;
        handR.rotation.x = 0.5 - diagA * 0.35;
      }
      if (legL && legR) {
        const legAmp = isStalk ? 0.1 : chasing || isFlee ? 0.76 : 0.4;
        legL.rotation.x = 1.15 - diagA * legAmp;
        legR.rotation.x = 1.15 + diagA * legAmp;
        legL.rotation.z = -0.18;
        legR.rotation.z = 0.18;
      }
      if (shinL && shinR) {
        shinL.rotation.x = -1.35 + Math.max(0, -diagB) * 0.55;
        shinR.rotation.x = -1.35 + Math.max(0, diagB) * 0.55;
      }
      if (head) {
        const snap = (isWindup || (chasing && Math.sin(timeSec * 47) > 0.84)) ? Math.sin(timeSec * 119) * 0.6 : 0;
        head.rotation.x = -0.95 + Math.sin(timeSec * 12) * 0.12;
        head.rotation.z = (isStalk ? Math.sin(timeSec * 1.4) * 1.25 : Math.sin(timeSec * (chasing ? 28 : 11)) * (chasing ? 0.38 : 0.14)) + snap;
      }
    },
    updateDeath(dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      // Desacelera chutes de frenético (24 rad/s) até espasmos fracos agonizantes!
      const kickSpeed = THREE.MathUtils.lerp(24, 3.5, Math.min(1, p * 1.15));
      kickPhase += dtSec * kickSpeed;
      const curl = Math.min(1, Math.max(0, (p - 0.32) / 0.48));
      const curlEase = curl * curl * (3 - 2 * curl);
      const flipEase = Math.min(1, p / 0.25);

      // Capota de costas / barriga para cima esmagado no chão!
      pivot.position.y = THREE.MathUtils.lerp(0.18, -0.28, flipEase) + Math.abs(Math.sin(kickPhase)) * 0.06 * (1 - curlEase);
      pivot.rotation.z = ctx.fallDir * flipEase * 0.55 + Math.sin(kickPhase * 0.7) * 0.18 * (1 - curlEase);
      pivot.rotation.x = flipEase * 0.22;

      const kickAmp = (1 - curlEase * 0.85) * 0.95;
      const kA = Math.sin(kickPhase) * kickAmp;
      const kB = Math.cos(kickPhase * 1.15) * kickAmp;

      // Braços e pernas chutam no ar e depois se enrolam apertados sobre o peito como aranha morta!
      if (armL && armR) {
        armL.rotation.x = THREE.MathUtils.lerp(0.35 + kA, -0.55 + kA * 0.25, curlEase);
        armR.rotation.x = THREE.MathUtils.lerp(0.35 - kB, -0.55 - kB * 0.25, curlEase);
        armL.rotation.z = THREE.MathUtils.lerp(0.65, -0.35, curlEase);
        armR.rotation.z = THREE.MathUtils.lerp(-0.65, 0.35, curlEase);
      }
      if (foreL && foreR) {
        foreL.rotation.x = THREE.MathUtils.lerp(-0.5 + kB * 0.5, -1.65, curlEase);
        foreR.rotation.x = THREE.MathUtils.lerp(-0.5 - kA * 0.5, -1.65, curlEase);
      }
      if (legL && legR) {
        legL.rotation.x = THREE.MathUtils.lerp(0.45 - kA, 1.35, curlEase);
        legR.rotation.x = THREE.MathUtils.lerp(0.45 + kB, 1.35, curlEase);
      }
      if (shinL && shinR) {
        shinL.rotation.x = THREE.MathUtils.lerp(-0.6 + kA * 0.5, -2.05, curlEase);
        shinR.rotation.x = THREE.MathUtils.lerp(-0.6 - kB * 0.5, -2.05, curlEase);
      }
      if (head) {
        head.rotation.z = ctx.fallDir * 0.85 + Math.sin(timeSec * 30) * 0.25 * (1 - curlEase);
        head.rotation.x = -0.35 - curlEase * 0.55;
      }

      if (p > 0.72) {
        const s = Math.max(0.08, 1 - ((p - 0.72) / 0.28) * 0.82);
        pivot.scale.set(s, s, s);
      }
    },
  };
}

/**
 * 6. CAMHEAD (Crânio Câmera de Vigilância — monster_crawler.glb 56 ossos + 7 clips):
 * - Vivo: 60 FPS reais alternando TouchWindow (varredura), Walk (patrulha), Scream (caça) e Grab (<4.5m),
 *   com correção do bug de `+=` infinito nos ossos `shutter`, `camera` e `jaw`!
 * - Morte Única (2.85s — "Curto-Circuito Óptico, Laser Apagando & Desligamento Mecânico"):
 *   Reproduz o clipe real `Ending` em câmera lenta enquanto o laser vermelho oscila louco soltando
 *   faíscas; o laser apaga de vez, a cabeça de câmera tomba pesada sem energia e o corpo desaba!
 */
export function createCamHeadRig(): EntityRig {
  const glb = createGLBEntityRig('monster_camhead', {
    height: 2.35,
    animMode: 'biped',
    shaderMode: 'broken_limp',
    rigParams: { armDropRad: 0.08, shoulderY: 0.68, shoulderX: 0.095, armMinY: 0.24 },
    deathStyle: 'shatter_twitch',
    twitchRate: 1.25,
    emissiveColor: 0x241616,
    emissiveIntensity: 0.24,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);

  const gltf = gltfCache.get('monster_crawler');
  let mixer: THREE.AnimationMixer | null = null;
  const acts: Record<string, THREE.AnimationAction | null> = {
    scan: null,
    walk: null,
    windup: null,
    grab: null,
    flee: null,
    ending: null,
  };
  let active = 'walk';
  let shutterBone: THREE.Object3D | null = null;
  let jawBone: THREE.Object3D | null = null;
  let cameraBone: THREE.Object3D | null = null;
  let restShutter: THREE.Euler | null = null;
  let restJaw: THREE.Euler | null = null;
  let restCamera: THREE.Euler | null = null;

  if (gltf) {
    const model = SkeletonUtils.clone(gltf.scene);
    stylizePS1Model(model, {
      emissiveColor: 0x260606,
      emissiveIntensity: 0.24,
    });
    normalizeModelToHeight(model, 2.2);
    pivot.add(model);

    shutterBone = model.getObjectByName('shutter') || null;
    jawBone = model.getObjectByName('jaw') || null;
    cameraBone = model.getObjectByName('camera') || null;
    restShutter = shutterBone ? shutterBone.rotation.clone() : null;
    restJaw = jawBone ? jawBone.rotation.clone() : null;
    restCamera = cameraBone ? cameraBone.rotation.clone() : null;

    mixer = new THREE.AnimationMixer(model);
    const find = (n: string) => THREE.AnimationClip.findByName(gltf.animations, n);
    const wClip = find('Walk') || gltf.animations[0];
    const tClip = find('TouchWindow') || wClip;
    // BehindMonitor (36 ossos móveis!) para windup em vez do Scream travado (2 ossos)!
    const wuClip = find('BehindMonitor') || find('Scream') || wClip;
    const gClip = find('Grab') || wuClip;
    const fClip = find('LeaveWindow') || wClip;
    const eClip = find('Ending') || fClip;

    if (tClip) acts.scan = mixer.clipAction(tClip);
    if (wClip) {
      acts.walk = mixer.clipAction(wClip);
      acts.walk.reset().setEffectiveWeight(1).play();
    }
    if (wuClip) acts.windup = mixer.clipAction(wuClip);
    if (gClip) acts.grab = mixer.clipAction(gClip);
    if (fClip) acts.flee = mixer.clipAction(fClip);
    if (eClip) acts.ending = mixer.clipAction(eClip);
  }

  const beam = new THREE.Mesh(
    new THREE.ConeGeometry(0.72, 5.8, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xff1e1e,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  beam.rotation.x = -Math.PI / 2;
  beam.position.set(0, 1.88, 2.95);
  pivot.add(beam);

  let deathStarted = false;
  let sparkDone = false;

  return {
    root,
    deathDuration: 2.85,
    update(dtSec, timeSec, state, speed, distToPlayer = 99) {
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isFlee = state === 'flee';

      if (shutterBone && restShutter) shutterBone.rotation.copy(restShutter);
      if (cameraBone && restCamera) cameraBone.rotation.copy(restCamera);
      if (jawBone && restJaw) jawBone.rotation.copy(restJaw);

      if (state === 'stunned') {
        beam.visible = Math.sin(timeSec * 42) > 0.4;
        pivot.rotation.z = Math.sin(timeSec * 34) * 0.22;
        ensureActionAlive(acts[active], 0.25);
        mixer?.update(dtSec * 0.25);
        return;
      }

      beam.visible = true;
      const panAngle = Math.sin(timeSec * (chasing ? 10 : 2.1)) * (chasing ? 0.26 : 0.38);
      beam.rotation.z = panAngle;
      (beam.material as THREE.MeshBasicMaterial).opacity = chasing
        ? 0.28 + Math.sin(timeSec * 28) * 0.14
        : 0.13;

      if (mixer) {
        // Walk acelerado na perseguição (pernas andando de verdade!), Grab no ataque/lunge, BehindMonitor no windup!
        const nextMode = isWindup
          ? 'windup'
          : isFlee
            ? 'flee'
            : chasing && (state === 'attack' || state === 'lunge' || distToPlayer < 4.2)
              ? 'grab'
              : chasing
                ? 'walk'
                : state === 'stalk' || speed < 0.25
                  ? 'scan'
                  : 'walk';

        const ts =
          nextMode === 'grab'
            ? 1.55
            : nextMode === 'windup'
              ? 1.35
              : nextMode === 'flee'
                ? 1.45
                : chasing
                  ? 1.68
                  : nextMode === 'scan'
                    ? 0.85
                    : 1.0;

        if (nextMode !== active) {
          const prevA = acts[active];
          const nextA = acts[nextMode];
          active = nextMode;
          crossfadeAction(prevA, nextA, 0.15, ts);
        } else {
          ensureActionAlive(acts[active], ts);
        }
        mixer.update(dtSec);
      }

      // Micro-cliques mecânicos limitados (sem acúmulo infinito!)
      if (shutterBone) {
        const click = isWindup || Math.sin(timeSec * (chasing ? 24 : 5)) > 0.75 ? 0.32 : 0;
        shutterBone.rotation.z += click;
      }
      if (cameraBone) {
        cameraBone.rotation.y += panAngle * 0.42;
      }
      if (jawBone && chasing) {
        jawBone.rotation.x += 0.24 + Math.abs(Math.sin(timeSec * 18)) * 0.26;
      }

      pivot.rotation.x = isWindup ? -0.15 : state === 'lunge' ? 0.24 : chasing ? 0.12 : 0;
      pivot.rotation.z = chasing ? Math.sin(timeSec * 14) * 0.075 : 0;
    },
    updateDeath(dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (!deathStarted) {
        deathStarted = true;
        const endAct = acts.ending || acts.windup;
        if (endAct) {
          const prevA = acts[active];
          active = 'ending';
          crossfadeAction(prevA, endAct, 0.12, 0.65);
        }
      }

      if (shutterBone && restShutter) shutterBone.rotation.copy(restShutter);
      if (cameraBone && restCamera) cameraBone.rotation.copy(restCamera);
      if (jawBone && restJaw) jawBone.rotation.copy(restJaw);
      mixer?.update(dtSec * Math.max(0.03, 0.75 * (1 - p)));

      if (p < 0.42) {
        // Estágio 1: Curto-circuito óptico! Laser piscando descontrolado e obturador disparando!
        const s = p / 0.42;
        beam.visible = Math.sin(timeSec * 58) > -0.15;
        beam.rotation.z = Math.sin(timeSec * 28) * 0.95;
        beam.rotation.x = -Math.PI / 2 + Math.cos(timeSec * 22) * 0.45;
        (beam.material as THREE.MeshBasicMaterial).opacity = 0.36 * (1 - s * 0.5);
        pivot.rotation.z = Math.sin(timeSec * 42) * 0.2;
        if (cameraBone) cameraBone.rotation.y += Math.sin(timeSec * 36) * 0.55;
        if (shutterBone) shutterBone.rotation.z += Math.sin(timeSec * 60) * 0.45;
        if (s > 0.55 && !sparkDone) {
          sparkDone = true;
          ctx.spawnAsh(ctx.x, 1.85, ctx.z, 0.45, 10);
          ctx.spawnBlood(ctx.x, 1.65, ctx.z, 8, true);
        }
      } else {
        // Estágio 2 & 3: Desligamento mecânico! Laser apaga, cabeça tomba pesada e corpo desaba à frente!
        beam.visible = false;
        const d = Math.min(1, (p - 0.42) / 0.58);
        const drop = d * d * (3 - 2 * d);
        if (cameraBone) cameraBone.rotation.x += drop * 0.95;
        if (jawBone) jawBone.rotation.x += drop * 0.65;
        pivot.rotation.x = drop * 1.42;
        pivot.rotation.z = ctx.fallDir * drop * 0.36;
        pivot.position.y = THREE.MathUtils.lerp(0, 0.14, drop);
      }
    },
  };
}

/**
 * 9. GLITCH PHANTOM (Anomalia Estática VHS Vermelha — Level !):
 * - Vivo: 3 camadas RGB de eco VHS (núcleo + rasgo ciano + rasgo carmesim) com deformação de fita!
 * - Morte Única (2.35s — "Desligamento de TV CRT em Linha Horizontal"):
 *   Fita trava rasgando os canais RGB para os lados, depois a entidade colapsa verticalmente numa
 *   linha horizontal brilhante de tubo CRT desligando, vira um ponto central e some em faíscas!
 */
export function createGlitchPhantomRig(): EntityRig {
  const glb = createGLBEntityRig('monster_glitch_phantom', {
    height: 2.25,
    animMode: 'stopmotion',
    yawOffset: -Math.PI / 2,
    deathStyle: 'shatter_twitch',
    twitchRate: 2.0,
    clipMap: {
      idle: /ArmatureAction/i,
      stalk: /ArmatureAction/i,
      walk: /ArmatureAction/i,
      run: /ArmatureAction/i,
      lunge: /ArmatureAction/i,
      die: null,
    },
    emissiveColor: 0x2e1065,
    emissiveIntensity: 0.26,
    bloodOnDeath: false,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const baseTex = getVhsGlitchTexture(0);

  const mainMat = new THREE.SpriteMaterial({
    map: baseTex,
    transparent: true,
    depthWrite: false,
  });
  const cyanMat = new THREE.SpriteMaterial({
    map: baseTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.38,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const redMat = new THREE.SpriteMaterial({
    map: baseTex,
    color: 0xff2244,
    transparent: true,
    opacity: 0.44,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const mainSprite = new THREE.Sprite(mainMat);
  const cyanSprite = new THREE.Sprite(cyanMat);
  const redSprite = new THREE.Sprite(redMat);
  mainSprite.position.y = 1.48;
  cyanSprite.position.y = 1.48;
  redSprite.position.y = 1.48;
  mainSprite.scale.set(1.5, 2.35, 1);
  root.add(cyanSprite, redSprite, mainSprite);

  let crtSnapDone = false;

  return {
    root,
    deathDuration: 2.35,
    update(_dtSec, timeSec, state, _speed, distToPlayer = 99) {
      const tex = getVhsGlitchTexture(timeSec);
      (mainSprite.material as THREE.SpriteMaterial).map = tex;
      (cyanSprite.material as THREE.SpriteMaterial).map = tex;
      (redSprite.material as THREE.SpriteMaterial).map = tex;

      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack' || state === 'lunge';
      const isFlee = state === 'flee';
      const closeness = Math.max(0, 1 - distToPlayer / 9.0);
      if (state === 'stunned') {
        mainSprite.scale.set(0.82, 1.35, 1);
        cyanSprite.visible = false;
        redSprite.visible = false;
        (mainSprite.material as THREE.SpriteMaterial).opacity = 0.32;
        return;
      }

      cyanSprite.visible = true;
      redSprite.visible = true;
      const blink = Math.sin(timeSec * 31) * Math.cos(timeSec * 13);
      (mainSprite.material as THREE.SpriteMaterial).opacity = isWindup
        ? 0.45 + Math.abs(Math.sin(timeSec * 42)) * 0.55
        : isFlee
          ? 0.48
          : blink > 0.8
            ? 0.14
            : 0.96;

      const tear = isAttack
        ? 0.72 + Math.abs(Math.sin(timeSec * 46)) * 0.55
        : isWindup
          ? 0.52 + Math.abs(Math.sin(timeSec * 38)) * 0.48
          : chasing
            ? 0.22 + closeness * 0.28 + Math.abs(Math.sin(timeSec * 24)) * 0.2
            : 0.09;
      const jitterX = isAttack
        ? Math.sin(timeSec * 88) * 0.34
        : isWindup
          ? Math.sin(timeSec * 78) * 0.26
          : chasing
            ? Math.sin(timeSec * 53) * 0.18
            : 0;
      const bobY = 1.48 + Math.sin(timeSec * (chasing ? 16 : 5.5)) * 0.14;
      const sx = isAttack
        ? 2.25 + Math.sin(timeSec * 60) * 0.42
        : isWindup
          ? 1.95 + Math.sin(timeSec * 50) * 0.35
          : chasing
            ? 1.7 + Math.sin(timeSec * 37) * 0.18
            : 1.38;
      const sy = isAttack
        ? 2.95 + Math.cos(timeSec * 52) * 0.35
        : isWindup
          ? 2.75 + Math.cos(timeSec * 44) * 0.3
          : chasing
            ? 2.55 + Math.sin(timeSec * 23) * 0.24
            : 2.25;

      mainSprite.position.set(jitterX, bobY, 0);
      mainSprite.scale.set(sx, sy, 1);

      cyanSprite.position.set(jitterX - tear, bobY + Math.sin(timeSec * 19) * 0.08, -0.05);
      cyanSprite.scale.set(sx * 1.04, sy * 0.96, 1);
      (cyanSprite.material as THREE.SpriteMaterial).opacity = chasing ? 0.48 : 0.22;

      redSprite.position.set(jitterX + tear, bobY - Math.cos(timeSec * 21) * 0.08, 0.05);
      redSprite.scale.set(sx * 1.06, sy * 1.04, 1);
      (redSprite.material as THREE.SpriteMaterial).opacity = chasing ? 0.58 : 0.26;
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      const tex = getVhsGlitchTexture(timeSec);
      (mainSprite.material as THREE.SpriteMaterial).map = tex;
      (cyanSprite.material as THREE.SpriteMaterial).map = tex;
      (redSprite.material as THREE.SpriteMaterial).map = tex;

      if (p < 0.4) {
        // Estágio 1: Fita VHS travada! Canais RGB rasgam-se violentamente para os lados!
        const r = p / 0.4;
        const tear = 0.35 + r * 1.35;
        const jit = Math.sin(timeSec * 72) * 0.28;
        mainSprite.position.set(jit, 1.48 + Math.cos(timeSec * 55) * 0.18, 0);
        mainSprite.scale.set(1.8 + Math.sin(timeSec * 48) * 0.5, 2.5 + Math.cos(timeSec * 41) * 0.6, 1);
        cyanSprite.visible = true;
        redSprite.visible = true;
        cyanSprite.position.set(jit - tear, 1.52, -0.06);
        redSprite.position.set(jit + tear, 1.44, 0.06);
        cyanSprite.scale.set(1.6, 2.6, 1);
        redSprite.scale.set(1.6, 2.6, 1);
      } else if (p < 0.74) {
        // Estágio 2: Efeito clássico de TV CRT desligando -> linha horizontal finíssima!
        const c = (p - 0.4) / 0.34;
        const ease = 1 - Math.pow(1 - c, 3);
        const lineY = Math.max(0.05, 2.5 * (1 - ease * 0.98));
        const lineX = 1.8 + ease * 1.9;
        mainSprite.position.set(0, 1.45, 0);
        mainSprite.scale.set(lineX, lineY, 1);
        cyanSprite.position.set(-0.22 * (1 - ease), 1.45, -0.04);
        redSprite.position.set(0.22 * (1 - ease), 1.45, 0.04);
        cyanSprite.scale.set(lineX * 1.05, lineY, 1);
        redSprite.scale.set(lineX * 1.05, lineY, 1);
      } else {
        // Estágio 3: Fecha horizontalmente num único ponto brilhante e desaparece!
        const dotP = Math.min(1, (p - 0.74) / 0.26);
        const w = Math.max(0.04, 3.7 * (1 - dotP * 0.98));
        const h = Math.max(0.04, 0.14 * (1 - dotP * 0.7));
        mainSprite.position.set(0, 1.45, 0);
        mainSprite.scale.set(w, h, 1);
        cyanSprite.visible = false;
        redSprite.visible = false;
        if (dotP > 0.35 && !crtSnapDone) {
          crtSnapDone = true;
          ctx.spawnAsh(ctx.x, 1.45, ctx.z, 0.7, 14);
        }
      }
    },
  };
}

/**
 * 10. THE SMILER (Poolrooms & Level !):
 * - Vivo: sombra abissal suave atrás + rosto brilhante que alarga o sorriso ao se aproximar!
 * - Morte Única (2.6s — "Sorriso Estica em Grito Vertical & Afunda no Vazio"):
 *   O sorriso distorce verticalmente num grito agonizante estreito e alto, a sombra abissal
 *   implode ao redor enquanto o rosto afunda para o chão piscando como uma lâmpada queimando!
 */
export function createSmilerRig(): EntityRig {
  const root = new THREE.Group();

  const voidMat = new THREE.SpriteMaterial({
    map: getSoftShadowDiscTexture(),
    transparent: true,
    alphaTest: 0.02,
    depthWrite: false,
    fog: true,
    opacity: 0.78,
  });
  const voidSprite = new THREE.Sprite(voidMat);
  voidSprite.position.set(0, 1.58, -0.06);
  voidSprite.scale.set(1.85, 2.25, 1);
  root.add(voidSprite);

  const spriteMat = new THREE.SpriteMaterial({
    map: getSmilerPhotoTexture(),
    transparent: true,
    alphaTest: 0.05,
    depthWrite: false,
    fog: true,
  });
  const faceSprite = new THREE.Sprite(spriteMat);
  faceSprite.position.y = 1.62;
  faceSprite.scale.set(1.6, 1.6, 1);
  root.add(faceSprite);

  let voidPopDone = false;

  return {
    root,
    deathDuration: 2.6,
    update(_dtSec, timeSec, state, _speed, distToPlayer = 99) {
      if (state === 'stunned') {
        const s = 0.82 + Math.sin(timeSec * 35) * 0.14;
        faceSprite.scale.set(s, s, 1);
        faceSprite.position.y = 1.44 + Math.sin(timeSec * 25) * 0.1;
        (voidSprite.material as THREE.SpriteMaterial).opacity = 0.25;
        return;
      }
      const chasing = isAggressiveEntityState(state);
      const isWindup = state === 'windup';
      const isAttack = state === 'attack' || state === 'lunge';
      const isFlee = state === 'flee';
      const closeness = Math.max(0, 1 - distToPlayer / 8.0);
      const bob = Math.sin(timeSec * (isAttack ? 12 : chasing ? 5.8 : 2.1)) * (isAttack ? 0.24 : 0.16);
      const swayX = isWindup
        ? Math.sin(timeSec * 44) * 0.14
        : chasing
          ? Math.sin(timeSec * 7.4) * 0.16
          : Math.sin(timeSec * 1.5) * 0.08;
      const pulse = isAttack
        ? 2.25 + Math.sin(timeSec * 24) * 0.24
        : isWindup
          ? 1.95 + Math.sin(timeSec * 32) * 0.2
          : isFlee
            ? 1.25
            : chasing
              ? 1.85 + closeness * 0.45 + Math.sin(timeSec * 14) * 0.16
              : 1.48;
      const flicker = (isWindup || chasing) && Math.sin(timeSec * 41) > 0.86;
      const fx = swayX + (flicker ? (Math.random() - 0.5) * 0.3 : 0);
      const fy = 1.62 + bob;

      faceSprite.position.set(fx, fy, isAttack ? 0.35 : 0);
      faceSprite.scale.set(
        pulse * (1.0 + (isAttack ? 0.38 : isWindup ? 0.3 : chasing ? 0.18 + closeness * 0.24 : 0)),
        pulse * (isAttack ? 1.2 : 1.0),
        1,
      );

      voidSprite.position.set(fx, fy - 0.08, -0.08);
      voidSprite.scale.set(pulse * 1.15, pulse * 1.45, 1);
      (voidSprite.material as THREE.SpriteMaterial).opacity = isFlee ? 0.35 : chasing ? 0.82 : 0.62;
    },
    updateDeath(_dtSec, timeSec, ctx: EntityDeathContext) {
      const p = ctx.elapsed / ctx.duration;
      if (p < 0.42) {
        // Estágio 1: Sorriso deforma-se verticalmente num grito fino e agonizante!
        const r = p / 0.42;
        const ease = 1 - Math.pow(1 - r, 2);
        const shakeX = Math.sin(timeSec * 58) * 0.2 * ease;
        const sx = THREE.MathUtils.lerp(1.85, 0.82, ease);
        const sy = THREE.MathUtils.lerp(1.75, 3.15, ease) + Math.sin(timeSec * 36) * 0.22;
        faceSprite.position.set(shakeX, 1.68 + ease * 0.22, 0);
        faceSprite.scale.set(sx, sy, 1);
        voidSprite.position.set(shakeX, 1.6, -0.08);
        voidSprite.scale.set(2.4 + ease * 0.6, 2.8 + ease * 0.9, 1);
      } else {
        // Estágio 2 & 3: Halo abissal implode e o sorriso afunda piscando até apagar no chão!
        const s = Math.min(1, (p - 0.42) / 0.58);
        const sinkEase = s * s;
        const bulbFlicker = Math.sin(timeSec * 46) > 0.55 ? 0.22 : 1.0;
        const fy = THREE.MathUtils.lerp(1.9, 0.24, sinkEase);

        faceSprite.position.set(Math.sin(timeSec * 32) * 0.08 * (1 - s), fy, 0);
        faceSprite.scale.set(
          Math.max(0.05, 0.85 * (1 - s * 0.88)),
          Math.max(0.05, 3.15 * (1 - sinkEase * 0.94)) * bulbFlicker,
          1,
        );
        voidSprite.position.set(0, fy, -0.08);
        const vScale = Math.max(0.05, 3.0 * (1 - s * 0.96));
        voidSprite.scale.set(vScale, vScale * 1.1, 1);

        if (s > 0.6 && !voidPopDone) {
          voidPopDone = true;
          ctx.spawnAsh(ctx.x, 0.55, ctx.z, 0.9, 14);
        }
      }
    },
  };
}

// ============================================================================
// 6. ROAD STALKER (Country Road Creature — Sketchfab Grotesque Horror Rig!)
//    Modelo .glb real com 9 animações esqueléticas (Idle, Walk, Run, Attack,
//    grabA/B/C, climb, start_climb) orientado para +Z (yawOffset = Math.PI).
// ============================================================================

export function createRoadStalkerRig(): EntityRig {
  const glb = createGLBEntityRig('monster_road_stalker', {
    height: 3.15,
    animMode: 'giant',
    yawOffset: Math.PI,
    deathStyle: 'convulse_collapse',
    twitchRate: 1.35,
    clipMap: {
      idle: /\|Idle$/i,
      stalk: /\|start_climb$/i,
      walk: /\|Walk$/i,
      run: /\|Run$/i,
      lunge: /\|grabA$/i,
      attack: [/\|Attack$/i, /\|grabB$/i, /\|grabC$/i],
      special: /\|climb$/i,
      die: null,
    },
    emissiveColor: 0x1c1512,
    emissiveIntensity: 0.22,
  });
  if (glb) return glb;

  const root = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.ConeGeometry(0.45, 2.6, 7),
    getCachedPS1Lambert(0x2e2924),
  );
  body.position.y = 1.35;
  root.add(body);
  return {
    root,
    deathDuration: 1.8,
    update(_dtSec, timeSec) {
      body.position.y = 1.35 + Math.sin(timeSec * 2.2) * 0.08;
    },
  };
}
