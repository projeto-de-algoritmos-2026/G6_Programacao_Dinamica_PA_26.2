import * as THREE from 'three';
import { LOOT_CATALOG, type EntityKind, type SpriteType } from '@spritebreach/shared';
import {
  ALL_ENTITY_KINDS,
  buildRadio3D,
  createEntityRig,
  createSpriteRig,
  preloadAllModels,
  type EntityRig,
  type RadioVisual,
  type SpriteRig,
} from './ModelRegistry.js';

export type DebugCategory = 'enemies' | 'sprites' | 'radios';
export type DebugViewMode = 'single' | 'gallery';
export type DebugEnemyState =
  | 'patrol'
  | 'stalk'
  | 'windup'
  | 'chase'
  | 'lunge'
  | 'attack'
  | 'flee'
  | 'stunned'
  | 'submerged'
  | 'death';
export type DebugSpriteState = 'idle' | 'curious' | 'happy' | 'flee' | 'sleeping';

interface SpawnedEntry {
  id: string;
  anchor: THREE.Group;
  center: THREE.Vector3;
  radius: number;
  update: (dtSec: number, timeSec: number) => void;
}

const DEFAULT_ENEMY_SPEEDS: Record<DebugEnemyState, number> = {
  patrol: 2.1,
  stalk: 3.4,
  windup: 0.0,
  chase: 8.6,
  lunge: 10.5,
  attack: 1.5,
  flee: 9.2,
  stunned: 0.0,
  submerged: 1.8,
  death: 0.0,
};

const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _center = new THREE.Vector3();
const _right = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function makeLabelSprite(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(9, 10, 14, 0.82)';
    ctx.fillRect(8, 12, 496, 72);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 12, 496, 72);
    ctx.fillStyle = '#f4f4f5';
    ctx.font = 'bold 30px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 28), 256, 48);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.3, 1);
  return sprite;
}

function disposeLabelSprites(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if ((obj as THREE.Sprite).isSprite) {
      const mat = (obj as THREE.Sprite).material;
      if (mat.map) mat.map.dispose();
      mat.dispose();
    }
  });
}

/**
 * Estúdio 3D interativo para o Modo Debug (inspeção 1-a-1 ou galeria completa)
 * de todos os Inimigos, Sprites e Rádios de SPRITEBREACH.
 * Zero PointLight dinâmico, zero alocações no loop de 60 FPS e dispose completo de VRAM.
 */
export class DebugShowcaseEngine {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private showcaseGroup = new THREE.Group();
  private studioGroup = new THREE.Group();
  private selectionRing: THREE.Mesh;

  private entries: SpawnedEntry[] = [];
  private category: DebugCategory = 'enemies';
  private viewMode: DebugViewMode = 'single';
  private selectedId: string = ALL_ENTITY_KINDS[0] ?? 'malo_entity';

  // Controles de animação
  private enemyState: DebugEnemyState = 'stalk';
  private enemySpeed = DEFAULT_ENEMY_SPEEDS.stalk;
  private enemyDist = 5.0;
  private spriteState: DebugSpriteState = 'idle';
  private spriteEquipped = false;
  private autoRotate = false;
  private deathElapsed = 0;

  // Câmera orbital + pan suave
  private orbitTheta = 0.45;
  private orbitPhi = 1.24;
  private orbitRadius = 3.8;
  private target = new THREE.Vector3(0, 1.0, 0);
  private desiredTarget = new THREE.Vector3(0, 1.0, 0);
  private desiredRadius = 3.8;

  // Input de ponteiro e teclado
  private draggingMode: 'none' | 'orbit' | 'pan' = 'none';
  private lastPtrX = 0;
  private lastPtrY = 0;
  private keys = new Set<string>();

  private rafId = 0;
  private lastNow = performance.now();
  private elapsed = 0;
  private disposed = false;

