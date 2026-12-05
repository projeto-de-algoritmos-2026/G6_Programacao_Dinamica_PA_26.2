import * as THREE from 'three';
import { Client, Room } from 'colyseus.js';
import {
  castRayGrid,
  GAME_CONSTANTS,
  generateBackroomsMap,
  getZoneAtGrid,
  LOOT_CATALOG,
  WEAPONS,
  worldToGrid,
  type BackroomsMap,
  type BackpackItemDTO,
  type EntityKind,
  type KnapsackResult,
  type RaidReport,
  type Rarity,
  type WeaponId,
} from '@spritebreach/shared';
import { useGameStore, type NearbyLootItem } from '../store/gameStore.js';
import { AudioEngine } from './AudioEngine.js';
import { BackroomsBuilder } from './BackroomsBuilder.js';
import {
  createEntityRig,
  createPlayerRig,
  createWorldPickupRig,
  preloadAllModels,
  type EntityRig,
  type PlayerRig,
  type WorldPickupRig,
} from './ModelRegistry.js';
import { PlayerController } from './PlayerController.js';
import { PS1Renderer } from './PS1Renderer.js';

interface TracerFX {
  mesh: THREE.Mesh;
  expiresAt: number;
}

interface TrackedPlayer {
  rig: PlayerRig;
  prevX: number;
  prevZ: number;
  smoothedSpeed: number;
}

interface TrackedEntity {
  rig: EntityRig;
  prevX: number;
  prevZ: number;
  smoothedSpeed: number;
}

