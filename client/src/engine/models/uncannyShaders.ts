import * as THREE from 'three';
import { ps1Uniforms } from '../PS1Renderer.js';

export type UncannyShaderMode =
  | 'none'
  | 'moth_wings'
  | 'serpent_slither'
  | 'writhing_mass'
  | 'spider_skitter'
  | 'analog_stretch'
  | 'broken_limp'
  | 'claymation_squash'
  | 'plush_collapse'
  | 'corpse_sway'
  | 'flesh_hulk'
  | 'werewolf_prowl';

const MODE_ID: Record<UncannyShaderMode, number> = {
  none: 0,
  moth_wings: 1,
  serpent_slither: 2,
  writhing_mass: 3,
  spider_skitter: 4,
  analog_stretch: 5,
  broken_limp: 6,
  claymation_squash: 7,
  plush_collapse: 8,
  corpse_sway: 9,
  flesh_hulk: 10,
  werewolf_prowl: 11,
};

export interface UncannyRigParams {
  /** Ângulo em radianos para baixar braços do T-pose/A-pose (ex.: 1.38 T-pose, 0.72 A-pose, 0 desligado). */
  armDropRad: number;
  /** Altura normalizada (0..1) da linha dos ombros. */
  shoulderY: number;
  /** Distância horizontal normalizada |x|/H onde o braço se separa do tronco. */
  shoulderX: number;
  /** Altura mínima normalizada (0..1) onde os braços/mãos terminam (protege pernas). */
  armMinY: number;
}

export interface UncannyUniformState {
  uUncannyTime: { value: number };
  uUncannyMove: { value: number }; // 0..1 locomotion intensity
  uUncannyAggro: { value: number }; // 0..1 chase/lunge aggression
  uUncannyWindup: { value: number }; // 0..1 pre-attack telegraph swell/coil
  uUncannyStalk: { value: number }; // 0..1 dormant/crouched/stalking blend
  uUncannyTwitch: { value: number }; // 0..1 sudden Silent-Hill head/body spasm burst
  uUncannyAttack: { value: number }; // 0..1 forward slash/bite strike
  uUncannyLunge: { value: number }; // 0..1 full-body pounce/dive
  uUncannyFlee: { value: number }; // 0..1 panicked scramble
  uUncannyStun: { value: number }; // 0..1 staggered recoil / dizzy
  uUncannyMode: { value: number };
  uEntityHeight: { value: number };
  uEntityRadius: { value: number };
  /** (armDropRad, shoulderY, shoulderX, armMinY) para de-A-pose & articulação GPU real! */
  uRigParams: { value: THREE.Vector4 };
}

const UNCANNY_VERT_UNIFORMS = `
uniform float uSnapResolution;
uniform float uSnapEnabled;
uniform float uUncannyTime;
uniform float uUncannyMove;
uniform float uUncannyAggro;
uniform float uUncannyWindup;
uniform float uUncannyStalk;
uniform float uUncannyTwitch;
uniform float uUncannyAttack;
uniform float uUncannyLunge;
uniform float uUncannyFlee;
uniform float uUncannyStun;
uniform float uUncannyMode;
uniform float uEntityHeight;
uniform float uEntityRadius;
uniform vec4 uRigParams;
uniform mat4 uRelMat;
uniform mat4 uInvRelMat;

vec3 rotX(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x, v.y * c - v.z * s, v.y * s + v.z * c);
}
vec3 rotY(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c);
}
vec3 rotZ(vec3 v, float a) {
  float c = cos(a), s = sin(a);
  return vec3(v.x * c - v.y * s, v.x * s + v.y * c, v.z);
}
`;