  constructor(private container: HTMLElement) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);

    this.scene.background = new THREE.Color(0x101218);
    this.scene.fog = new THREE.FogExp2(0x101218, 0.012);

    this.camera = new THREE.PerspectiveCamera(
      50,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.05,
      180,
    );

    // Iluminação fixa de estúdio (ZERO PointLight dinâmico!)
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x262936, 1.35);
    const key = new THREE.DirectionalLight(0xfff7ed, 1.55);
    key.position.set(8, 16, 10);
    const rim = new THREE.DirectionalLight(0x93c5fd, 0.75);
    rim.position.set(-10, 9, -12);
    this.scene.add(hemi, key, rim);

    // Chão e grade de medição (y = 0 exato para auditar contato com o piso!)
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshLambertMaterial({ color: 0x171a22 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.002;
    this.studioGroup.add(floor);

    const grid = new THREE.GridHelper(120, 120, 0x475569, 0x232836);
    grid.position.y = 0.001;
    this.studioGroup.add(grid);

    // Régua de altura vertical atrás do pedestal (1m, 2m, 3m)
    const rulerMat = new THREE.MeshBasicMaterial({ color: 0x64748b });
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 3.2, 0.03), rulerMat);
    post.position.set(-1.6, 1.6, -1.6);
    this.studioGroup.add(post);
    for (const h of [1, 2, 3]) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 0.03), rulerMat);
      tick.position.set(-1.46, h, -1.6);
      this.studioGroup.add(tick);
    }

    this.selectionRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.65, 28),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24, side: THREE.DoubleSide, transparent: true, opacity: 0.75 }),
    );
    this.selectionRing.rotation.x = -Math.PI / 2;
    this.selectionRing.position.y = 0.008;
    this.studioGroup.add(this.selectionRing);

    this.scene.add(this.studioGroup);
    this.scene.add(this.showcaseGroup);

    this.bindEvents();
    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  async initAssets(): Promise<void> {
    await preloadAllModels();
  }

  setCategoryAndSelection(category: DebugCategory, id: string, viewMode: DebugViewMode): void {
    const needsRebuild =
      this.category !== category || this.viewMode !== viewMode || viewMode === 'single' || this.entries.length === 0;
    this.category = category;
    this.selectedId = id;
    this.viewMode = viewMode;
    this.deathElapsed = 0;

    if (needsRebuild) {
      this.rebuildShowcase();
    }
    this.focusOnId(id, true);
  }

  setEnemyControls(state: DebugEnemyState, speed: number, dist: number): void {
    const wasDeath = this.enemyState === 'death';
    this.enemyState = state;
    this.enemySpeed = speed;
    this.enemyDist = dist;
    if (state === 'death' && !wasDeath) {
      this.deathElapsed = 0;
    } else if (wasDeath && state !== 'death') {
      // Reconstrói o rig para restaurar posição/escala pré-morte
      this.rebuildShowcase();
      this.focusOnId(this.selectedId, false);
    }
  }

  replayDeath(): void {
    this.deathElapsed = 0;
    this.rebuildShowcase();
    this.focusOnId(this.selectedId, false);
  }

  setSpriteControls(state: DebugSpriteState, equipped: boolean): void {
    this.spriteState = state;
    this.spriteEquipped = equipped;
  }

  setAutoRotate(enabled: boolean): void {
    this.autoRotate = enabled;
  }

  setShowGrid(visible: boolean): void {
    this.studioGroup.visible = visible;
  }

  resetCamera(): void {
    this.orbitTheta = 0.45;
    this.orbitPhi = 1.24;
    this.focusOnId(this.selectedId, true);
  }

  private clearShowcase(): void {
    disposeLabelSprites(this.showcaseGroup);
    while (this.showcaseGroup.children.length > 0) {
      this.showcaseGroup.remove(this.showcaseGroup.children[0]);
    }
    this.entries = [];
  }

  private rebuildShowcase(): void {
    this.clearShowcase();
    if (this.viewMode === 'single') {
      const entry = this.spawnItem(this.category, this.selectedId, 0, 0, false);
      if (entry) this.entries.push(entry);
      return;
    }

    // Modo Galeria: todos os itens da categoria lado a lado em grade organizada!
    const ids = this.getAllIdsForCategory(this.category);
    const cols = this.category === 'enemies' ? 8 : 6;
    const spacing = this.category === 'enemies' ? 4.8 : this.category === 'sprites' ? 1.85 : 1.45;
    const rows = Math.ceil(ids.length / cols);

    ids.forEach((id, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = (col - (cols - 1) * 0.5) * spacing;
      const z = (row - (rows - 1) * 0.5) * spacing;
      const entry = this.spawnItem(this.category, id, x, z, true);
      if (entry) this.entries.push(entry);
    });
  }

  private getAllIdsForCategory(category: DebugCategory): string[] {
    if (category === 'enemies') return [...ALL_ENTITY_KINDS];
    if (category === 'sprites') {
      return Object.values(LOOT_CATALOG)
        .filter((it) => it.category === 'sprite')
        .map((it) => it.catalogId);
    }
    return Object.values(LOOT_CATALOG)
      .filter((it) => it.catalogId.startsWith('radio_'))
      .map((it) => it.catalogId);
  }

  private spawnItem(
    category: DebugCategory,
    id: string,
    x: number,
    z: number,
    withLabel: boolean,
  ): SpawnedEntry | null {
    const anchor = new THREE.Group();
    anchor.position.set(x, 0, z);
    this.showcaseGroup.add(anchor);

    let updateFn: (dtSec: number, timeSec: number) => void;
    let labelText = id;
    let defaultRadius = 1.6;

    if (category === 'enemies') {
      const rig: EntityRig = createEntityRig(id as EntityKind);
      anchor.add(rig.root);
      const seedOffset = Math.random() * 6.0;
      const noop = () => {};
      updateFn = (dtSec, timeSec) => {
        if (this.enemyState === 'death' && rig.updateDeath) {
          const dur = rig.deathDuration ?? 1.9;
          rig.updateDeath(dtSec, timeSec + seedOffset, {
            x,
            z,
            elapsed: Math.min(this.deathElapsed, dur),
            duration: dur,
            fallDir: 1,
            spawnBlood: noop,
            spawnPool: noop,
            spawnAsh: noop,
          });
        } else {
          rig.update(dtSec, timeSec + seedOffset, this.enemyState, this.enemySpeed, this.enemyDist);
        }
      };
      // Avalia 1 frame para medir a bounding box da pose real!
      rig.update(0.016, 0, this.enemyState === 'death' ? 'stalk' : this.enemyState, this.enemySpeed, this.enemyDist);
      labelText = id.replace(/_/g, ' ').toUpperCase();
      defaultRadius = 2.4;
    } else if (category === 'sprites') {
      const entry = LOOT_CATALOG[id];
      const spriteType = (entry?.spriteType ?? 'lobby') as SpriteType;
      const rig: SpriteRig = createSpriteRig(spriteType);
      rig.root.position.y = 0.04;
      anchor.add(rig.root);
      const phase = Math.random() * Math.PI * 2;
      updateFn = (_dtSec, timeSec) => {
        rig.update(timeSec, phase, this.spriteEquipped, this.spriteState === 'sleeping', this.spriteState);
      };
      rig.update(0, phase, this.spriteEquipped, this.spriteState === 'sleeping', this.spriteState);
      labelText = entry?.name ?? id;
      defaultRadius = 0.9;
    } else {
      const entry = LOOT_CATALOG[id];
      const radio: RadioVisual = buildRadio3D(id);
      radio.group.position.y = 0.02;
      anchor.add(radio.group);
      const phase = Math.random() * Math.PI * 2;
      updateFn = (dtSec, timeSec) => {
        const flicker = 0.85 + Math.sin(timeSec * 19.0 + phase) * 0.1 + Math.sin(timeSec * 4.3) * 0.12;
        radio.dialMat.color.setHex(flicker > 0.9 ? radio.glowHexB : radio.glowHexA);
        if (radio.spinParts) {
          for (const sp of radio.spinParts) {
            sp.obj.rotation[sp.axis] += dtSec * sp.speed;
          }
        }
        if (radio.bobParts) {
          for (const bp of radio.bobParts) {
            bp.obj.position.y = bp.baseY + Math.sin(timeSec * bp.speed + phase + bp.offset) * bp.amp;
          }
        }
        if (radio.swingPivot) {
          radio.swingPivot.rotation.z = Math.sin(timeSec * 1.15 + phase) * 0.09;
          radio.swingPivot.rotation.x = Math.cos(timeSec * 0.78 + phase) * 0.045;
        }
      };
      labelText = entry?.name ?? id;
      defaultRadius = 0.85;
    }

    anchor.updateMatrixWorld(true);
    _box.setFromObject(anchor);
    const center = new THREE.Vector3(x, 0.8, z);
    let radius = defaultRadius;
    if (!_box.isEmpty()) {
      _box.getCenter(_center);
      _box.getSize(_size);
      center.copy(_center);
      const maxDim = Math.max(_size.x, _size.y, _size.z);
      radius = THREE.MathUtils.clamp(maxDim * 1.65, 0.75, 11.5);
    }

    if (withLabel) {
      const label = makeLabelSprite(labelText);
      const topY = _box.isEmpty() ? 2.2 : Math.max(0.85, _box.max.y + 0.35);
      label.position.set(0, topY, 0);
      anchor.add(label);
    }

    return { id, anchor, center, radius, update: updateFn };
  }

  private focusOnId(id: string, snapCamera: boolean): void {
    const found = this.entries.find((e) => e.id === id) ?? this.entries[0];
    if (!found) return;
    this.desiredTarget.copy(found.center);
    this.desiredRadius = this.viewMode === 'gallery' ? Math.max(found.radius * 1.4, 3.2) : found.radius;
    this.selectionRing.position.set(found.anchor.position.x, 0.008, found.anchor.position.z);
    const ringScale = THREE.MathUtils.clamp(found.radius * 0.38, 0.45, 2.6);
    this.selectionRing.scale.setScalar(ringScale);
    if (snapCamera) {
      this.target.copy(this.desiredTarget);
      this.orbitRadius = this.desiredRadius;
    }
  }

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    dom.addEventListener('wheel', this.onWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('resize', this.onResize);
  }

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;
    this.draggingMode = e.button === 2 || e.shiftKey ? 'pan' : 'orbit';
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.draggingMode === 'none') return;
    const dx = e.clientX - this.lastPtrX;
    const dy = e.clientY - this.lastPtrY;
    this.lastPtrX = e.clientX;
    this.lastPtrY = e.clientY;

    if (this.draggingMode === 'orbit') {
      this.orbitTheta -= dx * 0.0075;
      this.orbitPhi = THREE.MathUtils.clamp(this.orbitPhi - dy * 0.0065, 0.14, Math.PI * 0.49);
    } else {
      const panScale = this.orbitRadius * 0.0018;
      this.camera.getWorldDirection(_fwd);
      _right.crossVectors(_fwd, _up).normalize();
      this.desiredTarget.addScaledVector(_right, -dx * panScale);
      this.desiredTarget.y = Math.max(0.1, this.desiredTarget.y + dy * panScale);
    }
  };

  private onPointerUp = (): void => {
    this.draggingMode = 'none';
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 1.12 : 0.89;
    this.desiredRadius = THREE.MathUtils.clamp(this.desiredRadius * factor, 0.45, 55);
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    this.keys.add(e.code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onResize = (): void => {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dtSec = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.elapsed += dtSec;

    if (this.enemyState === 'death') {
      this.deathElapsed += dtSec;
    }

    if (this.autoRotate && this.draggingMode === 'none') {
      this.orbitTheta += dtSec * 0.55;
    }

    // Navegação livre WASD para passear pela galeria completa
    if (this.keys.size > 0) {
      const moveSpeed = Math.max(3.5, this.orbitRadius * 0.9) * dtSec;
      this.camera.getWorldDirection(_fwd);
      _fwd.y = 0;
      if (_fwd.lengthSq() > 0.0001) _fwd.normalize();
      _right.crossVectors(_fwd, _up).normalize();
      if (this.keys.has('KeyW')) this.desiredTarget.addScaledVector(_fwd, moveSpeed);
      if (this.keys.has('KeyS')) this.desiredTarget.addScaledVector(_fwd, -moveSpeed);
      if (this.keys.has('KeyD')) this.desiredTarget.addScaledVector(_right, moveSpeed);
      if (this.keys.has('KeyA')) this.desiredTarget.addScaledVector(_right, -moveSpeed);
      if (this.keys.has('KeyE')) this.desiredTarget.y += moveSpeed * 0.6;
      if (this.keys.has('KeyQ')) this.desiredTarget.y = Math.max(0.1, this.desiredTarget.y - moveSpeed * 0.6);
    }

    const camLerp = Math.min(1, dtSec * 9.0);
    this.target.lerp(this.desiredTarget, camLerp);
    this.orbitRadius = THREE.MathUtils.lerp(this.orbitRadius, this.desiredRadius, camLerp);

    const sinPhi = Math.sin(this.orbitPhi);
    this.camera.position.set(
      this.target.x + this.orbitRadius * sinPhi * Math.sin(this.orbitTheta),
      Math.max(0.08, this.target.y + this.orbitRadius * Math.cos(this.orbitPhi)),
      this.target.z + this.orbitRadius * sinPhi * Math.cos(this.orbitTheta),
    );
    this.camera.lookAt(this.target);

    for (let i = 0; i < this.entries.length; i++) {
      this.entries[i].update(dtSec, this.elapsed);
    }

    this.renderer.render(this.scene, this.camera);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    dom.removeEventListener('wheel', this.onWheel);
    dom.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('resize', this.onResize);

    this.clearShowcase();
    this.studioGroup.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.geometry) m.geometry.dispose();
      if (m.material) {
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of mats) mat.dispose();
      }
    });
    this.renderer.dispose();
    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}

export { DEFAULT_ENEMY_SPEEDS };