export class GameEngine {
  private ps1: PS1Renderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.12, 95);
  // Lanterna tática forte saindo direto da arma/protagonista + luz de rebote curta
  private flashlight = new THREE.SpotLight(0xfff6dc, 42, 46, Math.PI / 3.7, 0.42, 1.15);
  private flashlightTarget = new THREE.Object3D();
  private flashlightBounce = new THREE.PointLight(0xfff4d4, 3.2, 9, 1.4);
  private flickerLight = new THREE.PointLight(0xfff2be, 2.2, 16, 1.8);
  private audio = new AudioEngine();
  private controller: PlayerController;
  private builder: BackroomsBuilder | null = null;
  private map: BackroomsMap | null = null;

  private client: Client;
  private room: Room | null = null;

  private playerRigs = new Map<string, TrackedPlayer>();
  private entityRigs = new Map<string, TrackedEntity>();
  private worldItemRigs = new Map<string, WorldPickupRig>();
  private tracers: TracerFX[] = [];

  private rafId = 0;
  private lastFrameTime = performance.now();
  private inputSeq = 0;
  private lastNetworkInputAt = 0;
  private lastHudSyncAt = 0;
  private lastShotAt = 0;
  private lastLocalMoveX = 0;
  private lastLocalMoveZ = 0;
  private lastSpriteChirpAt = 0;
  private lastExtBeepAt = 0;
  private lastHorrorScreechAt = 0;
  private fpsCounter = { frames: 0, lastReset: performance.now(), value: 60 };
  private disposed = false;

  constructor(private container: HTMLElement) {
    this.ps1 = new PS1Renderer(container);
    const { ps1Scale, ps1VertexSnap } = useGameStore.getState();
    this.ps1.setConfig(ps1Scale, ps1VertexSnap);

    this.scene.fog = new THREE.FogExp2(0x1a170b, 0.068);
    this.scene.background = new THREE.Color(0x1a170b);

    // Iluminação sombria PSX Horror: ambiente baixo + lanterna forte + fluorescente piscando
    const hemi = new THREE.HemisphereLight(0xfff0c0, 0x1a170e, 0.52);
    const dirLight = new THREE.DirectionalLight(0xffeec0, 0.38);
    dirLight.position.set(16, 28, 10);
    this.scene.add(hemi, dirLight);

    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.scene.add(this.flashlightBounce);
    this.scene.add(this.flickerLight);
    this.flashlight.target = this.flashlightTarget;

    const serverUrl = import.meta.env.VITE_SERVER_URL || 'ws://localhost:2567';
    this.client = new Client(serverUrl);

    this.controller = new PlayerController(this.ps1.renderer.domElement, {
      onInteract: () => this.interactNearest(),
      onToggleScanner: () => this.toggleScanner(),
      onActivateSprite: () => this.activateFirstSprite(),
      onToggleFlashlight: (on) => {
        this.flashlight.visible = on;
        this.flashlightBounce.visible = on;
        useGameStore.getState().updateHud({ flashlightOn: on });
      },
      onPointerLockChange: (locked) => {
        useGameStore.getState().updateHud({ pointerLocked: locked });
      },
    });

    window.addEventListener('resize', this.handleResize);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.ps1.resize();
  };

  async connect(nickname: string, suitColor: string, soloMode: boolean): Promise<void> {
    const store = useGameStore.getState();
    store.setConnecting(true, null);

    try {
      // Pré-carrega todos os modelos 3D reais (.glb) antes de spawnar jogadores e monstros
      await preloadAllModels();
      const room = await this.client.joinOrCreate('raid', { nickname, suitColor, soloMode });
      this.room = room;
      store.updateHud({ playerId: room.sessionId });

      room.onMessage('toast', (payload: { type: 'info' | 'warning' | 'alert'; message: string }) => {
        useGameStore.getState().pushToast(payload.type, payload.message);
      });

      room.onMessage('hit_feedback', (payload: { targetType: 'player' | 'entity' }) => {
        this.audio.playHitmarker();
        useGameStore.getState().updateHud({ hitmarker: payload.targetType });
        setTimeout(() => {
          useGameStore.getState().updateHud({ hitmarker: 'none' });
        }, 140);
      });

      room.onMessage('knapsack_result', (result: KnapsackResult) => {
        useGameStore.getState().setKnapsackResult(result);
        useGameStore.getState().pushToast(
          'info',
          `Mochila otimizada! Valor máximo: ${result.maxValue} (${result.totalWeight}/${result.capacity}kg)`,
        );
      });

      room.onMessage('raid_report', (report: RaidReport) => {
        this.controller.exitPointerLock();
        useGameStore.getState().setRaidReport(report);
        useGameStore.getState().recordRaidToStash(report);
        useGameStore.getState().setScreen('report');
      });

      room.onMessage(
        'shot_fx',
        (fx: { shooterId: string; x: number; z: number; dx: number; dz: number }) => {
          const shooterEntry = this.playerRigs.get(fx.shooterId);
          const origin = shooterEntry
            ? shooterEntry.rig.getMuzzleWorldPosition(new THREE.Vector3())
            : new THREE.Vector3(fx.x, 1.25, fx.z);
          const target = origin.clone().add(new THREE.Vector3(fx.dx * 24, 0, fx.dz * 24));
          this.spawnTracer(origin, target, 0xfbbf24);
          shooterEntry?.rig.triggerRecoil();
        },
      );

      room.onMessage('sprite_flash', (fx: { x: number; z: number }) => {
        this.spawnTracer(
          new THREE.Vector3(fx.x, 1.2, fx.z),
          new THREE.Vector3(fx.x + 4, 1.5, fx.z),
          0xfde047,
        );
      });

      room.onStateChange.once((state: any) => {
        this.buildWorld(state.seed);
        const me = state.players.get(room.sessionId);
        if (me) {
          this.controller.x = me.x;
          this.controller.z = me.z;
        }
        store.setConnecting(false, null);
        store.setScreen('playing');
      });

      this.startLoop();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar ao servidor Colyseus (ws://localhost:2567).';
      store.setConnecting(false, msg);
    }
  }

  private buildWorld(seed: number): void {
    if (this.builder) {
      this.scene.remove(this.builder.group);
    }
    this.map = generateBackroomsMap(seed);
    this.builder = new BackroomsBuilder();
    this.builder.build(this.map);
    this.scene.add(this.builder.group);
  }

  public requestLock(): void {
    this.audio.unlock();
    this.controller.requestPointerLock();
  }

  public applyVideoSettings(scale: number, vertexSnap: boolean): void {
    this.ps1.setConfig(scale, vertexSnap);
    useGameStore.getState().setPs1Settings(scale, vertexSnap);
  }

  public optimizeKnapsackNow(): void {
    if (!this.room) return;
    const nearbyIds = useGameStore
      .getState()
      .nearbyLoot.filter((i) => i.kind === 'loot')
      .map((i) => i.id);
    this.room.send('optimize_knapsack', { nearbyItemIds: nearbyIds });
  }

  public dropBackpackItem(instanceId: string): void {
    this.room?.send('drop_item', { instanceId });
  }

  public activateSpriteById(instanceId: string): void {
    this.audio.playSpriteChirp();
    this.room?.send('activate_sprite', { instanceId });
  }

  private activateFirstSprite(): void {
    const bp = useGameStore.getState().backpack;
    const first = bp.find((i) => i.category === 'sprite');
    if (!first) {
      useGameStore.getState().pushToast('warning', 'Nenhum Sprite na mochila para ativar.');
      return;
    }
    this.activateSpriteById(first.instanceId);
  }

  private toggleScanner(): void {
    const store = useGameStore.getState();
    const next = !store.scannerOpen;
    store.setScannerOpen(next);
    if (next) {
      this.controller.exitPointerLock();
    } else {
      store.setDpInspectorOpen(false);
      this.requestLock();
    }
  }

  private interactNearest(): void {
    if (!this.room) return;
    const store = useGameStore.getState();

    if (store.nearbyExtraction && store.nearbyExtraction.status === 'idle') {
      this.room.send('start_extraction', { extractionId: store.nearbyExtraction.id });
      return;
    }

    if (store.nearbyLoot.length > 0) {
      const target = store.nearbyLoot[0];
      if (target.spriteType) this.audio.playSpriteChirp();
      this.room.send('pickup', { worldItemId: target.id });
    }
  }

  private startLoop(): void {
    const tick = (now: number) => {
      if (this.disposed) return;
      this.rafId = requestAnimationFrame(tick);

      const dtSec = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      const timeSec = now / 1000;
      this.lastFrameTime = now;

      this.fpsCounter.frames++;
      if (now - this.fpsCounter.lastReset >= 1000) {
        this.fpsCounter.value = this.fpsCounter.frames;
        this.fpsCounter.frames = 0;
        this.fpsCounter.lastReset = now;
      }

      if (this.room && this.map) {
        const state = this.room.state as any;
        const me = state?.players?.get(this.room.sessionId);

        if (me && me.alive && !me.extracted) {
          const input = this.controller.sampleInput();
          this.lastLocalMoveX = input.moveX;
          this.lastLocalMoveZ = input.moveZ;
          this.controller.predictStep(this.map, input, dtSec, me.stamina);

          const drift = Math.hypot(me.x - this.controller.x, me.z - this.controller.z);
          if (drift > 2.2) {
            this.controller.x = me.x;
            this.controller.z = me.z;
          } else if (drift > 0.12) {
            this.controller.x = THREE.MathUtils.lerp(this.controller.x, me.x, 0.14);
            this.controller.z = THREE.MathUtils.lerp(this.controller.z, me.z, 0.14);
          }

          if (now - this.lastNetworkInputAt >= 45 || input.jump || input.slide) {
            this.lastNetworkInputAt = now;
            this.room.send('input', {
              seq: ++this.inputSeq,
              moveX: input.moveX,
              moveZ: input.moveZ,
              yaw: input.yaw,
              sprint: input.sprint,
              jump: input.jump,
              slide: input.slide,
            });
          }

          if (input.firing) {
            const wDef = WEAPONS[(me.weaponId as WeaponId) || 'pistol'];
            if (now - this.lastShotAt >= wDef.fireRateMs) {
              this.lastShotAt = now;
              const camDir = new THREE.Vector3();
              this.camera.getWorldDirection(camDir);

              // Origem EXATA na ponta do cano da arma do protagonista
              const myEntry = this.playerRigs.get(this.room.sessionId);
              const muzzlePos = myEntry
                ? myEntry.rig.getMuzzleWorldPosition(new THREE.Vector3())
                : new THREE.Vector3(this.controller.x, 1.25 + this.controller.y, this.controller.z);

              // Ponto de mira da câmera com corte exato na primeira parede para a bala não atravessar paredes
              const horizLen = Math.hypot(camDir.x, camDir.z) || 1;
              const wallHit = castRayGrid(
                this.map,
                this.camera.position.x,
                this.camera.position.z,
                camDir.x / horizLen,
                camDir.z / horizLen,
                wDef.range,
                0.2,
              );
              const hitDist = Math.min(wDef.range, wallHit.distance / Math.max(0.25, horizLen));
              const aimTarget = this.camera.position.clone().addScaledVector(camDir, hitDist);
              const shootDir = aimTarget.clone().sub(muzzlePos).normalize();

              this.room.send('shoot', {
                yaw: input.yaw,
                pitch: input.pitch,
                originX: muzzlePos.x,
                originY: muzzlePos.y,
                originZ: muzzlePos.z,
                dirX: shootDir.x,
                dirY: shootDir.y,
                dirZ: shootDir.z,
              });
              this.audio.playShot(wDef.id);
              myEntry?.rig.triggerRecoil();
              this.spawnTracer(muzzlePos, aimTarget, 0xfef08a);
            }
          }

          this.controller.updateOverShoulderCamera(this.camera, this.map);
          this.updateFlashlight();

          const gPos = worldToGrid(this.controller.x, this.controller.z, this.map.cellSize);
          const zone = getZoneAtGrid(gPos.gx, gPos.gz, this.map.size);
          this.ps1.updateZoneAtmosphere(this.scene, zone, state.phase === 'blackout', timeSec);

          // Luz fluorescente piscando irregularmente acima do corredor (vibe PSX Backrooms!)
          this.flickerLight.position.set(this.controller.x, 3.2, this.controller.z);
          if (state.phase === 'blackout') {
            this.flickerLight.intensity = 0.15;
          } else if (zone === 5) {
            this.flickerLight.color.setHex(0xff2222);
            this.flickerLight.intensity = 1.6 + Math.sin(timeSec * 8) * 1.4;
          } else if (zone === 3) {
            this.flickerLight.color.setHex(0x88f0ff);
            this.flickerLight.intensity = 2.4;
          } else {
            this.flickerLight.color.setHex(zone === 4 ? 0xffd6eb : 0xfff0b8);
            const glitch = Math.sin(timeSec * 37.0) * Math.sin(timeSec * 11.3);
            this.flickerLight.intensity = glitch > 0.86 ? 0.35 : 2.1;
          }

          if (me.carriedSpriteType && now - this.lastSpriteChirpAt > 9500) {
            this.lastSpriteChirpAt = now;
            this.audio.playSpriteChirp();
          }
        }

        this.syncSceneFromState(state, now, timeSec, dtSec);
        if (now - this.lastHudSyncAt >= 90) {
          this.lastHudSyncAt = now;
          this.syncHud(state);
        }
      }

      this.updateTracers(now);
      this.ps1.renderPSX(this.scene, this.camera, timeSec);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private updateFlashlight(): void {
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);

    // Lanterna sai diretamente da ponta da arma / frente do protagonista!
    const myEntry = this.room ? this.playerRigs.get(this.room.sessionId) : undefined;
    if (myEntry) {
      myEntry.rig.getMuzzleWorldPosition(this.flashlight.position);
      this.flashlight.position.addScaledVector(camDir, 0.12);
    } else {
      const sin = Math.sin(this.controller.yaw);
      const cos = Math.cos(this.controller.yaw);
      const height = (this.controller.isSliding ? 0.85 : 1.32) + this.controller.y;
      this.flashlight.position.set(
        this.controller.x - sin * 0.55,
        height,
        this.controller.z - cos * 0.55,
      );
    }

    const aimPoint = this.camera.position.clone().addScaledVector(camDir, 22);
    this.flashlightTarget.position.copy(aimPoint);

    // Pequeno rebote de luz logo à frente da lanterna para iluminar o protagonista e o corredor próximo
    this.flashlightBounce.position
      .copy(this.flashlight.position)
      .addScaledVector(camDir, 1.4);
  }

  private spawnTracer(start: THREE.Vector3, end: THREE.Vector3, color: number): void {
    const delta = end.clone().sub(start);
    const length = Math.max(0.2, Math.min(32, delta.length()));
    const dir = delta.normalize();

    // Traçante 3D volumétrico (cilindro fino brilhante) visível mesmo em 240p PS1!
    const geo = new THREE.CylinderGeometry(0.024, 0.012, length, 5);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);

    const midpoint = start.clone().addScaledVector(dir, length * 0.5);
    mesh.position.copy(midpoint);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);

    this.scene.add(mesh);
    this.tracers.push({ mesh, expiresAt: performance.now() + 70 });
  }

  private updateTracers(now: number): void {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      if (now >= this.tracers[i].expiresAt) {
        this.scene.remove(this.tracers[i].mesh);
        this.tracers[i].mesh.geometry.dispose();
        (this.tracers[i].mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
  }

  private syncSceneFromState(state: any, now: number, timeSec: number, dtSec: number): void {
    if (!this.room || !state) return;
    const myId = this.room.sessionId;

    // 1. Jogadores (com animação articulada baseada em velocidade real)
    const activePlayers = new Set<string>();
    state.players.forEach((p: any, id: string) => {
      if (!p.alive || p.extracted) return;
      activePlayers.add(id);

      let entry = this.playerRigs.get(id);
      if (!entry) {
        const rig = createPlayerRig(id === myId, p.suitColor || '#eab308');
        rig.root.position.set(p.x, 0, p.z);
        this.scene.add(rig.root);
        entry = { rig, prevX: p.x, prevZ: p.z, smoothedSpeed: 0 };
        this.playerRigs.set(id, entry);
      }
      if (p.suitColor) {
        entry.rig.setSuitColor(p.suitColor);
      }

      if (id === myId) {
        entry.rig.root.position.set(this.controller.x, this.controller.y, this.controller.z);
        entry.rig.root.rotation.y = this.controller.yaw;
      } else {
        entry.rig.root.position.x = THREE.MathUtils.lerp(entry.rig.root.position.x, p.x, 0.25);
        entry.rig.root.position.y = THREE.MathUtils.lerp(entry.rig.root.position.y, p.y || 0, 0.28);
        entry.rig.root.position.z = THREE.MathUtils.lerp(entry.rig.root.position.z, p.z, 0.25);
        entry.rig.root.rotation.y = p.yaw;
      }

      const instSpeed =
        Math.hypot(entry.rig.root.position.x - entry.prevX, entry.rig.root.position.z - entry.prevZ) /
        dtSec;
      entry.smoothedSpeed = THREE.MathUtils.lerp(entry.smoothedSpeed, instSpeed, 0.25);
      entry.prevX = entry.rig.root.position.x;
      entry.prevZ = entry.rig.root.position.z;

      entry.rig.setWeapon((p.weaponId || 'pistol') as WeaponId, (p.weaponRarity || 'common') as Rarity);
      entry.rig.setCarriedSprite(p.carriedSpriteType || '');
      entry.rig.updateAnimation(
        dtSec,
        timeSec,
        entry.smoothedSpeed,
        (p.shield || 0) / GAME_CONSTANTS.MAX_SHIELD,
        id === myId ? this.controller.isGrounded : Boolean(p.isGrounded ?? true),
        id === myId ? this.controller.isSliding : Boolean(p.isSliding ?? false),
        id === myId ? this.lastLocalMoveX : 0,
        id === myId ? this.lastLocalMoveZ : 1,
      );
    });

    for (const [id, entry] of this.playerRigs.entries()) {
      if (!activePlayers.has(id)) {
        this.scene.remove(entry.rig.root);
        this.playerRigs.delete(id);
      }
    }

    // 2. Entidades PvE (7 entidades bizarras com animações de terror + áudio macabro!)
    const activeEntities = new Set<string>();
    let closestChaseDist = Infinity;
    state.entities.forEach((ent: any, id: string) => {
      if (ent.hp <= 0) return;
      activeEntities.add(id);
      let entry = this.entityRigs.get(id);
      if (!entry) {
        const rig = createEntityRig((ent.kind || 'bacteria') as EntityKind);
        rig.root.position.set(ent.x, 0, ent.z);
        this.scene.add(rig.root);
        entry = { rig, prevX: ent.x, prevZ: ent.z, smoothedSpeed: 0 };
        this.entityRigs.set(id, entry);
      }

      entry.rig.root.position.x = THREE.MathUtils.lerp(entry.rig.root.position.x, ent.x, 0.22);
      entry.rig.root.position.z = THREE.MathUtils.lerp(entry.rig.root.position.z, ent.z, 0.22);
      entry.rig.root.rotation.y = ent.yaw;

      const instSpeed =
        Math.hypot(entry.rig.root.position.x - entry.prevX, entry.rig.root.position.z - entry.prevZ) /
        dtSec;
      entry.smoothedSpeed = THREE.MathUtils.lerp(entry.smoothedSpeed, instSpeed, 0.2);
      entry.prevX = entry.rig.root.position.x;
      entry.prevZ = entry.rig.root.position.z;

      const distToMe = Math.hypot(ent.x - this.controller.x, ent.z - this.controller.z);
      if (ent.state === 'chase' && distToMe < closestChaseDist) {
        closestChaseDist = distToMe;
      }

      entry.rig.update(dtSec, timeSec, ent.state || 'patrol', entry.smoothedSpeed, distToMe);
    });

    if (closestChaseDist <= 14 && now - this.lastHorrorScreechAt > 4200) {
      this.lastHorrorScreechAt = now;
      this.audio.playHorrorScreech(1 - closestChaseDist / 16);
    }

    for (const [id, entry] of this.entityRigs.entries()) {
      if (!activeEntities.has(id)) {
        this.scene.remove(entry.rig.root);
        this.entityRigs.delete(id);
      }
    }

    // 3. Itens, Relíquias & Sprites vivos no mundo (com squash-and-stretch)
    const activeItems = new Set<string>();
    state.worldItems.forEach((item: any, id: string) => {
      activeItems.add(id);
      let pickup = this.worldItemRigs.get(id);
      if (!pickup) {
        const entry = LOOT_CATALOG[item.catalogId];
        const rarity: Rarity =
          item.kind === 'weapon'
            ? ((item.weaponRarity || 'common') as Rarity)
            : entry?.rarity ?? 'common';
        pickup = createWorldPickupRig(
          item.kind,
          item.catalogId,
          rarity,
          item.kind === 'weapon' ? ((item.weaponId || 'rifle') as WeaponId) : undefined,
          item.isSprite ? item.spriteType : undefined,
        );
        pickup.root.position.set(item.x, 0, item.z);
        this.scene.add(pickup.root);
        this.worldItemRigs.set(id, pickup);
      }
      pickup.update(dtSec, timeSec);
    });

    for (const [id, pickup] of this.worldItemRigs.entries()) {
      if (!activeItems.has(id)) {
        this.scene.remove(pickup.root);
        this.worldItemRigs.delete(id);
      }
    }

    // 4. Extrações piscando e girando cristal
    let anyCounting = false;
    for (const ext of state.extractions) {
      const vis = this.builder?.extractionVisuals.get(ext.id);
      if (!vis) continue;
      vis.beaconLight.rotation.y += dtSec * (ext.status === 'counting' ? 6 : 1.5);
      if (ext.status === 'counting') {
        anyCounting = true;
        const flash = Math.sin(now * 0.018) > 0;
        (vis.beaconLight.material as THREE.MeshBasicMaterial).color.setHex(
          flash ? 0xfbbf24 : 0xef4444,
        );
      } else {
        (vis.beaconLight.material as THREE.MeshBasicMaterial).color.setHex(0x34d399);
      }
    }

    if (anyCounting && now - this.lastExtBeepAt > 1000) {
      this.lastExtBeepAt = now;
      this.audio.playExtractionBeep();
    }
  }

  private syncHud(state: any): void {
    if (!this.room || !this.map || !state) return;
    const me = state.players.get(this.room.sessionId);
    if (!me) return;

    const backpack: BackpackItemDTO[] = me.backpack.map((bp: any) => ({
      instanceId: bp.instanceId,
      catalogId: bp.catalogId,
      name: bp.name,
      weight: bp.weight,
      value: bp.value,
      category: bp.category,
      rarity: bp.rarity,
      spriteType: bp.spriteType || undefined,
    }));

    const nearbyLoot: NearbyLootItem[] = [];
    state.worldItems.forEach((item: any, id: string) => {
      const dist = Math.hypot(item.x - this.controller.x, item.z - this.controller.z);
      if (dist <= 4.5) {
        if (item.kind === 'weapon') {
          const w = WEAPONS[(item.weaponId as WeaponId) || 'pistol'];
          nearbyLoot.push({
            id,
            kind: 'weapon',
            catalogId: item.weaponId,
            name: w.name,
            weight: 0,
            value: 0,
            category: 'weapon',
            rarity: (item.weaponRarity || 'common') as Rarity,
            distance: dist,
          });
        } else {
          const cat = LOOT_CATALOG[item.catalogId];
          if (cat) {
            nearbyLoot.push({
              id,
              kind: 'loot',
              catalogId: cat.catalogId,
              name: cat.name,
              weight: cat.weight,
              value: cat.value,
              category: cat.category,
              rarity: cat.rarity,
              spriteType: cat.spriteType,
              distance: dist,
            });
          }
        }
      }
    });
    nearbyLoot.sort((a, b) => a.distance - b.distance);

    let nearbyExtraction: { id: string; status: string; countdown: number } | null = null;
    let activeExtractionAlert: string | null = null;
    for (const ext of state.extractions) {
      const dist = Math.hypot(ext.x - this.controller.x, ext.z - this.controller.z);
      if (dist <= 3.6) {
        nearbyExtraction = { id: ext.id, status: ext.status, countdown: ext.countdown };
      }
      if (ext.status === 'counting') {
        activeExtractionAlert = `${ext.triggeredBy} extraindo (${Math.ceil(ext.countdown)}s)`;
      }
    }

    const gPos = worldToGrid(this.controller.x, this.controller.z, this.map.cellSize);
    const currentZone = getZoneAtGrid(gPos.gx, gPos.gz, this.map.size);

    useGameStore.getState().updateHud({
      hp: Math.round(me.hp),
      shield: Math.round(me.shield),
      stamina: Math.round(me.stamina),
      weaponId: (me.weaponId || 'pistol') as WeaponId,
      weaponRarity: (me.weaponRarity || 'common') as Rarity,
      currentZone,
      timeRemaining: Math.ceil(state.timeRemaining),
      phase: state.phase,
      backpackCapacity: me.backpackCapacity,
      backpack,
      nearbyLoot,
      nearbyExtraction,
      activeExtractionAlert,
      adsActive: this.controller.ads,
      fps: this.fpsCounter.value,
    });
  }

  disconnect(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    void this.room?.leave();
    this.controller.dispose();
    this.audio.dispose();
    this.ps1.dispose();
  }
}