const UNCANNY_BEGIN_VERTEX = `
#include <begin_vertex>
if (uUncannyMode > 0.5) {
  vec3 entPos = (uRelMat * vec4(transformed, 1.0)).xyz;
  vec3 p = entPos;
  float h = max(0.2, uEntityHeight);
  float rMax = max(0.2, uEntityRadius);
  float ny = clamp(entPos.y / h, 0.0, 1.0);
  float absX = abs(entPos.x) / h;
  float side = entPos.x >= 0.0 ? 1.0 : -1.0;
  float radXZ = length(entPos.xz);
  float nr = clamp(radXZ / rMax, 0.0, 1.5);
  float ang = atan(entPos.z, entPos.x);
  float t = uUncannyTime;

  // ---------------------------------------------------------------------------
  // CAMADA ARTICULADA COMPLETA PARA HUMANOIDES/CRIPTÍDEOS ESTÁTICOS (8 estados!)
  // Elimina 100% A-pose e T-pose em TODOS os estados + respiração viva no idle!
  // ---------------------------------------------------------------------------
  float armDrop = uRigParams.x;
  float shY = uRigParams.y;
  float shX = uRigParams.z;
  float armMinY = uRigParams.w;

  if (armDrop > 0.01 && uUncannyMode < 10.5) {
    float isSerpent = step(1.5, uUncannyMode) * (1.0 - step(2.5, uUncannyMode));
    float isAnalog = step(4.5, uUncannyMode) * (1.0 - step(5.5, uUncannyMode));
    float isBrokenLimp = step(5.5, uUncannyMode) * (1.0 - step(6.5, uUncannyMode));
    float isClay = step(6.5, uUncannyMode) * (1.0 - step(7.5, uUncannyMode));
    float isPlush = step(7.5, uUncannyMode) * (1.0 - step(8.5, uUncannyMode));
    float isCorpse = step(8.5, uUncannyMode) * (1.0 - step(9.5, uUncannyMode));
    float isFleshHulk = step(9.5, uUncannyMode);

    float animT = isClay > 0.5 ? floor(t * 6.0) / 6.0 : t;
    float gaitFreq = mix(3.4, 10.4, max(uUncannyAggro, uUncannyFlee)) * (1.0 - isFleshHulk * 0.32 - isCorpse * 0.22 - isSerpent * 0.45);
    float gaitPhase = animT * gaitFreq;
    float sGait = sin(gaitPhase);
    float cGait = cos(gaitPhase);
    float breathe = sin(animT * (2.1 + uUncannyAggro * 3.8 + uUncannyWindup * 6.0));

    // 1) BRAÇOS: rotação 3D rígida em torno do pivô do ombro -> ZERO A-POSE / T-POSE!
    float armMaskX = smoothstep(shX - 0.025, shX + 0.045, absX);
    float armMaskY = smoothstep(armMinY - 0.04, armMinY + 0.04, ny) * (1.0 - smoothstep(shY + 0.08, shY + 0.16, ny));
    float armW = armMaskX * armMaskY;

    if (armW > 0.001) {
      vec3 shPivot = vec3(side * shX * h, shY * h, 0.0);
      vec3 rel = p - shPivot;
      float armDist = length(rel) / h;

      // Mantém braços SEMPRE fora do A/T-pose; windup/ataque erguem à frente via pitch, nunca voltando pro T-pose!
      float slightFlare = uUncannyWindup * 0.14 + uUncannyStun * 0.22 + isSerpent * (0.25 + sin(animT * 2.8) * 0.18);
      float rollAngle = -side * max(armDrop * 0.72, armDrop - slightFlare);
      // Assimetria cadavérica/quebrada (um ombro caído)
      rollAngle += (isBrokenLimp + isCorpse) * 0.14 * (side > 0.0 ? 1.0 : -0.35);
      // Respiração e balanço sutil mesmo parado (ZERO estátua!)
      rollAngle += side * (breathe * 0.045 + sin(animT * 1.45 + side * 1.2) * 0.04);

      // Coreografia por estado:
      float idleArmSway = sin(animT * 1.7 + side * 1.57) * 0.11;
      float swingPitch = side * sGait * (0.55 + 0.38 * uUncannyAggro) * uUncannyMove;
      float swimStroke = isSerpent * (sin(animT * (2.6 + uUncannyAggro * 3.6) + side * 0.6) * 0.52);

      // Slash alternado selvagem no attack (braços rasgando fora de fase!)
      float attackSlash = uUncannyAttack * (-(0.95 + 0.45 * isFleshHulk) + side * sin(animT * 19.0) * 0.92);
      // Lunge: ambos os braços estendidos para agarrar à frente (+Z)
      float lungeReach = -uUncannyLunge * 1.18;
      // Windup: braços recolhidos/erguidos prontos para golpear
      float windupCock = -uUncannyWindup * (0.68 + 0.42 * isFleshHulk - 0.18 * sin(animT * 28.0 + side));
      // Flee: braços agitando nervosos / protegendo o corpo
      float fleeFlail = uUncannyFlee * (-0.52 + side * sin(animT * 17.0) * 0.68);
      // Stun: braços erguidos recuando/protegendo o rosto
      float stunGuard = uUncannyStun * (-1.12 + sin(animT * 22.0 + side * 2.0) * 0.25);

      float baseForward = -(0.18 + 0.52 * uUncannyAggro + uUncannyStalk * (isPlush * 0.36 + 0.14));
      float armSpasm = uUncannyTwitch * sin(animT * 28.0 + side * 2.1) * 0.16;
      float totalPitch = baseForward + idleArmSway + swingPitch + swimStroke + attackSlash + lungeReach + windupCock + fleeFlail + stunGuard + armSpasm;

      // Rotação ponderada por ângulo (preserva 100% o volume do ombro — ZERO esmagamento/pinch!)
      vec3 rArm = rotZ(rel, rollAngle * armW);
      float elbowW = smoothstep(0.09, 0.26, armDist);
      float elbowBend = -(0.36 + 0.40 * uUncannyAggro + 0.42 * uUncannyAttack + 0.46 * uUncannyWindup + 0.52 * uUncannyStun - 0.22 * uUncannyLunge);
      rArm = rotX(rArm, (totalPitch + elbowBend * elbowW * 0.52) * armW);

      p = shPivot + rArm;
    }

    // 2) PERNAS: passada real no plano sagital com rotação ponderada por ângulo (sem esticar/esmagar!)
    float legW = (1.0 - smoothstep(0.41, 0.49, ny)) * smoothstep(0.015, 0.06, ny) * (1.0 - armW) * (1.0 - isSerpent);
    if (legW > 0.001) {
      vec3 hipPivot = vec3(side * 0.055 * h, 0.47 * h, 0.0);
      vec3 relL = p - hipPivot;
      float limpMul = (isBrokenLimp > 0.5 || isCorpse > 0.5 || isFleshHulk > 0.5) && side < 0.0 ? 0.56 : 1.0;
      float stridePitch = -side * sGait * (0.48 + 0.28 * max(uUncannyAggro, uUncannyFlee)) * uUncannyMove * limpMul;
      float crouchHip = -(uUncannyStalk * 0.22 + uUncannyWindup * 0.20 + uUncannyStun * 0.15);
      float shinW = 1.0 - smoothstep(0.20, 0.28, ny);
      float kneeLift = (max(0.0, -side * cGait) * 0.52 * uUncannyMove + (uUncannyStalk * 0.34 + uUncannyWindup * 0.30)) * limpMul;
      vec3 rLeg = rotX(relL, (crouchHip + stridePitch + kneeLift * shinW * 0.62) * legW);
      p = hipPivot + rLeg;
    }

    // 3) COLUNA / CORCUNDA / RESPIRAÇÃO / TORÇÃO DE TRONCO (ponderada por ângulo!)
    float upperW = smoothstep(0.42, 0.62, ny);
    if (upperW > 0.001) {
      vec3 waist = vec3(0.0, 0.48 * h, 0.0);
      vec3 relU = p - waist;
      float hunch = 0.10 + 0.20 * uUncannyAggro + 0.26 * uUncannyLunge + 0.20 * uUncannyAttack + 0.22 * uUncannyFlee;
      hunch += isBrokenLimp * 0.12 + isCorpse * 0.12 + isPlush * uUncannyStalk * 0.45 + uUncannyStalk * 0.14;
      hunch -= uUncannyWindup * 0.24 + uUncannyStun * 0.30;
      hunch += breathe * 0.038;
      float lurchRoll = sin(gaitPhase * 0.5) * (0.045 + 0.08 * uUncannyMove) + sin(animT * 0.9) * 0.035 + isBrokenLimp * 0.07;
      lurchRoll += uUncannyStun * sin(animT * 16.0) * 0.18;
      float twistYaw = sGait * 0.12 * uUncannyMove + uUncannyAttack * sin(animT * 16.0) * 0.24;
      vec3 rTorso = rotX(rotZ(rotY(relU, twistYaw * upperW), lurchRoll * upperW), hunch * upperW);
      float chestExpand = 1.0 + breathe * (0.02 + 0.035 * uUncannyWindup + 0.018 * uUncannyAggro) * upperW;
      rTorso.xz *= chestExpand;
      p = waist + rTorso;
    }

    // 4) PESCOÇO & CABEÇA: varredura sinistra viva + inclinação orgânica (sem estalos quebrados!)
    float headW = smoothstep(shY + 0.015, shY + 0.085, ny) * (1.0 - armMaskX);
    if (headW > 0.001) {
      vec3 neckPivot = vec3(0.0, (shY + 0.03) * h, 0.0);
      vec3 relH = p - neckPivot;
      float eerieCock = sin(animT * 1.15) * (0.22 + 0.14 * uUncannyStalk) + (isBrokenLimp * 0.20 + isCorpse * 0.24);
      float headScan = sin(animT * 0.78) * (0.22 * (1.0 - uUncannyAggro) + 0.12 * uUncannyStalk);
      float headSnap = uUncannyTwitch * sin(animT * 30.0) * 0.28;
      float headPitch = (isCorpse * 0.22) - uUncannyWindup * 0.26 + uUncannyAttack * 0.22 + uUncannyStun * (-0.26) + breathe * 0.04;
      float headYaw = headScan + uUncannyTwitch * cos(animT * 26.0) * 0.20 + uUncannyStun * sin(animT * 18.0) * 0.30;
      vec3 rHead = rotZ(rotY(rotX(relH, headPitch * headW), headYaw * headW), (eerieCock + headSnap) * headW);
      p = neckPivot + rHead;
    }
  }

  // ---------------------------------------------------------------------------
  // CAMADA DE ASSINATURA ÚNICA POR ESPÉCIE (efeitos orgânicos/anômalos extras!)
  // ---------------------------------------------------------------------------
  // 1: MOTH WINGS (Deathmoth Queen — batida real articulada de asas + mergulho + abdômen ácido)
  if (uUncannyMode < 1.5) {
    float flapFreq = mix(10.5, 20.0, max(uUncannyAggro, max(uUncannyWindup, uUncannyLunge)));
    float wingW = smoothstep(rMax * 0.10, rMax * 0.26, abs(entPos.x));
    if (wingW > 0.001) {
      vec3 rootW = vec3(side * rMax * 0.10, 0.52 * h, 0.0);
      vec3 relW = p - rootW;
      float tipLag = abs(entPos.x) / rMax * 0.65;
      float flapAmp = 0.58 + 0.25 * uUncannyAggro + 0.30 * uUncannyWindup + 0.20 * uUncannyLunge - 0.30 * uUncannyStun;
      float flapAng = side * sin(t * flapFreq - tipLag) * flapAmp;
      vec3 rWing = rotZ(relW, flapAng * wingW);
      rWing = rotX(rWing, (cos(t * flapFreq - tipLag * 0.5) * 0.16 + uUncannyLunge * 0.26) * wingW);
      p = rootW + rWing;
    }
    float abd = (1.0 - smoothstep(0.15, 0.62, ny)) * (1.0 - smoothstep(0.0, 0.45, nr));
    float throb = sin(t * (5.2 + uUncannyWindup * 11.0)) * (0.05 + 0.09 * uUncannyWindup + 0.04 * uUncannyAttack);
    p += normalize(vec3(entPos.x, entPos.y - h * 0.3, entPos.z) + vec3(0.0001)) * abd * throb * h;
  }
  // 2: SERPENT SLITHER (Bridge Worm, Tiny Leviathan, Ningen — onda S profunda vertical OU horizontal!)
  else if (uUncannyMode < 2.5) {
    float freq = mix(2.6, 7.6, max(uUncannyAggro, uUncannyLunge)) + uUncannyWindup * 4.2;
    float spineCoord = (rMax > h * 0.7) ? ((entPos.z / rMax) * 0.5 + 0.5) : ny;
    float wave = sin(t * freq - spineCoord * 5.2);
    float swayAmp = max(h, rMax) * (0.06 + 0.075 * uUncannyMove + 0.055 * uUncannyAggro) * smoothstep(0.06, 0.92, spineCoord);
    p.x += wave * swayAmp;
    p.y += cos(t * freq * 0.72 - spineCoord * 3.6) * swayAmp * 0.32;
    float upper = smoothstep(0.42, 0.96, spineCoord);
    p.y -= uUncannyStalk * upper * h * 0.14;
    p.z += uUncannyStalk * upper * h * 0.10;
    p.z -= uUncannyWindup * upper * h * 0.20;
    p.y += uUncannyWindup * upper * h * 0.14;
    p.z += (uUncannyAttack * 0.32 + uUncannyLunge * 0.24) * upper * h;
    p.z -= uUncannyStun * upper * h * 0.14;
    p.x += (uUncannyTwitch + uUncannyStun * 0.7) * upper * sin(t * 28.0 + spineCoord * 7.0) * h * 0.05;
  }
  // 3: WRITHING MASS (The Clump, False Hydra — dezenas de membros/pescoços contorcendo fora de fase!)
  else if (uUncannyMode < 3.5) {
    float speedMul = mix(2.6, 7.8, max(uUncannyAggro, uUncannyLunge)) + uUncannyWindup * 6.0;
    float limbMask = smoothstep(0.12, 0.82, nr) + smoothstep(0.32, 0.95, ny) * 0.78;
    float w1 = sin(t * speedMul + ang * 3.0 + ny * 7.2);
    float w2 = cos(t * (speedMul * 1.41) - ang * 4.0 + ny * 5.4);
    float amp = h * (0.072 + 0.08 * uUncannyAggro + 0.09 * uUncannyWindup + 0.06 * uUncannyAttack);
    p.x += w1 * amp * limbMask;
    p.y += w2 * amp * 0.74 * limbMask;
    p.z += sin(t * (speedMul * 0.92) + ang * 2.0 - ny * 4.5) * amp * limbMask;
    // Bote de agarre/canto projetando os membros/pescoços na direção do jogador
    p.z += (uUncannyAttack * 0.34 + uUncannyLunge * 0.26) * smoothstep(0.22, 0.92, ny) * h;
    float swell = (0.035 + 0.13 * uUncannyWindup - 0.12 * uUncannyStun) * (0.5 + 0.5 * sin(t * 10.5 + ang * 2.0 + ny * 4.0));
    p += vec3(entPos.x, (entPos.y - h * 0.45) * 0.5, entPos.z) * swell;
  }
  // 4: SPIDER SKITTER (Porcelain Spider — 8 patas alternadas rápidas + cabeça rígida com estalo de 60°!)
  else if (uUncannyMode < 4.5) {
    float legMask = smoothstep(0.22, 0.74, nr) * (1.0 - smoothstep(0.46, 0.72, ny));
    float skFreq = mix(5.8, 22.0, max(uUncannyMove, max(uUncannyAggro, uUncannyFlee)));
    float legPhase = floor((ang + 3.14159) / 0.7854);
    float idleTap = 0.06 + 0.18 * max(uUncannyMove, uUncannyAggro);
    float lift = max(0.0, sin(t * skFreq + legPhase * 2.35)) * legMask * h * (idleTap + 0.16 * uUncannyLunge);
    float stride = cos(t * skFreq + legPhase * 2.35) * legMask * h * (idleTap * 0.9);
    p.y += lift;
    p.z += stride;
    // No stun, patas encolhem para dentro como aranha tombada
    p.xz *= 1.0 - uUncannyStun * legMask * 0.28;
    float headMask = smoothstep(0.50, 0.78, ny) * (1.0 - smoothstep(0.24, 0.52, nr));
    if (headMask > 0.001) {
      vec3 hPiv = vec3(0.0, 0.55 * h, 0.0);
      float snapAng = uUncannyTwitch * sin(t * 28.0) * 0.52 + sin(t * 1.2) * 0.24 + uUncannyStalk * 0.30;
      vec3 rDoll = rotZ(p - hPiv, snapAng * headMask);
      p = hPiv + rDoll;
    }
    p.y -= uUncannyWindup * h * 0.22 * smoothstep(0.10, 0.85, ny);
    p.z += (uUncannyAttack * 0.28 + uUncannyLunge * 0.20) * h * headMask;
  }
  // 5: ANALOG STRETCH (Alternate, MalO, Duller — alongamento Mandela + rasgo VHS + cabeça tremendo)
  else if (uUncannyMode < 5.5) {
    float headMask = smoothstep(0.72, 0.92, ny);
    float stretch = (0.04 + 0.14 * uUncannyWindup + 0.08 * uUncannyAggro + 0.10 * uUncannyLunge) * (0.5 + 0.5 * sin(t * 2.4)) + (0.10 * uUncannyWindup + 0.05 * uUncannyStalk);
    p.y += stretch * entPos.y * smoothstep(0.22, 0.96, ny);
    float slice = step(0.84, fract(sin(floor(ny * 15.0) * 78.233 + floor(t * 11.0) * 19.19) * 43758.5453));
    p.x += slice * (uUncannyTwitch * 0.6 + uUncannyWindup * 0.65 + uUncannyAttack * 0.5 + uUncannyStun * 0.7) * sin(t * 26.0 + ny * 24.0) * h * 0.07;
    float vib = (uUncannyTwitch + uUncannyWindup * 0.4) * headMask * h * 0.05;
    p.x += sin(t * 36.0 + ny * 10.0) * vib;
  }
  // 6: BROKEN LIMP (Wretch, Wendigo, CamHead — tremor sutil + ataque de garras)
  else if (uUncannyMode < 6.5) {
    float upper = smoothstep(0.45, 0.95, ny);
    p.x += (uUncannyWindup + uUncannyStun * 0.7) * upper * sin(t * 26.0) * h * 0.03;
    p.z += (uUncannyAttack * 0.18 + uUncannyLunge * 0.15) * upper * h;
  }
  // 7: CLAYMATION SQUASH (Animation Head — stop-motion 6 FPS + cabeça gigante tombando atrasada!)
  else if (uUncannyMode < 7.5) {
    float qt = floor(t * 6.0) / 6.0;
    float sq = sin(qt * (6.2 + uUncannyAggro * 8.0)) * (0.08 + 0.09 * max(uUncannyMove, uUncannyAggro)) + uUncannyWindup * (-0.14) + uUncannyLunge * 0.15;
    p.y += sq * entPos.y;
    p.x -= sq * entPos.x * 0.56;
    p.z -= sq * entPos.z * 0.56;
    float headMask = smoothstep(0.55, 0.84, ny);
    if (headMask > 0.001) {
      vec3 hPiv = vec3(0.0, 0.58 * h, 0.0);
      float tiltZ = sin(qt * 7.8) * (0.24 + 0.22 * uUncannyAggro + 0.20 * uUncannyAttack);
      float tiltX = cos(qt * 6.2) * (0.14 + 0.14 * uUncannyAggro);
      vec3 rClay = rotZ(rotX(p - hPiv, tiltX * headMask), tiltZ * headMask);
      p = hPiv + rClay;
    }
  }
  // 8: PLUSH COLLAPSE (Stitched Plush — largado morto no stalk -> infla abrupto ao acordar!)
  else if (uUncannyMode < 8.5) {
    float upper = smoothstep(0.22, 0.92, ny);
    p.y -= uUncannyStalk * upper * h * 0.36;
    p.z += uUncannyStalk * upper * h * 0.24;
    p += vec3(entPos.x, 0.0, entPos.z) * (uUncannyWindup * 0.22 + uUncannyAttack * 0.12) * upper;
  }
  // 9: CORPSE SWAY (Drowned Husk — ondulação submersa + tremor de água no bote)
  else if (uUncannyMode < 9.5) {
    float upper = smoothstep(0.30, 0.92, ny);
    p.x += sin(t * 2.5 + ny * 3.6) * upper * h * 0.042;
    p.z += (uUncannyAttack * 0.20 + uUncannyLunge * 0.16) * upper * h;
  }
  // 10: FLESH HULK (SCP-610 — tumores pulsando gigantescos no windup + impacto no ataque!)
  else if (uUncannyMode < 10.5) {
    float swell = (0.045 + 0.18 * uUncannyWindup + 0.08 * uUncannyAggro + 0.10 * uUncannyAttack) * (0.5 + 0.5 * sin(t * (7.2 + uUncannyWindup * 11.0) + ang * 3.0 + ny * 8.0));
    float torsoMask = smoothstep(0.26, 0.86, ny);
    p += vec3(entPos.x, (entPos.y - h * 0.52) * 0.45, entPos.z) * swell * torsoMask;
  }
  // 11: WEREWOLF PROWL (MalO / SCP-1471 — lobisomem mulher provocadora de 4, brincando com a presa!)
  else {
    float bodyZ = 0.14 * h;
    float gallopBlend = clamp(max(uUncannyAggro, uUncannyFlee) * (1.0 - uUncannyAttack) * (1.0 - uUncannyStun) * (1.0 - uUncannyWindup), 0.0, 1.0);
    float prowlFreq = mix(3.4, 11.8, gallopBlend);
    float gPhase = t * prowlFreq;
    float sG = sin(gPhase);
    float cG = cos(gPhase);
    float breathe = sin(t * (2.8 + uUncannyAggro * 4.4 + uUncannyWindup * 7.5));
    // Rebolado provocador ("pounce wiggle" felino antes de saltar no windup + caminhada sinuosa na espreita!)
    float teaseWiggle = uUncannyWindup * sin(t * 15.5) * 0.24 + uUncannyStalk * sin(t * 3.1) * 0.16;

    // 1) Cauda de lobo (Z < 0.04*h e abaixo dos quadris): erguida alta e abanando provocadora!
    float tailW = smoothstep(0.04 * h, -0.03 * h, entPos.z) * (1.0 - smoothstep(0.42, 0.54, ny));
    if (tailW > 0.001) {
      vec3 tailPiv = vec3(0.0, 0.44 * h, 0.04 * h);
      vec3 relT = p - tailPiv;
      float tailDist = clamp(length(relT) / (0.35 * h), 0.0, 1.0);
      float wagFreq = mix(4.2, 15.0, max(uUncannyAggro, uUncannyWindup));
      float wagYaw = sin(t * wagFreq - tailDist * 1.5) * (0.62 + 0.36 * uUncannyAggro + 0.45 * uUncannyWindup + 0.34 * uUncannyStalk);
      float tailLift = -(0.68 + 0.36 * uUncannyWindup + 0.32 * uUncannyStalk + 0.28 * uUncannyAggro) + cos(t * wagFreq * 0.7) * 0.18;
      vec3 rTail = rotY(rotX(relT, tailLift), wagYaw);
      p = mix(p, tailPiv + rTail, tailW);
    }

    // 2) Braços -> patas dianteiras (de-A-pose + inclinadas pro chão de 4 + galope / patadas / estiramento felino!)
    float armMaskX = smoothstep(shX - 0.02, shX + 0.045, absX);
    float armMaskY = smoothstep(armMinY - 0.04, armMinY + 0.04, ny) * (1.0 - smoothstep(shY + 0.06, shY + 0.14, ny));
    float armW = armMaskX * armMaskY * (1.0 - tailW);
    if (armW > 0.001) {
      vec3 shPiv = vec3(side * shX * h, shY * h, bodyZ);
      vec3 relA = p - shPiv;
      float armDist = length(relA) / h;

      float dropRoll = -side * (armDrop - 0.10 - uUncannyAttack * 0.16 - uUncannyWindup * 0.14);
      float quadArmBase = mix(-1.04, -0.34, max(uUncannyAttack, uUncannyStun));
      float frontGallop = sin(gPhase + side * 0.42) * 0.60 * gallopBlend;
      float frontProwl = side * sG * 0.50 * uUncannyMove * (1.0 - gallopBlend);
      // No windup, estica as patas dianteiras à frente baixando o peito como uma loba/gata brincando pronta pro salto!
      float playfulStretch = -uUncannyWindup * (0.42 + sin(t * 15.5 + side * 1.5) * 0.12);
      float lungeClaw = -uUncannyLunge * 0.62;
      float maulSwipe = uUncannyAttack * (-0.86 + side * sin(t * 21.0) * 0.98);
      float stunPaw = uUncannyStun * (-0.85 + sin(t * 20.0 + side) * 0.2);

      vec3 rArm = rotZ(relA, dropRoll);
      float elbowW = smoothstep(0.08, 0.25, armDist);
      float elbowBend = (0.26 + 0.22 * gallopBlend * max(0.0, -cG)) * (1.0 - uUncannyLunge * 0.8 - uUncannyWindup * 0.5);
      rArm = rotX(rArm, quadArmBase + frontGallop + frontProwl + playfulStretch + lungeClaw + maulSwipe + stunPaw - elbowBend * elbowW * 0.55);
      p = mix(p, shPiv + rArm, armW);
    }

    // 3) Pernas traseiras digitígradas de lobisomem (quadril alto no windup + impulso explosivo no galope!)
    float legW = (1.0 - smoothstep(0.41, 0.49, ny)) * smoothstep(0.01, 0.06, ny) * (1.0 - armW) * (1.0 - tailW);
    if (legW > 0.001) {
      vec3 hipPiv = vec3(side * 0.055 * h, 0.46 * h, bodyZ);
      vec3 relL = p - hipPiv;
      float shinW = 1.0 - smoothstep(0.18, 0.28, ny);
      float hindGallop = sin(gPhase + 2.85 + side * 0.40) * 0.66 * gallopBlend;
      float hindProwl = -side * sG * 0.50 * uUncannyMove * (1.0 - gallopBlend);
      // Na espreita e no windup, coxas firmes flexionadas com rebolado tenso antes do bote!
      float haunchBend = -(0.46 + 0.36 * uUncannyStalk + 0.42 * uUncannyWindup) + uUncannyLunge * 0.88 + uUncannyAttack * 0.24;
      float hockBend = (0.62 + 0.42 * uUncannyStalk + 0.50 * uUncannyWindup + max(0.0, -sin(gPhase + 2.85)) * 0.48 * gallopBlend) * (1.0 - uUncannyLunge * 0.65);
      vec3 rLeg = rotX(relL, haunchBend + hindGallop + hindProwl + hockBend * shinW * 0.72);
      p = mix(p, hipPiv + rLeg, legW);
    }

    // 4) Cintura & coluna: arqueamento fundo (lombo arqueado pra baixo + quadril empinado no windup/stalk!)
    float upperW = smoothstep(0.42, 0.62, ny) * (1.0 - tailW);
    if (upperW > 0.001) {
      vec3 waistPiv = vec3(0.0, 0.47 * h, bodyZ);
      vec3 relU = p - waistPiv;
      // Arqueamento felino profundo no stalk/windup + ofego quente + flexão elástica do galope!
      float spineArch = -(0.18 + 0.24 * uUncannyWindup + 0.14 * uUncannyStalk) + breathe * 0.075 + sG * 0.24 * gallopBlend;
      float sultrySway = sin(t * (2.8 + uUncannyMove * 2.4)) * (0.20 + 0.14 * uUncannyStalk) * (1.0 - gallopBlend * 0.55) + teaseWiggle * 0.7;
      float waistYaw = cos(t * (2.8 + uUncannyMove * 2.4)) * (0.22 + 0.14 * uUncannyStalk) + teaseWiggle * 0.9 + uUncannyAttack * sin(t * 21.0) * 0.30;
      vec3 rSpine = rotX(rotZ(rotY(relU, waistYaw), sultrySway), spineArch);
      float chestPant = 1.0 + breathe * (0.04 + 0.055 * uUncannyWindup + 0.03 * uUncannyAggro);
      rSpine.xz *= chestPant;
      p = mix(p, waistPiv + rSpine, upperW);
    }

    // 5) Cabeça de crânio de lobo: encarando obcecada e provocadora de 4 (inclinação sedutora/predatória!)
    float headW = smoothstep(0.74, 0.82, ny) * (1.0 - armMaskX);
    if (headW > 0.001) {
      vec3 neckPiv = vec3(0.0, 0.76 * h, bodyZ);
      vec3 relH = p - neckPiv;
      float headCounterPitch = -mix(0.94 + uUncannyWindup * 0.16, 0.22, max(uUncannyAttack, uUncannyStun)) + (uUncannyAttack * sin(t * 21.0) * 0.26) + breathe * 0.08;
      // Cabeça tombada observando a presa com fascínio malicioso + tremidinha no windup
      float wolfCock = sin(t * 1.45) * (0.34 + 0.26 * uUncannyStalk + 0.22 * uUncannyWindup) + uUncannyTwitch * sin(t * 58.0) * 0.36;
      float cornerPeekYaw = sin(t * 1.05) * (0.36 * (1.0 - uUncannyAggro) + 0.26 * uUncannyStalk) + uUncannyStun * sin(t * 22.0) * 0.35;
      vec3 rHead = rotZ(rotY(rotX(relH, headCounterPitch), cornerPeekYaw), wolfCock);
      p = mix(p, neckPiv + rHead, headW);
    }

    // 6) POSTURA QUADRÚPEDE GLOBAL ("DE 4") com quadril empinado + rebolado lateral provocador!
    float quadFactor = clamp(1.0 - uUncannyAttack * 0.68 - uUncannyStun * 0.55, 0.25, 1.0);
    float quadPitch = mix(0.38, 1.08 + uUncannyWindup * 0.22 + uUncannyLunge * 0.20 + sG * 0.10 * gallopBlend, quadFactor);
    vec3 bodyPivot = vec3(0.0, 0.46 * h, bodyZ);
    vec3 pQuad = bodyPivot + rotX(p - bodyPivot, quadPitch);
    float groundDrop = -0.17 * h * quadFactor - uUncannyWindup * 0.05 * h + uUncannyLunge * 0.14 * h + max(0.0, cG) * 0.08 * h * gallopBlend;
    pQuad.y = max(0.01, pQuad.y + groundDrop);
    // Rebolado lateral nítido nos quadris/traseira na espreita e no windup ("pounce wiggle")!
    float hipBand = smoothstep(0.05, 0.55, ny) * (1.0 - smoothstep(0.62, 0.85, ny));
    pQuad.x += (sin(t * (2.8 + uUncannyMove * 2.4)) * 0.065 * (1.0 - gallopBlend * 0.5) + teaseWiggle * 0.28) * h * (0.4 + 0.6 * hipBand);
    p = pQuad;
  }

  transformed += (uInvRelMat * vec4(p - entPos, 0.0)).xyz;
}
`;

