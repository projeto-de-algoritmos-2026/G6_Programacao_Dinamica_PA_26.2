import * as THREE from 'three';
import type { EntityDeathContext, EntityRig } from './models/entityRigs.js';

interface TracerSlot {
  mesh: THREE.Mesh;
  expiresAt: number;
  active: boolean;
}

interface SparkSlot {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
  swirlPhase: number;
  bornAt: number;
  expiresAt: number;
  baseScale: number;
  active: boolean;
}

interface BloodPoolSlot {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  bornAt: number;
  expiresAt: number;
  targetScale: number;
  active: boolean;
}

function makeBloodPuddleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  // Poça irregular de sangue escuro estilo PS1 (sem borda circular artificial!)
  const blobs = [
    [32, 32, 18],
    [22, 28, 12],
    [43, 35, 11],
    [30, 44, 10],
    [37, 21, 9],
    [16, 39, 6],
    [49, 25, 5],
    [25, 16, 5],
  ];
  ctx.fillStyle = '#4c050a';
  for (const [bx, by, r] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#7f0b12';
  for (const [bx, by, r] of blobs.slice(0, 5)) {
    ctx.beginPath();
    ctx.arc(bx, by, r * 0.62, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface ZoneLightPreset {
  sky: number;
  ground: number;
  hemi: number;
  dir: number;
}

export const ZONE_LIGHT_PRESETS: Record<number, ZoneLightPreset> = {
  // === 1. CLARAS / LUZ MÉDIA AMENA LIMINAL (exposição sob fluorescentes — o monstro te vê de longe!) ===
  // Nível 0 — O Lobby (amarelo fluorescente médio-ameno clássico das Backrooms)
  0: { sky: 0xf7e8b2, ground: 0x3b331b, hemi: 0.96, dir: 0.5 },
  // Nível 974 — A Casa do Kitty (pastel ameno inquietante)
  2: { sky: 0xf5cfe6, ground: 0x6b3a7d, hemi: 1.15, dir: 0.62 },
  // Nível 37 — Poolrooms (claridade aquática limpa e ecoante)
  3: { sky: 0xcff6fc, ground: 0x2a6c7a, hemi: 1.28, dir: 0.68 },
  // Nível 4 — Escritório Abandonado (luz fria média de escritório vazio)
  9: { sky: 0xc2d0de, ground: 0x2f3842, hemi: 1.02, dir: 0.54 },
  // The End ("O Fim" — biblioteca silenciosa iluminada)
  13: { sky: 0xe6e3dc, ground: 0x45413c, hemi: 1.1, dir: 0.58 },
  // Nível 33 — O Shopping Infinito (claraboia sépia nostálgica)
  15: { sky: 0xe8d0aa, ground: 0x4a3a28, hemi: 1.12, dir: 0.58 },
  // Nível 150 — A Estufa Solar (sol artificial claro e abafado)
  16: { sky: 0xfaf0a8, ground: 0x4e5e2e, hemi: 1.38, dir: 0.78 },

  // === 2. NEBLINÃO DENSO (silhuetas surgem do meio da névoa!) ===
  // Nível 1 — Zona Habitável (armazém cinza tomado por neblinão)
  1: { sky: 0xbac4cf, ground: 0x2c3440, hemi: 0.84, dir: 0.42 },
  // Nível Fun (=)) — Diversão (névoa festiva opressiva)
  4: { sky: 0xe0adc6, ground: 0x3d2233, hemi: 0.82, dir: 0.42 },
  // Nível 94 — Animação (trigais sob neblinão branco surreal)
  6: { sky: 0xd9e8e0, ground: 0x3b5c30, hemi: 1.2, dir: 0.6 },
  // Nível 188 — O Pátio das Janelas (pátio nublado com neblina espessa)
  8: { sky: 0xd9ded6, ground: 0x42473e, hemi: 1.15, dir: 0.56 },
  // Nível 11 — A Cidade Infinita (neblina urbana densa)
  11: { sky: 0xc0cad4, ground: 0x353c45, hemi: 1.06, dir: 0.52 },

  // === 3. NOITE PROFUNDA / BREU OPRESSIVO (lanterna essencial!) ===
  // Nível ! — Corra Pela Sua Vida! (corredor hospitalar em alarme vermelho)
  5: { sky: 0xd42c2c, ground: 0x170405, hemi: 0.34, dir: 0.2 },
  // Nível 3999 — O Verdadeiro Fim (fliperama neon no breu espacial)
  7: { sky: 0x8b5cf6, ground: 0x100c29, hemi: 0.48, dir: 0.26 },
  // Nível 5 — Hotel do Terror (corredores vitorianos quase apagados)
  10: { sky: 0xc29356, ground: 0x1d0a0f, hemi: 0.42, dir: 0.22 },
  // Nível 7 — Talassofobia (oceano abissal profundo)
  12: { sky: 0x163152, ground: 0x040e18, hemi: 0.32, dir: 0.16 },
  // Nível 9 — Os Subúrbios Noturnos (madrugada profunda)
  14: { sky: 0x2b3b63, ground: 0x070b18, hemi: 0.34, dir: 0.18 },
};

export const BLACKOUT_LIGHT_PRESET: ZoneLightPreset = {
  sky: 0x1a121f,
  ground: 0x040206,
  hemi: 0.13,
  dir: 0.07,
};

interface ShellSlot {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  expiresAt: number;
  bounced: boolean;
  active: boolean;
}

/** Pool zero-GC de traçantes 3D, estojos ejetados, faíscas, sangue, poças e cinzas (SRP). */
export class CombatFxPool {
  private tracers: TracerSlot[] = [];
  private sparks: SparkSlot[] = [];
  private shells: ShellSlot[] = [];
  private bloodPools: BloodPoolSlot[] = [];
  private tracerGeo = new THREE.CylinderGeometry(0.022, 0.01, 1, 5);
  private tracerMats = new Map<number, THREE.MeshBasicMaterial>();
  private sparkGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  private shellGeo = new THREE.CylinderGeometry(0.013, 0.013, 0.052, 5);
  private brassMat = new THREE.MeshLambertMaterial({ color: 0xeab308, emissive: 0x713f12, emissiveIntensity: 0.35 });
  private shotgunHullMat = new THREE.MeshLambertMaterial({ color: 0xdc2626, emissive: 0x7f1d1d, emissiveIntensity: 0.35 });
  private poolGeo = new THREE.PlaneGeometry(1.45, 1.45);
  private poolTex = makeBloodPuddleTexture();
  private wallSparkMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });
  private bloodBrightMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });
  private bloodDarkMat = new THREE.MeshBasicMaterial({ color: 0x5c060c });
  private ashDarkMat = new THREE.MeshBasicMaterial({ color: 0x181418 });
  private emberMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });
  private tmpDelta = new THREE.Vector3();
  private tmpMid = new THREE.Vector3();
  private tmpUp = new THREE.Vector3(0, 1, 0);

  constructor(private scene: THREE.Scene) {
    this.poolGeo.rotateX(-Math.PI / 2);
  }

  private allocParticle(mat: THREE.MeshBasicMaterial, maxPool = 140): SparkSlot | null {
    let slot = this.sparks.find((s) => !s.active);
    if (!slot) {
      if (this.sparks.length >= maxPool) return null;
      const mesh = new THREE.Mesh(this.sparkGeo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      slot = {
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 11.5,
        swirlPhase: 0,
        bornAt: 0,
        expiresAt: 0,
        baseScale: 1,
        active: true,
      };
      this.sparks.push(slot);
    } else {
      slot.mesh.material = mat;
      slot.mesh.visible = true;
      slot.active = true;
    }
    return slot;
  }

  spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number, thickness = 1.0, durationMs = 68): void {
    this.tmpDelta.subVectors(end, start);
    const rawDist = this.tmpDelta.length();
    if (rawDist < 0.05) return;
    // CRÍTICO: normaliza pelo rawDist REAL antes de limitar o comprimento visual,
    // senão setFromUnitVectors recebe vetor não-unitário quando rawDist > 32m e distorce a origem!
    this.tmpDelta.divideScalar(rawDist);
    const length = Math.max(0.2, Math.min(68, rawDist));

    let mat = this.tracerMats.get(color);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color });
      this.tracerMats.set(color, mat);
    }
    let slot = this.tracers.find((t) => !t.active);
    if (!slot) {
      const mesh = new THREE.Mesh(this.tracerGeo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      slot = { mesh, expiresAt: 0, active: true };
      this.tracers.push(slot);
    } else {
      slot.mesh.material = mat;
      slot.mesh.visible = true;
      slot.active = true;
    }

    this.tmpMid.copy(start).addScaledVector(this.tmpDelta, length * 0.5);
    slot.mesh.position.copy(this.tmpMid);
    slot.mesh.scale.set(thickness, length, thickness);
    slot.mesh.quaternion.setFromUnitVectors(this.tmpUp, this.tmpDelta);
    slot.expiresAt = performance.now() + durationMs;
  }

  /** Ejeta um estojo girando para a direita (latão ou cartucho vermelho 12G!) — zero-GC! */
  spawnShellCasing(origin: THREE.Vector3, rightDirX: number, rightDirZ: number, isShotgun: boolean): void {
    const mat = isShotgun ? this.shotgunHullMat : this.brassMat;
    let slot = this.shells.find((s) => !s.active);
    if (!slot) {
      if (this.shells.length >= 28) return;
      const mesh = new THREE.Mesh(this.shellGeo, mat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      slot = { mesh, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, expiresAt: 0, bounced: false, active: true };
      this.shells.push(slot);
    } else {
      slot.mesh.material = mat;
      slot.mesh.visible = true;
      slot.active = true;
    }

    slot.mesh.position.copy(origin);
    slot.mesh.scale.setScalar(isShotgun ? 1.45 : 0.95);
    slot.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
    const sideSpd = (isShotgun ? 1.9 : 2.3) + Math.random() * 0.85;
    slot.vx = rightDirX * sideSpd + (Math.random() - 0.5) * 0.55;
    slot.vz = rightDirZ * sideSpd + (Math.random() - 0.5) * 0.55;
    slot.vy = 1.65 + Math.random() * 0.8;
    slot.rx = (Math.random() - 0.5) * 26;
    slot.rz = (Math.random() - 0.5) * 26;
    slot.bounced = false;
    slot.expiresAt = performance.now() + 1850;
  }

  spawnImpact(pos: THREE.Vector3, isBlood: boolean): void {
    const now = performance.now();
    for (let k = 0; k < 4; k++) {
      const mat = isBlood
        ? k % 2 === 0
          ? this.bloodBrightMat
          : this.bloodDarkMat
        : this.wallSparkMat;
      const slot = this.allocParticle(mat);
      if (!slot) continue;
      slot.mesh.position.copy(pos);
      slot.baseScale = isBlood ? 1.15 : 0.9;
      slot.mesh.scale.setScalar(slot.baseScale);
      slot.vx = (Math.random() - 0.5) * 4.2;
      slot.vy = 0.8 + Math.random() * 2.6;
      slot.vz = (Math.random() - 0.5) * 4.2;
      slot.gravity = 12.0;
      slot.swirlPhase = 0;
      slot.bornAt = now;
      slot.expiresAt = now + (isBlood ? 340 : 170);
    }
  }

  /** Jato direcional de sangue visceral PS1 ao acertar monstros ou durante agonia! */
  spawnBloodBurst(
    x: number,
    y: number,
    z: number,
    dirX: number,
    dirZ: number,
    count = 10,
    heavy = false,
  ): void {
    const now = performance.now();
    for (let k = 0; k < count; k++) {
      const mat = k % 3 === 0 ? this.bloodDarkMat : this.bloodBrightMat;
      const slot = this.allocParticle(mat);
      if (!slot) continue;
      slot.mesh.position.set(
        x + (Math.random() - 0.5) * 0.35,
        y + (Math.random() - 0.5) * 0.45,
        z + (Math.random() - 0.5) * 0.35,
      );
      slot.baseScale = (heavy ? 1.35 : 0.85) + Math.random() * 0.95;
      slot.mesh.scale.setScalar(slot.baseScale);
      const spray = (heavy ? 3.2 : 2.2) + Math.random() * 3.4;
      slot.vx = dirX * spray + (Math.random() - 0.5) * (heavy ? 4.4 : 2.8);
      slot.vy = (heavy ? 1.6 : 0.8) + Math.random() * (heavy ? 3.4 : 2.4);
      slot.vz = dirZ * spray + (Math.random() - 0.5) * (heavy ? 4.4 : 2.8);
      slot.gravity = 13.5;
      slot.swirlPhase = 0;
      slot.bornAt = now;
      slot.expiresAt = now + 380 + Math.random() * 280;
    }
  }

  /** Poça de sangue PS1 no chão que se expande sob monstros feridos/morrendo (pool reciclável!). */
  spawnBloodPool(x: number, z: number, targetScale = 1.0): void {
    const now = performance.now();
    let slot = this.bloodPools.find((p) => !p.active);
    if (!slot) {
      if (this.bloodPools.length < 24) {
        const mat = new THREE.MeshBasicMaterial({
          map: this.poolTex,
          transparent: true,
          opacity: 0.88,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(this.poolGeo, mat);
        mesh.frustumCulled = true;
        this.scene.add(mesh);
        slot = { mesh, mat, bornAt: 0, expiresAt: 0, targetScale: 1, active: true };
        this.bloodPools.push(slot);
      } else {
        // Recicla a poça mais antiga (zero alocação!)
        slot = this.bloodPools.reduce((a, b) => (a.bornAt < b.bornAt ? a : b));
      }
    }
    slot.active = true;
    slot.mesh.visible = true;
    slot.mesh.position.set(
      x + (Math.random() - 0.5) * 0.35,
      0.025 + Math.random() * 0.006,
      z + (Math.random() - 0.5) * 0.35,
    );
    slot.mesh.rotation.y = Math.random() * Math.PI * 2;
    slot.mesh.scale.setScalar(0.18);
    slot.mat.opacity = 0.88;
    slot.bornAt = now;
    slot.expiresAt = now + 18000;
    slot.targetScale = targetScale * (0.85 + Math.random() * 0.4);
  }

  /** Cinzas escuras + brasas carmesim subindo enquanto o monstro desintegra! */
  spawnDisintegrationAsh(x: number, y: number, z: number, radius = 0.65, count = 7): void {
    const now = performance.now();
    for (let k = 0; k < count; k++) {
      const roll = Math.random();
      const mat = roll < 0.58 ? this.ashDarkMat : roll < 0.86 ? this.bloodDarkMat : this.emberMat;
      const slot = this.allocParticle(mat);
      if (!slot) continue;
      slot.mesh.position.set(
        x + (Math.random() - 0.5) * radius * 2,
        Math.max(0.08, y + (Math.random() - 0.3) * 1.15),
        z + (Math.random() - 0.5) * radius * 2,
      );
      slot.baseScale = 0.8 + Math.random() * 1.3;
      slot.mesh.scale.setScalar(slot.baseScale);
      slot.vx = (Math.random() - 0.5) * 1.1;
      slot.vy = 0.9 + Math.random() * 1.85;
      slot.vz = (Math.random() - 0.5) * 1.1;
      slot.gravity = -0.75; // Flutua suavemente para cima evaporando!
      slot.swirlPhase = Math.random() * Math.PI * 2;
      slot.bornAt = now;
      slot.expiresAt = now + 650 + Math.random() * 550;
    }
  }

  update(now: number, dtSec: number): void {
    for (let i = 0; i < this.tracers.length; i++) {
      const t = this.tracers[i];
      if (t.active && now >= t.expiresAt) {
        t.active = false;
        t.mesh.visible = false;
      }
    }
    for (let i = 0; i < this.sparks.length; i++) {
      const s = this.sparks[i];
      if (!s.active) continue;
      if (now >= s.expiresAt) {
        s.active = false;
        s.mesh.visible = false;
        continue;
      }
      if (s.gravity < 0) {
        // Turbulência orgânica nas cinzas subindo
        s.swirlPhase += dtSec * 6.5;
        s.mesh.position.x += (s.vx + Math.cos(s.swirlPhase) * 0.75) * dtSec;
        s.mesh.position.z += (s.vz + Math.sin(s.swirlPhase) * 0.75) * dtSec;
      } else {
        s.mesh.position.x += s.vx * dtSec;
        s.mesh.position.z += s.vz * dtSec;
      }
      s.mesh.position.y += s.vy * dtSec;
      s.vy -= s.gravity * dtSec;
      if (s.gravity > 0 && s.mesh.position.y < 0.04) {
        s.mesh.position.y = 0.04;
        s.vx *= 0.45;
        s.vz *= 0.45;
        s.vy = 0;
      }
      const life = Math.max(0, (s.expiresAt - now) / Math.max(1, s.expiresAt - s.bornAt));
      s.mesh.scale.setScalar(Math.max(0.08, s.baseScale * life));
    }
    for (let i = 0; i < this.shells.length; i++) {
      const sh = this.shells[i];
      if (!sh.active) continue;
      if (now >= sh.expiresAt) {
        sh.active = false;
        sh.mesh.visible = false;
        continue;
      }
      sh.mesh.position.x += sh.vx * dtSec;
      sh.mesh.position.y += sh.vy * dtSec;
      sh.mesh.position.z += sh.vz * dtSec;
      sh.vy -= 12.5 * dtSec;
      if (sh.mesh.position.y < 0.024) {
        sh.mesh.position.y = 0.024;
        if (!sh.bounced) {
          sh.bounced = true;
          sh.vy = Math.abs(sh.vy) * 0.34;
          sh.vx *= 0.45;
          sh.vz *= 0.45;
          sh.rx *= 0.3;
          sh.rz *= 0.3;
        } else {
          sh.vy = 0;
          sh.vx *= 0.72;
          sh.vz *= 0.72;
          sh.rx = 0;
          sh.rz = 0;
        }
      }
      sh.mesh.rotation.x += sh.rx * dtSec;
      sh.mesh.rotation.z += sh.rz * dtSec;
    }
    for (let i = 0; i < this.bloodPools.length; i++) {
      const p = this.bloodPools[i];
      if (!p.active) continue;
      if (now >= p.expiresAt) {
        p.active = false;
        p.mesh.visible = false;
        continue;
      }
      const age = (now - p.bornAt) / 1000;
      const grow = Math.min(1, age / 0.7);
      p.mesh.scale.setScalar(THREE.MathUtils.lerp(0.18, p.targetScale, grow));
      const remaining = (p.expiresAt - now) / 1000;
      p.mat.opacity = remaining < 3.0 ? Math.max(0, (remaining / 3.0) * 0.88) : 0.88;
    }
  }

  dispose(): void {
    this.tracerGeo.dispose();
    this.sparkGeo.dispose();
    this.shellGeo.dispose();
    this.brassMat.dispose();
    this.shotgunHullMat.dispose();
    this.poolGeo.dispose();
    this.poolTex.dispose();
    this.wallSparkMat.dispose();
    this.bloodBrightMat.dispose();
    this.bloodDarkMat.dispose();
    this.ashDarkMat.dispose();
    this.emberMat.dispose();
    for (const m of this.tracerMats.values()) m.dispose();
    this.tracerMats.clear();
    for (const p of this.bloodPools) p.mat.dispose();
    this.bloodPools = [];
  }
}

interface DyingEntitySlot {
  rig: EntityRig;
  x: number;
  z: number;
  baseYaw: number;
  fallDir: number;
  elapsed: number;
  duration: number;
  nextBloodAt: number;
  nextAshAt: number;
  clonedMats: Array<{ mat: THREE.Material; baseOpacity: number }>;
  deathCtx: EntityDeathContext;
}

/**
 * Gerencia a morte única de cada espécie de monstro (SRP):
 * - Clona materiais apenas da instância morrendo para permitir fade/escurecimento sem afetar vivos.
 * - Delega a coreografia esquelética/estrutural única para `rig.updateDeath(...)` de cada espécie!
 * - Garante sangramento, desintegração final em cinzas e liberação limpa de VRAM ao encerrar.
 */
export class EntityDeathController {
  private dying: DyingEntitySlot[] = [];
  private ashColor = new THREE.Color(0x160508);
  private crimsonEmissive = new THREE.Color(0x7f0b12);

  constructor(
    private scene: THREE.Scene,
    private fx: CombatFxPool,
  ) {}

  startDeath(rig: EntityRig): void {
    const x = rig.root.position.x;
    const z = rig.root.position.z;
    const duration = rig.deathDuration ?? 2.65;
    const fallDir = Math.random() < 0.5 ? 1 : -1;

    // Clona materiais apenas desta instância morrendo para fazer fade sem afetar outros monstros vivos!
    const clonedMats: Array<{ mat: THREE.Material; baseOpacity: number }> = [];
    rig.root.traverse((obj) => {
      const mObj = obj as THREE.Mesh | THREE.Sprite;
      if (!mObj.material) return;
      if (Array.isArray(mObj.material)) {
        const arr = mObj.material.map((m) => {
          const cl = m.clone();
          cl.transparent = true;
          clonedMats.push({ mat: cl, baseOpacity: cl.opacity ?? 1 });
          return cl;
        });
        mObj.material = arr;
      } else {
        const cl = mObj.material.clone();
        cl.transparent = true;
        clonedMats.push({ mat: cl, baseOpacity: cl.opacity ?? 1 });
        mObj.material = cl;
      }
    });

    // Poça de sangue arterial + explosão inicial de sangue no golpe fatal
    this.fx.spawnBloodPool(x, z, 1.55);
    this.fx.spawnBloodBurst(x, 1.28, z, Math.random() - 0.5, Math.random() - 0.5, 14, true);

    const deathCtx: EntityDeathContext = {
      x,
      z,
      elapsed: 0,
      duration,
      fallDir,
      spawnBlood: (bx, by, bz, count, heavy = false) => {
        this.fx.spawnBloodBurst(
          bx,
          by,
          bz,
          (Math.random() - 0.5) * 1.6,
          (Math.random() - 0.5) * 1.6,
          count,
          heavy,
        );
      },
      spawnPool: (px, pz, scale) => {
        this.fx.spawnBloodPool(px, pz, scale);
      },
      spawnAsh: (ax, ay, az, radius, count) => {
        this.fx.spawnDisintegrationAsh(ax, ay, az, radius, count);
      },
    };

    this.dying.push({
      rig,
      x,
      z,
      baseYaw: rig.root.rotation.y,
      fallDir,
      elapsed: 0,
      duration,
      nextBloodAt: 0.22,
      nextAshAt: duration * 0.58,
      clonedMats,
      deathCtx,
    });
  }

  update(dtSec: number, timeSec: number): void {
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      d.elapsed += dtSec;
      d.deathCtx.elapsed = d.elapsed;

      if (d.elapsed >= d.duration) {
        this.scene.remove(d.rig.root);
        for (const entry of d.clonedMats) entry.mat.dispose();
        this.dying.splice(i, 1);
        continue;
      }

      const normP = d.elapsed / d.duration;

      if (d.rig.updateDeath) {
        // Coreografia de morte ÚNICA da espécie!
        d.rig.updateDeath(dtSec, timeSec, d.deathCtx);

        // Agonia carmesim inicial + desintegração suave em cinzas no terço final
        if (normP < 0.52) {
          const pulse = 0.35 + Math.abs(Math.sin(timeSec * 16)) * 0.4;
          for (const entry of d.clonedMats) {
            const lm = entry.mat as THREE.MeshLambertMaterial;
            if (lm.emissive) {
              lm.emissive.lerp(this.crimsonEmissive, 0.08);
              lm.emissiveIntensity = pulse;
            }
          }
          if (d.elapsed >= d.nextBloodAt) {
            d.nextBloodAt += 0.28;
            d.deathCtx.spawnBlood(
              d.x + (Math.random() - 0.5) * 0.45,
              0.45 + (1 - normP * 1.6) * 0.75,
              d.z + (Math.random() - 0.5) * 0.45,
              5,
              false,
            );
          }
        } else {
          const fadeP = Math.min(1, (normP - 0.52) / 0.48);
          const flicker = fadeP > 0.35 && Math.sin(timeSec * 44 + i) > 0.78 ? 0.58 : 1.0;
          const alpha = Math.max(0, (1 - fadeP) * (1 - fadeP * 0.28) * flicker);
          for (const entry of d.clonedMats) {
            entry.mat.opacity = entry.baseOpacity * alpha;
            const cm = entry.mat as THREE.MeshLambertMaterial;
            if (cm.color) cm.color.lerp(this.ashColor, 0.08);
            if (cm.emissive) cm.emissive.lerp(this.ashColor, 0.1);
          }
          if (d.elapsed >= d.nextAshAt) {
            d.nextAshAt += 0.085;
            this.fx.spawnDisintegrationAsh(d.x, 0.32 + fadeP * 0.5, d.z, 0.72 * (1 - fadeP * 0.4), 6);
          }
        }
        continue;
      }

      // Fallback genérico (caso algum rig futuro não defina updateDeath)
      if (d.elapsed < 1.35) {
        const p = d.elapsed / 1.35;
        const easeFall = 1 - Math.pow(1 - p, 2.4);
        d.rig.update(dtSec, timeSec, 'stunned', 0, 5);
        const spasm = Math.sin(timeSec * 38 + i) * (1 - p * 0.45);
        d.rig.root.rotation.x = easeFall * 1.28 * d.fallDir + spasm * 0.18;
        d.rig.root.rotation.z = spasm * 0.42 + easeFall * 0.35 * d.fallDir;
        d.rig.root.rotation.y = d.baseYaw + Math.sin(timeSec * 22) * 0.25 * (1 - p * 0.5);
        d.rig.root.position.y = THREE.MathUtils.lerp(0, 0.18, easeFall) + Math.abs(spasm) * 0.09;
      } else {
        const p = Math.min(1, (d.elapsed - 1.35) / 1.3);
        const alpha = Math.max(0, 1 - p);
        d.rig.root.scale.setScalar(Math.max(0.05, 1 - p * 0.8));
        for (const entry of d.clonedMats) entry.mat.opacity = entry.baseOpacity * alpha;
      }
    }
  }

  dispose(): void {
    for (const d of this.dying) {
      this.scene.remove(d.rig.root);
      for (const entry of d.clonedMats) entry.mat.dispose();
    }
    this.dying = [];
  }
}