const PSX_PROJECT_VERTEX = `
#include <project_vertex>
if (uSnapEnabled > 0.5 && gl_Position.w > 1.7) {
  float snapStrength = smoothstep(1.7, 4.2, gl_Position.w);
  vec4 snapped = gl_Position;
  snapped.xyz = gl_Position.xyz / gl_Position.w;
  snapped.x = floor(uSnapResolution * snapped.x + 0.5) / uSnapResolution;
  snapped.y = floor((uSnapResolution * 0.75) * snapped.y + 0.5) / (uSnapResolution * 0.75);
  snapped.xyz *= gl_Position.w;
  gl_Position.xy = mix(gl_Position.xy, snapped.xy, snapStrength);
}
`;

export function createUncannyUniformState(
  mode: UncannyShaderMode,
  entityHeight: number,
  entityRadius: number,
  rigParams?: UncannyRigParams,
): UncannyUniformState {
  const rp = rigParams ?? { armDropRad: 0, shoulderY: 0.78, shoulderX: 0.13, armMinY: 0.42 };
  return {
    uUncannyTime: { value: 0 },
    uUncannyMove: { value: 0 },
    uUncannyAggro: { value: 0 },
    uUncannyWindup: { value: 0 },
    uUncannyStalk: { value: 0 },
    uUncannyTwitch: { value: 0 },
    uUncannyAttack: { value: 0 },
    uUncannyLunge: { value: 0 },
    uUncannyFlee: { value: 0 },
    uUncannyStun: { value: 0 },
    uUncannyMode: { value: MODE_ID[mode] },
    uEntityHeight: { value: entityHeight },
    uEntityRadius: { value: entityRadius },
    uRigParams: { value: new THREE.Vector4(rp.armDropRad, rp.shoulderY, rp.shoulderX, rp.armMinY) },
  };
}

/**
 * Aplica o shader combinado PS1 Vertex-Snapping + De-A-Pose & Deformação GPU Uncanny a todos os meshes de um GLB.
 * Mantém uma ÚNICA chave de programa compilado (`psx-uncanny-v3`) compartilhada por todas as espécies!
 */
export function attachUncannyShaderToModel(
  model: THREE.Object3D,
  pivot: THREE.Object3D,
  sharedUniforms: UncannyUniformState,
): void {
  pivot.updateMatrixWorld(true);
  const invPivot = new THREE.Matrix4().copy(pivot.matrixWorld).invert();

  model.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    if ((obj as THREE.SkinnedMesh).isSkinnedMesh) return;

    const relMat = new THREE.Matrix4().multiplyMatrices(invPivot, mesh.matrixWorld);
    const invRelMat = new THREE.Matrix4().copy(relMat).invert();

    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const patched = mats.map((srcMat) => {
      if (!srcMat) return srcMat;
      const mat = srcMat.clone();
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.uSnapResolution = ps1Uniforms.uSnapResolution;
        shader.uniforms.uSnapEnabled = ps1Uniforms.uSnapEnabled;
        shader.uniforms.uUncannyTime = sharedUniforms.uUncannyTime;
        shader.uniforms.uUncannyMove = sharedUniforms.uUncannyMove;
        shader.uniforms.uUncannyAggro = sharedUniforms.uUncannyAggro;
        shader.uniforms.uUncannyWindup = sharedUniforms.uUncannyWindup;
        shader.uniforms.uUncannyStalk = sharedUniforms.uUncannyStalk;
        shader.uniforms.uUncannyTwitch = sharedUniforms.uUncannyTwitch;
        shader.uniforms.uUncannyAttack = sharedUniforms.uUncannyAttack;
        shader.uniforms.uUncannyLunge = sharedUniforms.uUncannyLunge;
        shader.uniforms.uUncannyFlee = sharedUniforms.uUncannyFlee;
        shader.uniforms.uUncannyStun = sharedUniforms.uUncannyStun;
        shader.uniforms.uUncannyMode = sharedUniforms.uUncannyMode;
        shader.uniforms.uEntityHeight = sharedUniforms.uEntityHeight;
        shader.uniforms.uEntityRadius = sharedUniforms.uEntityRadius;
        shader.uniforms.uRigParams = sharedUniforms.uRigParams;
        shader.uniforms.uRelMat = { value: relMat };
        shader.uniforms.uInvRelMat = { value: invRelMat };

        shader.vertexShader = UNCANNY_VERT_UNIFORMS + shader.vertexShader;
        shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', UNCANNY_BEGIN_VERTEX);
        shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', PSX_PROJECT_VERTEX);
      };
      mat.customProgramCacheKey = () => 'psx-uncanny-v3';
      return mat;
    });

    mesh.material = Array.isArray(mesh.material) ? patched : patched[0];
  });
}
