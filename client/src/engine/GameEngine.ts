import * as THREE from 'three';
import {
  castRayGrid,
  computeWallsHash,
  GAME_CONSTANTS,
  generateBackroomsMap,
  getZoneAtGrid,
  LOOT_CATALOG,
  resolveCircleGridCollision,
  WEAPONS,
  worldToGrid,
  ZONE_ARCHITECTURE,
  type BackroomsMap,
  type BackroomsZone,
  type BackpackItemDTO,
  type EntityKind,
  type Rarity,
  type WeaponId,
} from '@spritebreach/shared';
import { RaidConnection } from '../network/RaidConnection.js';
import { useGameStore, type NearbyLootItem, type SignalHudView } from '../store/gameStore.js';
import { AudioEngine, type SoundId } from './AudioEngine.js';
import { BackroomsBuilder } from './BackroomsBuilder.js';
import {
  BLACKOUT_LIGHT_PRESET,
  CombatFxPool,
  EntityDeathController,
  ZONE_LIGHT_PRESETS,
} from './CombatFx.js';
import {
  buildWeapon3D,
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
import { PsychologicalHorrorDirector } from './PsychologicalHorrorDirector.js';

interface TrackedPlayer {
  rig: PlayerRig;
  prevX: number;
  prevZ: number;
  smoothedSpeed: number;
}

interface SignalBeacon {
  group: THREE.Group;
  pillar: THREE.Mesh;
  ring: THREE.Mesh;
}

interface TrackedEntity {
  rig: EntityRig;
  kind: EntityKind;
  prevX: number;
  prevZ: number;
  smoothedSpeed: number;
  bleedTimer: number;
  bleedDropAcc: number;
  hitFlinch: number;
  farUpdateAcc: number;
}

export class GameEngine {
  private ps1: PS1Renderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(74, window.innerWidth / window.innerHeight, 0.08, 150);
  private fpWeaponPivot = new THREE.Group();
  private fpWeaponMesh: THREE.Group | null = null;
  private fpWeaponKey = '';
  private fpRecoilKick = 0;
  private closestAggressiveDist = Infinity;
  private closestAnyEntityDist = Infinity;
  // Lanterna tática forte saindo direto da arma/protagonista + luz de rebote curta (essencial no breu!)
  private flashlight = new THREE.SpotLight(0xfff6dc, 56, 54, Math.PI / 3.8, 0.44, 1.08);
  private flashlightTarget = new THREE.Object3D();
  private flashlightBounce = new THREE.PointLight(0xfff4d4, 3.6, 10, 1.35);
  private flickerLight = new THREE.PointLight(0xfff2be, 1.4, 14, 1.9);
  // Luz dinâmica reutilizável ÚNICA para entidade/rádio mais próximo (elimina recompilação de shaders!)
  private accentLight = new THREE.PointLight(0xffb454, 0, 10, 1.6);
  private hemiLight = new THREE.HemisphereLight(0xd9c88b, 0x1e1a0d, 0.52);
  private dirLight = new THREE.DirectionalLight(0xfff2d0, 0.28);
  private fillLight = new THREE.DirectionalLight(0x94a3b8, 0.12);
  private audio = new AudioEngine();
  private controller: PlayerController;
  private builder: BackroomsBuilder | null = null;
  private map: BackroomsMap | null = null;
  private psychHorror: PsychologicalHorrorDirector;

  private room: RaidConnection | null = null;

  private playerRigs = new Map<string, TrackedPlayer>();
  private entityRigs = new Map<string, TrackedEntity>();
  private worldItemRigs = new Map<string, { rig: WorldPickupRig; visualKey: string }>();
  private fx: CombatFxPool;
  private deaths: EntityDeathController;
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpVecC = new THREE.Vector3();
  private tmpVecD = new THREE.Vector3();
  private tmpVecE = new THREE.Vector3();
  private tmpSkyCol = new THREE.Color();
  private tmpGroundCol = new THREE.Color();
  private signalBeacons = new Map<string, SignalBeacon>();
  /** Reutilizado a cada frame em syncSignalBeacons (sem alocação no loop). */
  private signalSeen = new Set<string>();

  private rafId = 0;
  private lastFrameTime = performance.now();
  private inputSeq = 0;
  private predHistorySeq = new Uint32Array(64);
  private predHistoryX = new Float32Array(64);
  private predHistoryZ = new Float32Array(64);
  private predHistoryIdx = 0;
  private hasInitialSpawn = false;
  private lastNetworkInputAt = 0;
  private lastHudSyncAt = 0;
  private lastShotAt = 0;
  private muzzleLightUntil = 0;
  private trackedWeaponKey = '';
  private currentAmmo = 10;
  private reserveAmmo = 20;
  private reloadUntil = 0;
  private lastNoAmmoToastAt = 0;
  private lastHeavyBreathAt = 0;
  private lastChaseZoomAt = 0;
  private localBlackoutElapsed = -1;
  private localBlackoutDuration = 6.4;
  private localBlackoutCooldownUntil = 0;
  private localBlackoutPopped = false;
  private crosshairBloom = 0;
  private lastLocalMoveX = 0;
  private lastLocalMoveZ = 0;
  private lastSpriteChirpAt = 0;
  private lastWorldSpriteChirpAt = 0;
  private lastExtBeepAt = 0;
  private lastHurtSfxAt = 0;
  private lastStaminaGaspAt = 0;
  private stepDistAccum = 0;
  private prevFootX = 0;
  private prevFootZ = 0;
  private hasFootOrigin = false;
  private wasGrounded = true;
  private wasSliding = false;
  private prevHp: number | null = null;
  private prevShield: number | null = null;
  private entityVocalCooldowns = new Map<string, number>();
  private entityPrevStates = new Map<string, string>();
  private entityStepAccum = new Map<string, number>();
  private bloodFxLevel = 0;
  private clawSlashLevel = 0;
  private terrorFxPulse = 0;
  private flashbangLevel = 0;
  private weaponJammedUntil = 0;
  private lastStaticSfxAt = 0;
  private lastWhisperSfxAt = 0;
  private lastMaloBreathSfxAt = 0;
  private lastTerrorStingAt = 0;
  private lastTinnitusSfxAt = 0;
  private lastGlitchSfxAt = 0;
  private lastDryFireSfxAt = 0;
  private lastEncounterUiPushAt = 0;
  private fpsCounter = { frames: 0, lastReset: performance.now(), value: 60 };
  private disposed = false;

  constructor(private container: HTMLElement) {
    this.ps1 = new PS1Renderer(container);
    const { ps1Scale, ps1VertexSnap, masterVolume, audioMuted } = useGameStore.getState();
    this.ps1.setConfig(ps1Scale, ps1VertexSnap);
    this.audio.setMasterVolume(masterVolume);
    this.audio.setMuted(audioMuted);

    this.scene.fog = new THREE.FogExp2(0x2e2814, 0.048);
    this.scene.background = new THREE.Color(0x2e2814);
    this.fx = new CombatFxPool(this.scene);
    this.deaths = new EntityDeathController(this.scene, this.fx);
    this.psychHorror = new PsychologicalHorrorDirector();

    // Iluminação natural liminal equilibrada (adaptada dinamicamente por zona!)
    this.dirLight.position.set(18, 34, 14);
    this.fillLight.position.set(-16, 20, -18);
    this.scene.add(this.hemiLight, this.dirLight, this.fillLight);

    this.scene.add(this.camera);
    this.camera.add(this.fpWeaponPivot);
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlightTarget);
    this.scene.add(this.flashlightBounce);
    this.scene.add(this.flickerLight);
    this.scene.add(this.accentLight);
    this.flashlight.target = this.flashlightTarget;

    this.controller = new PlayerController(this.ps1.renderer.domElement, {
      onInteract: () => this.interactNearest(),
      onToggleScanner: () => this.toggleScanner(),
      onToggleRadar: () => this.toggleRadar(),
      onActivateSprite: () => this.activateFirstSprite(),
      onReload: () => this.startManualReload(),
      onToggleFlashlight: (on) => {
        this.flashlight.visible = on;
        this.flashlightBounce.visible = on;
        this.audio.playFlashlightToggle(on);
        useGameStore.getState().updateHud({ flashlightOn: on });
      },
      onToggleCameraMode: (mode) => {
        useGameStore
          .getState()
          .pushToast('info', mode === 'first' ? 'Câmera: 1ª Pessoa [V]' : 'Câmera: 3ª Pessoa [V]');
      },
      onPointerLockChange: (locked) => {
        useGameStore.getState().updateHud({ pointerLocked: locked });
      },
    });

    window.addEventListener('resize', this.handleResize);
  }

  private getZoneAtWorld(x: number, z: number): BackroomsZone {
    if (!this.map) return 0;
    const gPos = worldToGrid(x, z, this.map.cellSize);
    const gx = Math.max(0, Math.min(this.map.size - 1, gPos.gx));
    const gz = Math.max(0, Math.min(this.map.size - 1, gPos.gz));
    return this.map.zones[gz * this.map.size + gx] as BackroomsZone;
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.ps1.resize();
  };

  async connect(
    nickname: string,
    suitColor: string,
    soloMode: boolean,
    starterSpriteId?: string,
  ): Promise<void> {
    const store = useGameStore.getState();
    store.setConnecting(true, null);
    this.audio.unlock();

    try {
      // Pré-carrega todos os modelos 3D reais (.glb) antes de spawnar jogadores e monstros
      await preloadAllModels();
      const room = await RaidConnection.join({
        nickname,
        suitColor,
        soloMode,
        starterSpriteId,
      });
      this.room = room;
      store.updateHud({ playerId: room.sessionId });

      room.onConnectionLost(() => this.handleConnectionLost());

      room.onMessage('toast', (payload) => {
        useGameStore.getState().pushToast(payload.type, payload.message);
      });

      room.onMessage('hit_feedback', (payload) => {
        this.audio.playHitmarker(payload.targetType);
        useGameStore.getState().updateHud({ hitmarker: payload.targetType });
        setTimeout(() => {
          useGameStore.getState().updateHud({ hitmarker: 'none' });
        }, 140);
      });

      room.onMessage('knapsack_result', (result) => {
        this.audio.playKnapsackOptimize();
        useGameStore.getState().setKnapsackResult(result);
        useGameStore.getState().pushToast(
          'info',
          `Mochila otimizada! Valor máximo: ${result.maxValue} (${result.totalWeight}/${result.capacity}kg)`,
        );
      });

      room.onMessage('raid_report', (report) => {
        this.controller.exitPointerLock();
        this.audio.playRaidEnd(report.extracted);
        this.audio.setAtmosphere('lobby', 0, false);
        useGameStore.getState().setRaidReport(report);
        useGameStore.getState().recordRaidToStash(report);
        useGameStore.getState().setScreen('report');
      });

      room.onMessage('shot_fx', (fx) => {
        const shooterEntry = this.playerRigs.get(fx.shooterId);
        const origin = shooterEntry
          ? shooterEntry.rig.getMuzzleWorldPosition(new THREE.Vector3())
          : new THREE.Vector3(fx.x, 1.25, fx.z);
        const target = origin.clone().add(new THREE.Vector3(fx.dx * 24, 0, fx.dz * 24));
        this.fx.spawnTracer(origin, target, 0xfbbf24);
        shooterEntry?.rig.triggerRecoil();
        this.audio.playSpatialShot(fx.weaponId || 'pistol', fx.x, fx.z);
      });

      room.onMessage('sprite_flash', (fx) => {
        this.audio.playSpatialSpriteFlash(fx.x, fx.z);
        this.tmpVecA.set(fx.x, 1.2, fx.z);
        this.tmpVecB.set(fx.x + 4, 1.5, fx.z);
        this.fx.spawnTracer(this.tmpVecA, this.tmpVecB, 0xfde047);
      });

      room.onMessage('pvp_effect', (fx) => {
        if (fx.kind === 'flashbang') {
          this.flashbangLevel = 1.0;
          this.audio.playEncounterFx('fx_tinnitus', 0.65);
        } else if (fx.kind === 'jammed') {
          this.weaponJammedUntil = performance.now() + (fx.durationMs ?? 3000);
          this.controller.flashlightOn = false;
          this.flashlight.visible = false;
          this.flashlightBounce.visible = false;
          useGameStore.getState().updateHud({ flashlightOn: false });
          this.terrorFxPulse = Math.max(this.terrorFxPulse, 0.8);
          this.audio.playEncounterFx('fx_camera_glitch', 0.65);
          this.audio.playDryFire();
        } else if (fx.kind === 'baited') {
          this.terrorFxPulse = 1.0;
          this.controller.triggerChaseZoom();
          this.audio.playEncounterFx('fx_chase_sting', 0.68);
        } else if (fx.kind === 'siphoned') {
          this.bloodFxLevel = Math.min(1, this.bloodFxLevel + 0.9);
          this.audio.playEncounterFx('fx_claw_screen', 0.54);
        }
      });

      room.onMessage('entity_hit', (hit) => {
        this.fx.spawnBloodBurst(hit.x, 1.38, hit.z, hit.dirX, hit.dirZ, hit.fatal ? 18 : 11, hit.fatal);
        this.fx.spawnBloodPool(hit.x, hit.z, hit.fatal ? 1.45 : 0.78);
        const entry = this.entityRigs.get(hit.entityId);
        if (entry) {
          entry.hitFlinch = 1.0;
          entry.bleedTimer = 5.5;
        }
      });

      room.onFirstState((state) => {
        this.buildWorld(state.seed);
        if (this.map && typeof state.mapHash === 'number' && state.mapHash !== 0) {
          const localHash = computeWallsHash(this.map.walls);
          if (localHash !== state.mapHash) {
            store.pushToast(
              'alert',
              'Versão de mapa diferente entre servidor e cliente — atualize a página ou o deploy.',
            );
          }
        }
        this.predHistorySeq.fill(0);
        this.predHistoryIdx = 0;
        this.hasInitialSpawn = false;
        const me = state.players.get(room.sessionId);
        if (me) {
          this.controller.x = me.x;
          this.controller.z = me.z;
          this.prevFootX = me.x;
          this.prevFootZ = me.z;
          this.hasFootOrigin = true;
          this.hasInitialSpawn = true;
          this.prevHp = me.hp;
          this.prevShield = me.shield;
        }
        store.setConnecting(false, null);
        store.setScreen('playing');
      });

      this.startLoop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Não foi possível conectar ao servidor do jogo.';
      store.setConnecting(false, msg);
    }
  }

  /** Servidor caiu ou reiniciou no meio da raid: volta ao lobby com aviso, em vez de congelar a tela. */
  private handleConnectionLost(): void {
    const store = useGameStore.getState();
    // Depois do relatório da raid o servidor encerra a sala: isso não é queda.
    if (this.disposed || store.screen !== 'playing') return;
    this.controller.exitPointerLock();
    this.audio.setAtmosphere('lobby', 0, false);
    store.setScannerOpen(false);
    store.setDpInspectorOpen(false);
    store.setRadarOpen(false);
    store.setConnecting(false, 'A conexão com o servidor caiu no meio da raid. Tente entrar de novo.');
    store.setScreen('lobby');
  }

  private buildWorld(seed: number): void {
    if (this.builder) {
      this.scene.remove(this.builder.group);
      this.builder.dispose();
    }
    this.map = generateBackroomsMap(seed);
    this.builder = new BackroomsBuilder();
    this.builder.build(this.map);
    this.scene.add(this.builder.group);
    // Pré-compila os shaders da cena 1 vez ao carregar para evitar travamentos em combate
    this.ps1.renderer.compile(this.scene, this.camera);
  }

  public requestLock(): void {
    this.audio.unlock();
    this.controller.requestPointerLock();
  }

  public applyVideoSettings(scale: number, vertexSnap: boolean): void {
    this.ps1.setConfig(scale, vertexSnap);
    useGameStore.getState().setPs1Settings(scale, vertexSnap);
  }

  public applyAudioSettings(volume: number, muted: boolean): void {
    this.audio.unlock();
    this.audio.setMasterVolume(volume);
    this.audio.setMuted(muted);
  }

  public unlockAudio(): void {
    this.audio.unlock();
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
    this.audio.playPickup();
    this.room?.send('drop_item', { instanceId });
  }

  public activateSpriteById(instanceId: string): void {
    const bp = useGameStore.getState().backpack;
    const item = bp.find((i) => i.instanceId === instanceId);
    if (item && (item.cooldownRemaining ?? 0) > 0) {
      useGameStore
        .getState()
        .pushToast(
          'warning',
          `${item.name} está dormindo (${Math.ceil(item.cooldownRemaining!)}s para acordar).`,
        );
      return;
    }
    this.audio.playSpriteActivate(item?.spriteType);
    this.room?.send('activate_sprite', { instanceId });
  }

  private activateFirstSprite(): void {
    const bp = useGameStore.getState().backpack;
    const awake = bp.find((i) => i.category === 'sprite' && (i.cooldownRemaining ?? 0) <= 0);
    if (!awake) {
      const sleeping = bp.find((i) => i.category === 'sprite');
      if (sleeping) {
        useGameStore
          .getState()
          .pushToast(
            'warning',
            `${sleeping.name} está dormindo (${Math.ceil(sleeping.cooldownRemaining ?? 0)}s).`,
          );
      } else {
        useGameStore.getState().pushToast('warning', 'Nenhum Sprite na mochila para ativar.');
      }
      return;
    }
    this.activateSpriteById(awake.instanceId);
  }

  private toggleScanner(): void {
    const store = useGameStore.getState();
    const next = !store.scannerOpen;
    this.audio.playScannerToggle(next);
    store.setScannerOpen(next);
    if (next) {
      this.controller.exitPointerLock();
    } else {
      store.setDpInspectorOpen(false);
      this.requestLock();
    }
  }

  private toggleRadar(): void {
    const store = useGameStore.getState();
    if (store.screen !== 'playing') return;
    const next = !store.radarOpen;
    store.setRadarOpen(next);
    if (next) {
      this.controller.exitPointerLock();
    } else {
      this.requestLock();
    }
  }

  private interactNearest(): void {
    if (!this.room) return;
    const store = useGameStore.getState();

    if (store.nearbyExtraction && store.nearbyExtraction.status === 'idle') {
      this.audio.playPickup();
      this.room.send('start_extraction', { extractionId: store.nearbyExtraction.id });
      return;
    }

    if (store.nearbyLoot.length > 0) {
      const target = store.nearbyLoot[0];
      if (target.kind === 'ammo') {
        this.audio.playAmmoPickup();
      } else if (target.spriteType) {
        this.audio.playSpriteChirp();
      } else if (LOOT_CATALOG[target.catalogId]?.isRadio) {
        this.audio.playRadioPickup();
      } else {
        this.audio.playPickup();
      }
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
          if (!this.hasInitialSpawn) {
            this.controller.x = me.x;
            this.controller.z = me.z;
            this.prevFootX = me.x;
            this.prevFootZ = me.z;
            this.hasFootOrigin = true;
            this.hasInitialSpawn = true;
            this.predHistorySeq.fill(0);
          }
          const input = this.controller.sampleInput();
          this.lastLocalMoveX = input.moveX;
          this.lastLocalMoveZ = input.moveZ;

          let bpWeight = 0;
          if (me.backpack) {
            for (const bp of me.backpack) bpWeight += bp.weight || 0;
          }
          const overWeight = Math.max(0, bpWeight - (me.backpackCapacity || GAME_CONSTANTS.BACKPACK_CAPACITY));
          const overloadRatio =
            overWeight > 0 ? Math.min(1, overWeight / GAME_CONSTANTS.BACKPACK_MAX_OVERLOAD_EXTRA) : 0;
          const isReloadingNow = this.reloadUntil > 0;

          const hasSpeedBoost = Date.now() < (me.speedBoostUntil || 0);
          this.controller.predictStep(
            this.map,
            input,
            dtSec,
            me.stamina,
            overloadRatio,
            isReloadingNow,
            hasSpeedBoost,
          );

          const isMovingInput = input.moveX !== 0 || input.moveZ !== 0 || this.controller.isSliding;
          const ackSeq = typeof me.lastInputSeq === 'number' ? me.lastInputSeq : 0;
          let matchedIdx = -1;
          if (ackSeq > 0) {
            for (let i = 0; i < 64; i++) {
              if (this.predHistorySeq[i] === ackSeq) {
                matchedIdx = i;
                break;
              }
            }
          }

          if (matchedIdx >= 0) {
            const errX = me.x - this.predHistoryX[matchedIdx];
            const errZ = me.z - this.predHistoryZ[matchedIdx];
            const errDist = Math.hypot(errX, errZ);
            if (errDist > 4.5) {
              this.controller.x = me.x;
              this.controller.z = me.z;
              this.predHistorySeq.fill(0);
            } else if (errDist > (isMovingInput ? 0.55 : 0.16)) {
              const alpha = 1 - Math.exp(-dtSec * (isMovingInput ? 5.0 : 9.0));
              const prevX = this.controller.x;
              const prevZ = this.controller.z;
              const safe = resolveCircleGridCollision(
                this.map,
                prevX + errX * alpha,
                prevZ + errZ * alpha,
                GAME_CONSTANTS.PLAYER_RADIUS,
              );
              const appliedDx = safe.x - prevX;
              const appliedDz = safe.z - prevZ;
              this.controller.x = safe.x;
              this.controller.z = safe.z;
              for (let i = 0; i < 64; i++) {
                if (this.predHistorySeq[i] >= ackSeq) {
                  this.predHistoryX[i] += appliedDx;
                  this.predHistoryZ[i] += appliedDz;
                }
              }
            }
          } else {
            const drift = Math.hypot(me.x - this.controller.x, me.z - this.controller.z);
            if (drift > 5.0) {
              this.controller.x = me.x;
              this.controller.z = me.z;
              this.predHistorySeq.fill(0);
            } else if (!isMovingInput && drift > 0.24) {
              const alpha = 1 - Math.exp(-dtSec * 8.0);
              const safe = resolveCircleGridCollision(
                this.map,
                THREE.MathUtils.lerp(this.controller.x, me.x, alpha),
                THREE.MathUtils.lerp(this.controller.z, me.z, alpha),
                GAME_CONSTANTS.PLAYER_RADIUS,
              );
              this.controller.x = safe.x;
              this.controller.z = safe.z;
            }
          }

          if (now - this.lastNetworkInputAt >= 50 || input.jump || input.slide) {
            this.lastNetworkInputAt = now;
            const seq = ++this.inputSeq;
            const slot = this.predHistoryIdx & 63;
            this.predHistorySeq[slot] = seq;
            this.predHistoryX[slot] = this.controller.x;
            this.predHistoryZ[slot] = this.controller.z;
            this.predHistoryIdx++;
            this.room.send('input', {
              seq,
              moveX: input.moveX,
              moveZ: input.moveZ,
              yaw: input.yaw,
              sprint: input.sprint && !input.ads && !isReloadingNow,
              jump: input.jump,
              slide: input.slide,
              flashlightOn: this.controller.flashlightOn,
              reloading: isReloadingNow,
            });
          }

          // Sincroniza carregador e munição reserva autoritativa do servidor + recarga sob pressão
          const equippedId = (me.weaponId as WeaponId) || 'pistol';
          const wDef = WEAPONS[equippedId];
          const wKey = `${equippedId}:${me.weaponRarity || 'common'}`;
          if (typeof me.reserveAmmo === 'number') {
            this.reserveAmmo = me.reserveAmmo;
          }
          if (wKey !== this.trackedWeaponKey) {
            this.trackedWeaponKey = wKey;
            this.currentAmmo = typeof me.ammo === 'number' ? me.ammo : wDef.magSize;
            this.reloadUntil = 0;
          } else if (this.reloadUntil === 0 && typeof me.ammo === 'number' && now - this.lastShotAt > 260) {
            this.currentAmmo = me.ammo;
          }
          if (this.reloadUntil > 0 && now >= this.reloadUntil) {
            this.reloadUntil = 0;
            const load = Math.min(wDef.magSize - this.currentAmmo, this.reserveAmmo);
            if (load > 0) {
              this.currentAmmo += load;
              this.reserveAmmo = Math.max(0, this.reserveAmmo - load);
              this.room.send('reload_complete', {});
              this.audio.playAmmoPickup();
            }
          }
          this.crosshairBloom = Math.max(0, this.crosshairBloom - dtSec * 3.8);

          // Atualiza câmera e zona ANTES do disparo para que mira e ponta do cano estejam 100% sincronizados!
          const zone = this.getZoneAtWorld(this.controller.x, this.controller.z);
          const zoneArch = ZONE_ARCHITECTURE[zone];
          const maxCamY = zoneArch.openSky ? 7.5 : zoneArch.wallHeight - 0.36;
          this.controller.updateOverShoulderCamera(this.camera, this.map, maxCamY, timeSec, dtSec);
          this.ps1.setChasePulse(this.controller.getChasePulse());
          this.updateFirstPersonWeapon(equippedId, (me.weaponRarity || 'common') as Rarity, dtSec, timeSec);

          if (input.firing && this.reloadUntil === 0) {
            if (now < this.weaponJammedUntil) {
              if (now - this.lastDryFireSfxAt > 280) {
                this.lastDryFireSfxAt = now;
                this.audio.playDryFire();
              }
            } else if (this.currentAmmo <= 0) {
              if (now - this.lastDryFireSfxAt > 300) {
                this.lastDryFireSfxAt = now;
                this.audio.playDryFire();
              }
              if (this.reserveAmmo > 0) {
                this.triggerWeaponReload(wDef.reloadMs, now);
              } else if (now - this.lastNoAmmoToastAt > 2600) {
                this.lastNoAmmoToastAt = now;
                useGameStore
                  .getState()
                  .pushToast('warning', 'Sem munição! Procure caixas de munição ou fuja!');
              }
            } else if (now - this.lastShotAt >= wDef.fireRateMs) {
              this.lastShotAt = now;
              this.currentAmmo = Math.max(0, this.currentAmmo - 1);
              this.muzzleLightUntil = now + (wDef.id === 'shotgun' ? 85 : 55);
              this.crosshairBloom = Math.min(1, this.crosshairBloom + (wDef.id === 'shotgun' ? 0.9 : 0.42));
              this.camera.getWorldDirection(this.tmpVecA);

              // Sincroniza posição/rotação/mira do protagonista ANTES de ler a ponta exata do cano
              this.fpRecoilKick = Math.min(1, this.fpRecoilKick + (wDef.id === 'shotgun' ? 0.95 : 0.45));
              const myEntry = this.playerRigs.get(this.room.sessionId);
              if (this.controller.cameraMode === 'first') {
                this.camera.updateMatrixWorld(true);
                this.tmpVecD.set(this.controller.ads ? 0.0 : 0.16, -0.14, -0.58).applyMatrix4(this.camera.matrixWorld);
                this.tmpVecE.set(0.22, -0.16, -0.34).applyMatrix4(this.camera.matrixWorld);
                const rX = Math.cos(this.controller.yaw);
                const rZ = -Math.sin(this.controller.yaw);
                this.fx.spawnShellCasing(this.tmpVecE, rX, rZ, wDef.id === 'shotgun');
              } else if (myEntry) {
                myEntry.rig.root.position.set(this.controller.x, this.controller.y, this.controller.z);
                myEntry.rig.root.rotation.y = this.controller.yaw;
                myEntry.rig.triggerRecoil(wDef.id);
                myEntry.rig.syncAimForShot(this.controller.pitch);
                myEntry.rig.getMuzzleWorldPosition(this.tmpVecD);
                myEntry.rig.getEjectionWorldPosition(this.tmpVecE);
                // Ejeta estojo de latão ou cartucho vermelho 12G girando para a direita!
                const rX = Math.cos(this.controller.yaw);
                const rZ = -Math.sin(this.controller.yaw);
                this.fx.spawnShellCasing(this.tmpVecE, rX, rZ, wDef.id === 'shotgun');
              } else {
                this.tmpVecD.set(this.controller.x, 1.25 + this.controller.y, this.controller.z);
              }

              // Ponto de mira da câmera com corte exato na primeira parede (sempre à frente do cano!)
              const horizLen = Math.hypot(this.tmpVecA.x, this.tmpVecA.z) || 1;
              const wallHit = castRayGrid(
                this.map,
                this.camera.position.x,
                this.camera.position.z,
                this.tmpVecA.x / horizLen,
                this.tmpVecA.z / horizLen,
                wDef.range,
                0.2,
              );
              const hitDist = Math.max(
                3.2,
                Math.min(wDef.range, wallHit.distance / Math.max(0.25, horizLen)),
              );
              this.tmpVecB.copy(this.camera.position).addScaledVector(this.tmpVecA, hitDist);
              this.tmpVecC.copy(this.tmpVecB).sub(this.tmpVecD).normalize();

              this.room.send('shoot', {
                yaw: input.yaw,
                pitch: input.pitch,
                originX: this.tmpVecD.x,
                originY: this.tmpVecD.y,
                originZ: this.tmpVecD.z,
                dirX: this.tmpVecC.x,
                dirY: this.tmpVecC.y,
                dirZ: this.tmpVecC.z,
                ads: input.ads,
              });
              this.audio.playShot(wDef.id);

              // Impulso tátil de recuo na câmera (reduzido levemente em ADS)
              const kickMul = input.ads ? 0.68 : 1.0;
              this.controller.addRecoilKick(
                wDef.recoilKick * kickMul,
                (Math.random() - 0.5) * wDef.recoilKick * 0.55 * kickMul,
              );

              // Traçantes visíveis reais (1 feixe preciso ou cone de 7 projéteis 12G na Shotgun!)
              if (wDef.pellets > 1) {
                const effSpread = wDef.spread * (input.ads ? wDef.adsSpreadMul : 1.0);
                for (let p = 0; p < wDef.pellets; p++) {
                  const angY = (Math.random() - 0.5) * effSpread * 2.1;
                  const angP = (Math.random() - 0.5) * effSpread * 1.4;
                  const cY = Math.cos(angY);
                  const sY = Math.sin(angY);
                  const pdx = this.tmpVecC.x * cY - this.tmpVecC.z * sY;
                  const pdz = this.tmpVecC.x * sY + this.tmpVecC.z * cY;
                  const pdy = this.tmpVecC.y + angP;
                  const pLen = Math.hypot(pdx, pdy, pdz) || 1;
                  const pHoriz = Math.hypot(pdx, pdz) || 1;
                  const pWall = castRayGrid(
                    this.map,
                    this.tmpVecD.x,
                    this.tmpVecD.z,
                    pdx / pHoriz,
                    pdz / pHoriz,
                    wDef.range,
                    0.2,
                  );
                  const pDist = Math.max(1.2, Math.min(wDef.range, pWall.distance / Math.max(0.25, pHoriz / pLen)));
                  this.tmpVecE.set(
                    this.tmpVecD.x + (pdx / pLen) * pDist,
                    this.tmpVecD.y + (pdy / pLen) * pDist,
                    this.tmpVecD.z + (pdz / pLen) * pDist,
                  );
                  this.fx.spawnTracer(this.tmpVecD, this.tmpVecE, wDef.tracerColor, 0.85, 76);
                  if (pWall.hit && p % 2 === 0) {
                    this.fx.spawnImpact(this.tmpVecE, false);
                  }
                }
              } else {
                const thick = wDef.id === 'rifle' ? 1.15 : wDef.id === 'smg' ? 0.78 : 0.95;
                this.fx.spawnTracer(this.tmpVecD, this.tmpVecB, wDef.tracerColor, thick, 68);
                if (wallHit.hit) {
                  this.fx.spawnImpact(this.tmpVecB, false);
                }
              }

              // Recarga automática ao esvaziar o pente (se houver munição reserva!)
              if (this.currentAmmo <= 0 && this.reserveAmmo > 0) {
                this.triggerWeaponReload(wDef.reloadMs, now);
              }
            }
          }

          // Sincroniza ouvinte 3D da Web Audio com a posição e direção da câmera (zero alocação!)
          this.camera.getWorldDirection(this.tmpVecA);
          this.audio.updateListener(
            this.camera.position.x,
            this.camera.position.y,
            this.camera.position.z,
            this.tmpVecA.x,
            this.tmpVecA.y,
            this.tmpVecA.z,
            0,
            1,
            0,
          );

          // Apagão localizado de sala + estouro de fluorescentes quando uma entidade entra por perto!
          let localBlackoutFactor = 0;
          let localLightMul = 1;
          if (
            !zoneArch.openSky &&
            state.phase !== 'blackout' &&
            this.localBlackoutElapsed < 0 &&
            now >= this.localBlackoutCooldownUntil &&
            this.closestAnyEntityDist < 16.5
          ) {
            this.localBlackoutElapsed = 0;
            this.localBlackoutDuration = 5.4 + Math.random() * 2.6;
            this.localBlackoutPopped = false;
          }
          if (this.localBlackoutElapsed >= 0) {
            if (zoneArch.openSky || state.phase === 'blackout') {
              this.localBlackoutElapsed = -1;
            } else {
              this.localBlackoutElapsed += dtSec;
              const t = this.localBlackoutElapsed;
              const dur = this.localBlackoutDuration;
              if (t < 0.75) {
                const strobe = Math.sin(t * 72) * Math.cos(t * 31) > 0.05 ? 1.05 : 0.14;
                localLightMul = strobe;
                localBlackoutFactor = strobe < 0.5 ? 0.55 : 0.08;
              } else if (t < dur - 0.75) {
                if (!this.localBlackoutPopped) {
                  this.localBlackoutPopped = true;
                  const ceilY = Math.min(4.6, zoneArch.wallHeight - 0.12);
                  this.audio.playLocalBulbBlackout(this.controller.x, ceilY, this.controller.z);
                  this.tmpVecE.set(
                    this.controller.x + this.tmpVecA.x * 2.2,
                    ceilY,
                    this.controller.z + this.tmpVecA.z * 2.2,
                  );
                  this.fx.spawnImpact(this.tmpVecE, false);
                }
                localLightMul = 0.06;
                localBlackoutFactor = 1.0;
              } else if (t < dur) {
                const rec = (t - (dur - 0.75)) / 0.75;
                const stutter = Math.sin(t * 58) > -0.15 ? 0.35 + rec * 0.65 : 0.12;
                localLightMul = stutter;
                localBlackoutFactor = 1 - stutter;
              } else {
                this.localBlackoutElapsed = -1;
                this.localBlackoutCooldownUntil = now + 22000 + Math.random() * 14000;
              }
            }
          }

          this.ps1.updateZoneAtmosphere(
            this.scene,
            zone,
            state.phase === 'blackout',
            timeSec,
            localBlackoutFactor,
          );
          this.builder?.setCeilingLightFactor(
            zone,
            state.phase === 'blackout' ? 0.05 : localLightMul,
          );

          // Passos distantes ultra-sutis ao fundo (sem alucinações visuais ou batidas falsas!)
          this.psychHorror.update(
            now,
            dtSec,
            timeSec,
            this.map,
            this.audio,
            this.controller.x,
            this.controller.z,
            this.closestAggressiveDist,
          );

          // Foley de movimento: passos por tipo de piso, slide e aterrissagem (mais pesados em sobrepeso!)
          if (!this.hasFootOrigin) {
            this.prevFootX = this.controller.x;
            this.prevFootZ = this.controller.z;
            this.hasFootOrigin = true;
          }
          const movedDist = Math.hypot(
            this.controller.x - this.prevFootX,
            this.controller.z - this.prevFootZ,
          );
          this.prevFootX = this.controller.x;
          this.prevFootZ = this.controller.z;

          if (!this.wasGrounded && this.controller.isGrounded) {
            this.audio.playLand();
          }
          if (!this.wasSliding && this.controller.isSliding) {
            this.audio.playSlide();
          }
          this.wasGrounded = this.controller.isGrounded;
          this.wasSliding = this.controller.isSliding;

          if (this.controller.isGrounded && !this.controller.isSliding && movedDist > 0.002) {
            this.stepDistAccum += movedDist;
            const stride = overWeight > 0 ? 1.85 : this.controller.isSprinting ? 2.45 : 2.05;
            if (this.stepDistAccum >= stride) {
              this.stepDistAccum = 0;
              this.audio.playFootstep(zone, this.controller.isSprinting, overWeight > 0);
            }
          }

          // Respiração pesada ofegante quando carregando mais peso do que a mochila aguenta!
          if (overWeight > 0 && movedDist > 0.01 && now - this.lastHeavyBreathAt > 6800) {
            this.lastHeavyBreathAt = now;
            this.audio.playEncounterFx('fx_heavy_breath', 0.36 + overloadRatio * 0.22);
          }

          // Feedback visceral de dano recebido (distingue escudo absorvendo, escudo quebrando e dano na vida!)
          if (this.prevHp !== null && this.prevShield !== null) {
            const hitHp = me.hp < this.prevHp - 0.5;
            const hitShield = me.shield < this.prevShield - 0.5;
            if ((hitHp || hitShield) && now - this.lastHurtSfxAt > 180) {
              this.lastHurtSfxAt = now;
              const shieldBroke = this.prevShield > 0.5 && me.shield <= 0.5;
              this.audio.playPlayerHurt(shieldBroke, hitHp);
              if (hitHp) {
                const hpLoss = this.prevHp - me.hp;
                this.bloodFxLevel = Math.min(1, this.bloodFxLevel + 0.85);
                this.clawSlashLevel = 1.0;
                this.audio.playEncounterFx('fx_claw_screen', 0.56);
                if ((hpLoss >= 22 || me.hp <= 28) && now - this.lastTinnitusSfxAt > 9000) {
                  this.lastTinnitusSfxAt = now;
                  this.audio.playEncounterFx('fx_tinnitus', 0.42);
                }
              }
            }
          }
          this.prevHp = me.hp;
          this.prevShield = me.shield;

          // Respiração sutil de exaustão quando o fôlego chega perto de zero correndo
          if (me.stamina <= 10 && input.sprint && now - this.lastStaminaGaspAt > 11000) {
            this.lastStaminaGaspAt = now;
            this.audio.playStaminaGasp();
          }

          // Iluminação sombria por zona + corte dinâmico em apagões localizados de sala!
          const lp =
            state.phase === 'blackout'
              ? BLACKOUT_LIGHT_PRESET
              : ZONE_LIGHT_PRESETS[zone] ?? ZONE_LIGHT_PRESETS[0];
          this.tmpSkyCol.setHex(lp.sky);
          this.tmpGroundCol.setHex(lp.ground);
          const targetHemi =
            state.phase === 'blackout'
              ? lp.hemi
              : THREE.MathUtils.lerp(BLACKOUT_LIGHT_PRESET.hemi, lp.hemi, localLightMul);
          const targetDir =
            state.phase === 'blackout'
              ? lp.dir
              : THREE.MathUtils.lerp(BLACKOUT_LIGHT_PRESET.dir, lp.dir, localLightMul);
          const lightRate = localBlackoutFactor > 0.05 ? 0.24 : 0.06;
          this.hemiLight.color.lerp(this.tmpSkyCol, 0.06);
          this.hemiLight.groundColor.lerp(this.tmpGroundCol, 0.06);
          this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, targetHemi, lightRate);
          this.dirLight.intensity = THREE.MathUtils.lerp(this.dirLight.intensity, targetDir, lightRate);

          // Luz ambiente superior reduzida por zona (apaga quase totalmente em apagões localizados!)
          this.flickerLight.position.set(
            this.controller.x,
            zoneArch.openSky ? 5.2 : Math.min(5.2, zoneArch.wallHeight - 0.35),
            this.controller.z,
          );
          if (state.phase === 'blackout') {
            this.flickerLight.intensity = 0.08;
          } else if (zone === 1) {
            this.flickerLight.color.setHex(0xdbe2ea);
            this.flickerLight.intensity = 1.45 * localLightMul;
          } else if (zone === 2) {
            this.flickerLight.color.setHex(0xfbcfe8);
            this.flickerLight.intensity = 2.05 * localLightMul;
          } else if (zone === 3) {
            this.flickerLight.color.setHex(0xa5f3fc);
            this.flickerLight.intensity = 2.45 * localLightMul;
          } else if (zone === 5) {
            this.flickerLight.color.setHex(0xff1e1e);
            this.flickerLight.intensity = (1.15 + Math.sin(timeSec * 8.5) * 0.95) * localLightMul;
          } else if (zone === 6) {
            this.flickerLight.color.setHex(0xf0fdf4);
            this.flickerLight.intensity = 2.2;
          } else if (zone === 7) {
            this.flickerLight.color.setHex(Math.sin(timeSec * 3) > 0 ? 0x38bdf8 : 0xf472b6);
            this.flickerLight.intensity = 1.2 * localLightMul;
          } else if (zone === 8 || zone === 11) {
            this.flickerLight.color.setHex(zone === 11 ? 0xdbe2ea : 0xe8e8df);
            this.flickerLight.intensity = 2.1;
          } else if (zone === 9) {
            this.flickerLight.color.setHex(0xdbeafe);
            this.flickerLight.intensity = 1.95 * localLightMul;
          } else if (zone === 10) {
            this.flickerLight.color.setHex(0xfde68a);
            this.flickerLight.intensity = 0.85 * localLightMul;
          } else if (zone === 12) {
            this.flickerLight.color.setHex(0x38bdf8);
            this.flickerLight.intensity = 0.48;
          } else if (zone === 13) {
            this.flickerLight.color.setHex(0xfef9c3);
            this.flickerLight.intensity = 2.15 * localLightMul;
          } else if (zone === 14) {
            this.flickerLight.color.setHex(0xf59e0b);
            this.flickerLight.intensity = 0.65;
          } else if (zone === 15) {
            this.flickerLight.color.setHex(0xfde68a);
            this.flickerLight.intensity = 2.0 * localLightMul;
          } else if (zone === 16) {
            this.flickerLight.color.setHex(0xfff5a8);
            this.flickerLight.intensity = 2.55;
          } else {
            // Level 0 (Lobby): luz fluorescente média amena — exposição liminal!
            this.flickerLight.color.setHex(zone === 4 ? 0xffd6eb : 0xfff2c2);
            const glitch = Math.sin(timeSec * 37.0) * Math.sin(timeSec * 11.3);
            this.flickerLight.intensity = (glitch > 0.88 ? 0.55 : zone === 4 ? 1.55 : 2.05) * localLightMul;
          }
          // Pulso breve de clarão do tiro usando a luz já existente (ZERO PointLight novo!)
          if (now < this.muzzleLightUntil) {
            this.flickerLight.color.setHex(0xfde68a);
            this.flickerLight.intensity += 2.6;
          }

          // Atualiza paisagem sonora uncanny da zona + reverb + alucinações liminais distantes
          this.audio.setAtmosphere(
            'raid',
            zone,
            state.phase === 'blackout',
            this.flickerLight.intensity / 2.1,
          );
          this.audio.tickUncannyHallucinations(
            now,
            this.controller.x,
            this.controller.z,
            zone,
            state.phase === 'blackout',
          );

          if (me.carriedSpriteType && !me.carriedSpriteSleeping && now - this.lastSpriteChirpAt > 10500) {
            this.lastSpriteChirpAt = now;
            this.audio.playSpriteChirp();
          }
        }

        this.syncSceneFromState(state, now, timeSec, dtSec);
        if (me && me.alive && !me.extracted) {
          this.updateFlashlight(timeSec);
        } else {
          this.fpWeaponPivot.visible = false;
        }
        if (now - this.lastHudSyncAt >= 90) {
          this.lastHudSyncAt = now;
          this.syncHud(state);
        }
      }

      this.builder?.update(timeSec);
      this.deaths.update(dtSec, timeSec);
      this.fx.update(now, dtSec);
      this.ps1.renderPSX(this.scene, this.camera, timeSec);
    };

    this.rafId = requestAnimationFrame(tick);
  }

  private updateFirstPersonWeapon(
    weaponId: WeaponId,
    rarity: Rarity,
    dtSec: number,
    timeSec: number,
  ): void {
    const isFp = this.controller.cameraMode === 'first';
    this.fpWeaponPivot.visible = isFp;
    if (!isFp) return;

    const key = `${weaponId}:${rarity}`;
    if (key !== this.fpWeaponKey) {
      this.fpWeaponKey = key;
      if (this.fpWeaponMesh) {
        this.fpWeaponPivot.remove(this.fpWeaponMesh);
      }
      this.fpWeaponMesh = buildWeapon3D(weaponId, rarity);
      this.fpWeaponPivot.add(this.fpWeaponMesh);
    }

    this.fpRecoilKick = Math.max(0, this.fpRecoilKick - dtSec * 6.2);
    const moveRatio = THREE.MathUtils.clamp(
      this.controller.currentSpeed / GAME_CONSTANTS.SPRINT_SPEED,
      0,
      1,
    );
    const swayFreq = this.controller.isSprinting ? 11.5 : 7.6;
    const swayX = Math.cos(timeSec * swayFreq * 0.5) * 0.012 * moveRatio * (this.controller.ads ? 0.25 : 1);
    const swayY = Math.sin(timeSec * swayFreq) * 0.01 * moveRatio * (this.controller.ads ? 0.25 : 1);
    const breathY = Math.sin(timeSec * 2.1) * 0.004;
    const reloadDip = this.reloadUntil > 0 ? -0.14 : 0;

    const targetX = this.controller.ads ? 0.0 : 0.21;
    const targetY = (this.controller.ads ? -0.15 : -0.21) + reloadDip;
    const targetZ = (this.controller.ads ? -0.34 : -0.44) + this.fpRecoilKick * 0.085;

    this.fpWeaponPivot.position.set(
      THREE.MathUtils.lerp(this.fpWeaponPivot.position.x, targetX + swayX, 0.25),
      THREE.MathUtils.lerp(this.fpWeaponPivot.position.y, targetY + swayY + breathY, 0.25),
      THREE.MathUtils.lerp(this.fpWeaponPivot.position.z, targetZ, 0.32),
    );
    this.fpWeaponPivot.rotation.set(
      this.fpRecoilKick * 0.16 + (this.reloadUntil > 0 ? -0.45 : 0),
      this.controller.ads ? 0 : -0.05,
      this.reloadUntil > 0 ? 0.38 : this.controller.isSprinting && !this.controller.ads ? 0.14 : 0,
    );
  }

  private updateFlashlight(timeSec: number): void {
    this.camera.getWorldDirection(this.tmpVecA);

    // Lanterna sai da arma em 1ª pessoa ou do cano do protagonista em 3ª pessoa
    const myEntry = this.room ? this.playerRigs.get(this.room.sessionId) : undefined;
    if (this.controller.cameraMode === 'first') {
      this.tmpVecB.set(0.14, -0.12, -0.22).applyMatrix4(this.camera.matrixWorld);
      this.flashlight.position.copy(this.tmpVecB);
    } else if (myEntry) {
      myEntry.rig.getMuzzleWorldPosition(this.flashlight.position);
      this.flashlight.position.addScaledVector(this.tmpVecA, 0.12);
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

    // Interferência eletromagnética de terror: a lanterna falha/pisca quando um monstro agressivo chega perto!
    if (this.controller.flashlightOn && this.closestAggressiveDist < 12.0) {
      const prox = 1 - this.closestAggressiveDist / 12.0;
      const flickerWave = Math.sin(timeSec * 43.0) * Math.sin(timeSec * 17.3);
      const dropout = flickerWave > 0.68 - prox * 0.42 ? 0.1 : 1.0;
      this.flashlight.intensity = 56 * dropout;
      this.flashlightBounce.intensity = 3.6 * dropout;
    } else {
      this.flashlight.intensity = 56;
      this.flashlightBounce.intensity = 3.6;
    }

    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(this.tmpVecA, 22);

    // Pequeno rebote de luz logo à frente da lanterna para iluminar o corredor próximo
    this.flashlightBounce.position
      .copy(this.flashlight.position)
      .addScaledVector(this.tmpVecA, 1.4);
  }

  private syncSceneFromState(state: any, now: number, timeSec: number, dtSec: number): void {
    if (!this.room || !state) return;
    const myId = this.room.sessionId;

    // Além dessa distância a névoa já apagou tudo: não desenha nem anima.
    const viewDist = this.getViewDistance();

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
        entry.rig.root.visible = this.controller.cameraMode === 'third';
        entry.rig.root.position.set(this.controller.x, this.controller.y, this.controller.z);
        entry.rig.root.rotation.y = this.controller.yaw;
      } else {
        entry.rig.root.visible = true;
        entry.rig.root.position.x = THREE.MathUtils.lerp(entry.rig.root.position.x, p.x, 0.25);
        entry.rig.root.position.y = THREE.MathUtils.lerp(entry.rig.root.position.y, p.y || 0, 0.28);
        entry.rig.root.position.z = THREE.MathUtils.lerp(entry.rig.root.position.z, p.z, 0.25);
        entry.rig.root.rotation.y = p.yaw;
      }

      if (id === myId) {
        // Para o jogador local, usa a velocidade real pós-colisão do PlayerController
        // (imune a micro-pulos da reconciliação de rede 20Hz!)
        entry.smoothedSpeed = this.controller.currentSpeed;
      } else {
        const instSpeed =
          Math.hypot(entry.rig.root.position.x - entry.prevX, entry.rig.root.position.z - entry.prevZ) /
          dtSec;
        entry.smoothedSpeed = THREE.MathUtils.lerp(entry.smoothedSpeed, instSpeed, 0.2);
      }
      entry.prevX = entry.rig.root.position.x;
      entry.prevZ = entry.rig.root.position.z;

      const hidden =
        id !== myId && Math.hypot(p.x - this.controller.x, p.z - this.controller.z) > viewDist;
      entry.rig.root.visible = id === myId ? this.controller.cameraMode === 'third' : !hidden;
      if (hidden) return;

      entry.rig.setWeapon((p.weaponId || 'pistol') as WeaponId, (p.weaponRarity || 'common') as Rarity);
      entry.rig.setCarriedSprite(p.carriedSpriteType || '', Boolean(p.carriedSpriteSleeping));
      entry.rig.updateAnimation(
        dtSec,
        timeSec,
        entry.smoothedSpeed,
        (p.shield || 0) / GAME_CONSTANTS.MAX_SHIELD,
        id === myId ? this.controller.isGrounded : Boolean(p.isGrounded ?? true),
        id === myId ? this.controller.isSliding : Boolean(p.isSliding ?? false),
        id === myId ? this.lastLocalMoveX : 0,
        id === myId ? this.lastLocalMoveZ : 1,
        id === myId ? this.controller.pitch : 0,
        id === myId ? this.controller.ads : false,
      );
    });

    for (const [id, entry] of this.playerRigs.entries()) {
      if (!activePlayers.has(id)) {
        this.scene.remove(entry.rig.root);
        this.playerRigs.delete(id);
      }
    }

    // 2. Entidades PvE (com distância de atualização + luz única reutilizável!)
    const activeEntities = new Set<string>();
    let closestEntityDist = Infinity;
    let closestAggroDist = Infinity;
    let closestAccentTarget: { x: number; y: number; z: number; color: number; intensity: number; dist: number } | null = null;
    let anyChasingClose = false;
    let maxStaticFx = 0;
    let maxEyesFx = 0;
    let maxMaloBreathFx = 0;
    let maxFrostFx = 0;
    let maxPartyGlitchFx = 0;
    state.entities.forEach((ent: any, id: string) => {
      if (ent.hp <= 0) return;
      activeEntities.add(id);
      const kind = (ent.kind || 'bacteria') as EntityKind;
      let entry = this.entityRigs.get(id);
      if (!entry) {
        const rig = createEntityRig(kind);
        rig.root.position.set(ent.x, 0, ent.z);
        this.scene.add(rig.root);
        // Pose inicial imediata no spawn (ZERO monstros aparecendo em T/A-pose mesmo ao longe!)
        const spawnDist = Math.hypot(ent.x - this.controller.x, ent.z - this.controller.z);
        rig.update(0.016, timeSec, ent.state || 'patrol', 0, spawnDist);
        entry = {
          rig,
          kind,
          prevX: ent.x,
          prevZ: ent.z,
          smoothedSpeed: 0,
          bleedTimer: 0,
          bleedDropAcc: 0,
          hitFlinch: 0,
          farUpdateAcc: 0,
        };
        this.entityRigs.set(id, entry);
      }

      entry.rig.root.position.x = THREE.MathUtils.lerp(entry.rig.root.position.x, ent.x, 0.22);
      entry.rig.root.position.z = THREE.MathUtils.lerp(entry.rig.root.position.z, ent.z, 0.22);
      entry.rig.root.rotation.y = ent.yaw;

      // Recuo visual de impacto ao levar tiro + rastro contínuo de sangue enquanto ferido!
      if (entry.hitFlinch > 0.001) {
        entry.hitFlinch = Math.max(0, entry.hitFlinch - dtSec * 6.5);
        entry.rig.root.rotation.x = -entry.hitFlinch * 0.28;
      } else {
        entry.rig.root.rotation.x = 0;
      }
      if (entry.bleedTimer > 0) {
        entry.bleedTimer -= dtSec;
        entry.bleedDropAcc += dtSec;
        if (entry.bleedDropAcc >= 0.24) {
          entry.bleedDropAcc = 0;
          this.fx.spawnBloodBurst(
            entry.rig.root.position.x,
            1.15,
            entry.rig.root.position.z,
            (Math.random() - 0.5) * 0.6,
            (Math.random() - 0.5) * 0.6,
            3,
            false,
          );
          if (Math.random() < 0.35) {
            this.fx.spawnBloodPool(entry.rig.root.position.x, entry.rig.root.position.z, 0.55);
          }
        }
      }

      const movedStepDist = Math.hypot(
        entry.rig.root.position.x - entry.prevX,
        entry.rig.root.position.z - entry.prevZ,
      );
      const instSpeed = movedStepDist / dtSec;
      entry.smoothedSpeed = THREE.MathUtils.lerp(entry.smoothedSpeed, instSpeed, 0.2);
      entry.prevX = entry.rig.root.position.x;
      entry.prevZ = entry.rig.root.position.z;

      const distToMe = Math.hypot(ent.x - this.controller.x, ent.z - this.controller.z);
      const entState: string = ent.state || 'patrol';
      const isAggressive =
        entState === 'chase' ||
        entState === 'lunge' ||
        entState === 'attack' ||
        entState === 'windup';

      // Passos 3D espaciais dos monstros proporcionais ao deslocamento real de cada espécie!
      if (distToMe <= 28 && movedStepDist > 0.004 && entState !== 'stunned' && entState !== 'submerged') {
        const stride =
          kind === 'inverted_crawler' ||
          kind === 'the_locust' ||
          kind === 'porcelain_spider' ||
          kind === 'teke_teke'
            ? 1.15
            : kind === 'mannequin' || kind === 'hound'
              ? 1.35
              : kind === 'siren_head' || kind === 'tiny_leviathan'
                ? 2.8
                : kind === 'boiled_one' || kind === 'party_host'
                  ? 2.05
                  : 1.75;
        const acc = (this.entityStepAccum.get(id) ?? 0) + movedStepDist;
        if (acc >= stride) {
          this.entityStepAccum.set(id, acc - stride);
          this.audio.playEntityFootstep(kind, ent.x, ent.z, isAggressive);
        } else {
          this.entityStepAccum.set(id, acc);
        }
      }
      if (distToMe < closestEntityDist) {
        closestEntityDist = distToMe;
      }
      if (isAggressive && distToMe < 18) {
        anyChasingClose = true;
      }
      if (isAggressive && distToMe < closestAggroDist) {
        closestAggroDist = distToMe;
      }

      // Efeitos sensoriais na tela por arquétipo de entidade (estática VHS, olhos nos cantos, bafo da MalO)
      if (distToMe < 19) {
        if (
          kind === 'road_stalker' ||
          kind === 'alternate_stalker' ||
          kind === 'boiled_one' ||
          kind === 'camhead' ||
          kind === 'glitch_phantom' ||
          kind === 'siren_head' ||
          kind === 'duller' ||
          kind === 'shadow_crowd' ||
          kind === 'memory_phantom' ||
          kind === 'animation_head'
        ) {
          const sLv = Math.max(0, 1 - distToMe / 18) * (isAggressive ? 1.0 : 0.55);
          if (sLv > maxStaticFx) maxStaticFx = sLv;
        }
        if (
          kind === 'watcher' ||
          kind === 'kitty_stalker' ||
          kind === 'alternate_stalker' ||
          kind === 'weeping_angel' ||
          kind === 'mannequin' ||
          kind === 'cartoon_cat' ||
          kind === 'sleep_reaper' ||
          kind === 'duller' ||
          kind === 'malo_entity' ||
          kind === 'road_stalker'
        ) {
          const activeStare = entState === 'stalk' || entState === 'windup' || isAggressive;
          const eLv = Math.max(0, 1 - distToMe / 19) * (activeStare ? 1.0 : 0.35);
          if (eLv > maxEyesFx) maxEyesFx = eLv;
        }
        if (kind === 'malo_entity' && distToMe < 12) {
          const mLv = Math.max(0, 1 - distToMe / 12) * (entState === 'windup' || isAggressive ? 1.0 : 0.72);
          if (mLv > maxMaloBreathFx) maxMaloBreathFx = mLv;
        }
        if (
          kind === 'ningen' ||
          kind === 'abyssal_angler' ||
          kind === 'tiny_leviathan' ||
          kind === 'drowned_husk' ||
          kind === 'wendigo'
        ) {
          const fLv = Math.max(0, 1 - distToMe / 18) * (isAggressive ? 1.0 : 0.55);
          if (fLv > maxFrostFx) maxFrostFx = fLv;
        }
        if (
          kind === 'partygoer' ||
          kind === 'party_host' ||
          kind === 'kitty_stalker' ||
          kind === 'stitched_plush' ||
          kind === 'cartoon_cat'
        ) {
          const pLv = Math.max(0, 1 - distToMe / 16) * (isAggressive ? 1.0 : 0.48);
          if (pLv > maxPartyGlitchFx) maxPartyGlitchFx = pLv;
        }
      }

      if (distToMe < 16 && (!closestAccentTarget || distToMe < closestAccentTarget.dist)) {
        const accentHex =
          kind === 'boiled_one' || kind === 'scp_939' || kind === 'scp_610'
            ? 0xdc2626
            : kind === 'partygoer' || kind === 'party_host'
              ? isAggressive ? 0xef4444 : 0xf472b6
              : kind === 'abyssal_angler' || kind === 'deathmoth_queen'
                ? 0xfef08a
                : kind === 'watcher' || kind === 'ningen'
                  ? 0xdce8ff
                  : 0xeef5f0;
        closestAccentTarget = {
          x: entry.rig.root.position.x,
          y: 2.1,
          z: entry.rig.root.position.z,
          color: accentHex,
          intensity: entState === 'stunned' || entState === 'submerged' ? 0.2 : isAggressive ? 2.1 : 1.15,
          dist: distToMe,
        };
      }

      // Vocalizações 3D espaciais únicas por entidade (susto ao travar perseguição + murmúrios na patrulha)
      const prevState = this.entityPrevStates.get(id) ?? 'patrol';
      const prevAggressive =
        prevState === 'chase' ||
        prevState === 'lunge' ||
        prevState === 'attack' ||
        prevState === 'windup';
      const nextAllowedAt = this.entityVocalCooldowns.get(id) ?? 0;
      const justLockedChase = !prevAggressive && isAggressive;

      const isLongRangeVocal =
        kind === 'siren_head' ||
        kind === 'tiny_leviathan' ||
        kind === 'ningen' ||
        kind === 'wendigo' ||
        kind === 'sleep_reaper' ||
        kind === 'false_hydra' ||
        kind === 'boiled_one';
      const maxChaseVocalDist = isLongRangeVocal ? 46 : 28;
      const maxStalkVocalDist = isLongRangeVocal
        ? 38
        : kind === 'malo_entity' ||
            kind === 'bridge_worm' ||
            kind === 'scp_939' ||
            kind === 'alternate_stalker' ||
            kind === 'kitty_stalker'
          ? 24
          : 18;
      const justEnteredAttack = prevState !== 'attack' && prevState !== 'lunge' && (entState === 'attack' || entState === 'lunge');
      if (justEnteredAttack && distToMe <= 16) {
        this.audio.playEntityVocal(kind, ent.x, ent.z, true, 'attack');
      } else if (isAggressive && distToMe <= maxChaseVocalDist && (justLockedChase || now >= nextAllowedAt)) {
        this.audio.playEntityVocal(kind, ent.x, ent.z, true, 'chase');
        this.entityVocalCooldowns.set(id, now + 4200 + Math.random() * 3400);
        if (justLockedChase && distToMe <= 23 && now - this.lastChaseZoomAt > 5200) {
          this.lastChaseZoomAt = now;
          this.lastTerrorStingAt = now;
          this.terrorFxPulse = 1.0;
          this.controller.triggerChaseZoom();
          this.audio.playEncounterFx('fx_chase_sting', 0.74);
        } else if (justLockedChase && distToMe <= 13 && now - this.lastTerrorStingAt > 6500) {
          this.lastTerrorStingAt = now;
          this.terrorFxPulse = 1.0;
          this.audio.playEncounterFx('fx_terror_sting', 0.58);
        }
      } else if ((entState === 'patrol' || entState === 'stalk') && distToMe <= maxStalkVocalDist && now >= nextAllowedAt) {
        this.audio.playEntityVocal(kind, ent.x, ent.z, false, 'patrol');
        this.entityVocalCooldowns.set(id, now + 7800 + Math.random() * 7200);
      }
      this.entityPrevStates.set(id, entState);

      entry.rig.root.visible = distToMe <= viewDist;
      if (entry.rig.root.visible && distToMe <= 78) {
        entry.farUpdateAcc = 0;
        entry.rig.update(dtSec, timeSec, entState, entry.smoothedSpeed, distToMe);
      } else if (distToMe <= 152) {
        // Entidades distantes ainda visíveis no horizonte (ex.: Siren Head, Ningen) animam em ~12 Hz (ZERO estátua!)
        entry.farUpdateAcc += dtSec;
        if (entry.farUpdateAcc >= 0.08) {
          entry.rig.update(entry.farUpdateAcc, timeSec, entState, entry.smoothedSpeed, distToMe);
          entry.farUpdateAcc = 0;
        }
      }
    });

    this.closestAggressiveDist = closestAggroDist;
    this.closestAnyEntityDist = closestEntityDist;
    const meState = state.players?.get(myId);
    if (meState && meState.alive && !meState.extracted) {
      this.audio.updateTerrorState(
        closestEntityDist,
        anyChasingClose,
        meState.hp / GAME_CONSTANTS.MAX_HP,
      );

      // Decaimento suave + disparos sonoros reais de encontro (com cooldown para nunca poluir)
      this.bloodFxLevel = Math.max(0, this.bloodFxLevel - dtSec * 0.55);
      this.clawSlashLevel = Math.max(0, this.clawSlashLevel - dtSec * 2.2);
      this.terrorFxPulse = Math.max(0, this.terrorFxPulse - dtSec * 1.65);
      this.flashbangLevel = Math.max(0, this.flashbangLevel - dtSec * 0.32);

      if (maxStaticFx > 0.34 && now - this.lastStaticSfxAt > 4200) {
        this.lastStaticSfxAt = now;
        this.audio.playEncounterFx('fx_vhs_static', Math.min(0.62, 0.24 + maxStaticFx * 0.42));
      }
      if ((maxStaticFx > 0.58 || maxPartyGlitchFx > 0.55) && now - this.lastGlitchSfxAt > 5600) {
        this.lastGlitchSfxAt = now;
        this.audio.playEncounterFx('fx_camera_glitch', 0.46);
      }
      if (maxEyesFx > 0.42 && now - this.lastWhisperSfxAt > 6800) {
        this.lastWhisperSfxAt = now;
        this.audio.playEncounterFx('fx_stalker_whisper', Math.min(0.55, 0.22 + maxEyesFx * 0.36));
      }
      if (maxMaloBreathFx > 0.32 && now - this.lastMaloBreathSfxAt > 3600) {
        this.lastMaloBreathSfxAt = now;
        this.audio.playEncounterFx('fx_malo_breath', Math.min(0.66, 0.26 + maxMaloBreathFx * 0.44));
      }

      if (now - this.lastEncounterUiPushAt >= 80) {
        this.lastEncounterUiPushAt = now;
        useGameStore.getState().updateHud({
          encounterFx: {
            blood: this.bloodFxLevel,
            clawSlash: this.clawSlashLevel,
            staticLevel: maxStaticFx,
            eyesLevel: maxEyesFx,
            maloBreath: maxMaloBreathFx,
            frostLevel: maxFrostFx,
            partyGlitch: maxPartyGlitchFx,
            terrorPulse: this.terrorFxPulse,
            flashbang: this.flashbangLevel,
          },
        });
      }
    }

    for (const [id, entry] of this.entityRigs.entries()) {
      if (!activeEntities.has(id)) {
        // Inicia animação de agonia e desintegração em vez de sumir instantaneamente!
        this.audio.playEntityVocal(
          entry.kind,
          entry.rig.root.position.x,
          entry.rig.root.position.z,
          true,
          'death',
        );
        if (Math.hypot(entry.rig.root.position.x - this.controller.x, entry.rig.root.position.z - this.controller.z) < 16) {
          this.audio.playEncounterFx('fx_bone_crack', 0.48);
        }
        this.deaths.startDeath(entry.rig);
        this.entityRigs.delete(id);
        this.entityVocalCooldowns.delete(id);
        this.entityPrevStates.delete(id);
        this.entityStepAccum.delete(id);
      }
    }

    // 3. Itens, Relíquias, Rádios Uncanny & Sprites vivos no mundo (com áudio 3D espacial!)
    const activeItems = new Set<string>();
    let closestWorldSprite: { x: number; z: number; dist: number } | null = null;
    let closestWorldRadio: { id: string; track: SoundId; x: number; z: number; dist: number } | null =
      null;
    state.worldItems.forEach((item: any, id: string) => {
      activeItems.add(id);
      const entry = LOOT_CATALOG[item.catalogId];
      const visualKey =
        item.kind === 'weapon'
          ? `weapon:${item.weaponId || 'rifle'}:${item.weaponRarity || 'common'}`
          : item.kind === 'ammo'
            ? 'ammo:ammo_box'
            : `loot:${item.catalogId || ''}:${item.spriteType || ''}`;
      let tracked = this.worldItemRigs.get(id);
      if (!tracked || tracked.visualKey !== visualKey) {
        if (tracked) {
          this.scene.remove(tracked.rig.root);
        }
        const rarity: Rarity =
          item.kind === 'weapon'
            ? ((item.weaponRarity || 'common') as Rarity)
            : item.kind === 'ammo'
              ? 'uncommon'
              : entry?.rarity ?? 'common';
        const rig = createWorldPickupRig(
          item.kind === 'weapon' ? 'weapon' : item.kind === 'ammo' ? 'ammo' : 'loot',
          item.catalogId || 'ammo_box',
          rarity,
          item.kind === 'weapon' ? ((item.weaponId || 'rifle') as WeaponId) : undefined,
          item.isSprite ? item.spriteType : undefined,
        );
        rig.root.position.set(item.x, 0, item.z);
        this.scene.add(rig.root);
        tracked = { rig, visualKey };
        this.worldItemRigs.set(id, tracked);
      }
      if (item.isSprite) {
        const prevX = tracked.rig.root.position.x;
        const prevZ = tracked.rig.root.position.z;
        const nx = THREE.MathUtils.lerp(prevX, item.x, 0.25);
        const nz = THREE.MathUtils.lerp(prevZ, item.z, 0.25);
        const mdx = nx - prevX;
        const mdz = nz - prevZ;
        if (mdx * mdx + mdz * mdz > 0.00004) {
          tracked.rig.root.rotation.y = Math.atan2(mdx, mdz);
        }
        tracked.rig.root.position.set(nx, 0, nz);
      }
      const itemDist = Math.hypot(item.x - this.controller.x, item.z - this.controller.z);
      tracked.rig.root.visible = itemDist <= viewDist;
      if (itemDist <= 28) {
        const isSleeping = Boolean(item.isSprite && (item.aiState === 'sleep' || (item.cooldownRemaining ?? 0) > 0));
        tracked.rig.update(dtSec, timeSec, isSleeping, item.aiState || 'idle');
      }

      if (item.isSprite) {
        if (!item.cooldownRemaining && itemDist < 13 && (!closestWorldSprite || itemDist < closestWorldSprite.dist)) {
          closestWorldSprite = { x: item.x, z: item.z, dist: itemDist };
        }
      }

      if (entry?.isRadio && entry.radioTrack) {
        if (itemDist <= 26 && (!closestWorldRadio || itemDist < closestWorldRadio.dist)) {
          closestWorldRadio = { id, track: entry.radioTrack, x: item.x, z: item.z, dist: itemDist };
        }
        if (itemDist <= 10 && (!closestAccentTarget || itemDist < closestAccentTarget.dist)) {
          closestAccentTarget = {
            x: item.x,
            y: item.catalogId === 'radio_sayonara' ? 1.25 : 0.34,
            z: item.z,
            color: parseInt(entry.color.replace('#', ''), 16) || 0xffb454,
            intensity: 0.72 + Math.sin(timeSec * 14) * 0.14,
            dist: itemDist,
          };
        }
      }
    });

    // Atualiza a única PointLight de destaque (entidade ou rádio mais próximo — 0 recompilações de shader!)
    if (closestAccentTarget) {
      const a = closestAccentTarget as { x: number; y: number; z: number; color: number; intensity: number; dist: number };
      this.accentLight.position.set(a.x, a.y, a.z);
      this.accentLight.color.setHex(a.color);
      this.accentLight.intensity = a.intensity;
    } else {
      this.accentLight.intensity = 0;
    }

    if (closestWorldRadio) {
      const r = closestWorldRadio as { id: string; track: SoundId; x: number; z: number; dist: number };
      this.audio.updateWorldRadio(r.id, r.track, r.x, r.z);
    } else {
      this.audio.updateWorldRadio(null, null, 0, 0);
    }

    if (closestWorldSprite && now - this.lastWorldSpriteChirpAt > 7200) {
      this.lastWorldSpriteChirpAt = now;
      const sp = closestWorldSprite as { x: number; z: number; dist: number };
      this.audio.playSpatialSpriteChirp(sp.x, sp.z);
    }

    for (const [id, tracked] of this.worldItemRigs.entries()) {
      if (!activeItems.has(id)) {
        this.scene.remove(tracked.rig.root);
        this.worldItemRigs.delete(id);
      }
    }

    // 4. Faróis dos Sinais Liminais
    this.syncSignalBeacons(state, timeSec);

    // 5. Extrações piscando e emitindo sirene espacializada 3D na Fenda
    let closestCountingExt: { x: number; z: number; dist: number } | null = null;
    for (const ext of state.extractions) {
      const vis = this.builder?.extractionVisuals.get(ext.id);
      if (!vis) continue;
      vis.beaconLight.rotation.y += dtSec * (ext.status === 'counting' ? 6 : 1.5);
      if (ext.status === 'counting') {
        const d = Math.hypot(ext.x - this.controller.x, ext.z - this.controller.z);
        if (!closestCountingExt || d < closestCountingExt.dist) {
          closestCountingExt = { x: ext.x, z: ext.z, dist: d };
        }
        const flash = Math.sin(now * 0.018) > 0;
        (vis.beaconLight.material as THREE.MeshBasicMaterial).color.setHex(
          flash ? 0xfbbf24 : 0xef4444,
        );
      } else {
        (vis.beaconLight.material as THREE.MeshBasicMaterial).color.setHex(0x34d399);
      }
    }

    if (closestCountingExt && now - this.lastExtBeepAt > 2000) {
      this.lastExtBeepAt = now;
      this.audio.playExtractionSiren(closestCountingExt.x, closestCountingExt.z);
    }
  }

  private syncSignalBeacons(state: any, timeSec: number): void {
    if (!state.signals || !this.room) return;
    const elapsed = GAME_CONSTANTS.RAID_DURATION_SEC - state.timeRemaining;
    const me = state.players.get(this.room.sessionId);
    const seen = this.signalSeen;
    seen.clear();

    for (const sig of state.signals) {
      seen.add(sig.id);
      let beacon = this.signalBeacons.get(sig.id);
      if (!beacon) {
        const group = new THREE.Group();
        group.position.set(sig.x, 0, sig.z);
        const pillar = new THREE.Mesh(
          new THREE.CylinderGeometry(0.35, 0.6, GAME_CONSTANTS.WALL_HEIGHT, 8, 1, true),
          new THREE.MeshBasicMaterial({
            color: 0xa855f7,
            transparent: true,
            opacity: 0.35,
            depthWrite: false,
            side: THREE.DoubleSide,
          }),
        );
        pillar.position.y = GAME_CONSTANTS.WALL_HEIGHT / 2;
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(GAME_CONSTANTS.SIGNAL_RADIUS - 0.25, GAME_CONSTANTS.SIGNAL_RADIUS, 32),
          new THREE.MeshBasicMaterial({
            color: 0xa855f7,
            transparent: true,
            opacity: 0.55,
            side: THREE.DoubleSide,
            depthWrite: false,
          }),
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.05;
        group.add(pillar, ring);
        this.scene.add(group);
        beacon = { group, pillar, ring };
        this.signalBeacons.set(sig.id, beacon);
      }

      // Visível na antecedência de sintonia e durante a janela
      const visible =
        sig.status === 'active' ||
        (sig.status === 'scheduled' && elapsed >= sig.start - GAME_CONSTANTS.SIGNAL_TUNE_LEAD_SEC);
      beacon.group.visible = visible;
      if (!visible) continue;

      const tunedHere = me?.tunedSignalId === sig.id;
      const color = tunedHere ? 0x22d3ee : sig.status === 'active' ? 0xc084fc : 0x7c3aed;
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * (sig.status === 'active' ? 6 : 2.5));
      (beacon.pillar.material as THREE.MeshBasicMaterial).color.setHex(color);
      (beacon.pillar.material as THREE.MeshBasicMaterial).opacity = 0.18 + pulse * 0.32;
      (beacon.ring.material as THREE.MeshBasicMaterial).color.setHex(color);
      beacon.pillar.rotation.y += 0.02;
    }

    for (const [id, beacon] of this.signalBeacons.entries()) {
      if (!seen.has(id)) {
        this.disposeSignalBeacon(beacon);
        this.signalBeacons.delete(id);
      }
    }
  }

  private disposeSignalBeacon(beacon: SignalBeacon): void {
    this.scene.remove(beacon.group);
    for (const mesh of [beacon.pillar, beacon.ring]) {
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
    }
  }

  private toSignalHudView(s: any): SignalHudView {
    const vx = s.x - this.controller.x;
    const vz = s.z - this.controller.z;
    const sin = Math.sin(this.controller.yaw);
    const cos = Math.cos(this.controller.yaw);
    // frente = (-sin, -cos), direita = (cos, -sin), como no servidor
    const ahead = vx * -sin + vz * -cos;
    const right = vx * cos + vz * -sin;
    return {
      id: s.id,
      name: s.name,
      start: s.start,
      end: s.end,
      value: s.value,
      x: s.x,
      z: s.z,
      zone: s.zone,
      rewardCatalogIds: Array.from(s.rewardCatalogIds ?? []) as string[],
      status: s.status,
      distance: Math.hypot(vx, vz),
      bearing: Math.atan2(right, ahead),
    };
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
      cooldownRemaining: bp.cooldownRemaining ?? 0,
      cooldownTotal: bp.cooldownTotal ?? 0,
    }));

    const nearbyLoot: NearbyLootItem[] = [];
    state.worldItems.forEach((item: any, id: string) => {
      const dist = Math.hypot(item.x - this.controller.x, item.z - this.controller.z);
      if (dist <= 4.5) {
        if (item.kind === 'ammo') {
          nearbyLoot.push({
            id,
            kind: 'ammo',
            catalogId: 'ammo_box',
            name: 'Caixa de Munição',
            weight: 0,
            value: 0,
            category: 'consumable',
            rarity: 'uncommon',
            distance: dist,
          });
        } else if (item.kind === 'weapon') {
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
              aiState: item.aiState || undefined,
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

    const currentZone = this.getZoneAtWorld(this.controller.x, this.controller.z);

    const equippedW = WEAPONS[(me.weaponId as WeaponId) || 'pistol'];
    useGameStore.getState().updateHud({
      hp: Math.round(me.hp),
      shield: Math.round(me.shield),
      stamina: Math.round(me.stamina),
      weaponId: (me.weaponId || 'pistol') as WeaponId,
      weaponRarity: (me.weaponRarity || 'common') as Rarity,
      ammo: this.currentAmmo,
      reserveAmmo: this.reserveAmmo,
      maxAmmo: equippedW.magSize,
      reloading: this.reloadUntil > 0,
      crosshairBloom: this.crosshairBloom,
      currentZone,
      timeRemaining: Math.ceil(state.timeRemaining),
      phase: state.phase,
      signals: (state.signals ?? []).map((s: any) => this.toSignalHudView(s)),
      elapsedSec: GAME_CONSTANTS.RAID_DURATION_SEC - state.timeRemaining,
      tunedSignalId: me.tunedSignalId || '',
      signalProgress: me.signalProgress || 0,
      backpackCapacity: me.backpackCapacity,
      backpack,
      nearbyLoot,
      nearbyExtraction,
      activeExtractionAlert,
      adsActive: this.controller.ads,
      fps: this.fpsCounter.value,
    });
  }

  /**
   * Distância a partir da qual a névoa (FogExp2) deixa menos de 0,5% de
   * visibilidade: exp(-(d·densidade)²) = 0,005 → d ≈ 2,3 / densidade.
   * Varia por zona: ~32 m no breu do Level 6, ~150 m nos níveis a céu aberto.
   */
  private getViewDistance(): number {
    const fog = this.scene.fog as THREE.FogExp2 | null;
    if (!fog || fog.density <= 0) return this.camera.far;
    return Math.min(this.camera.far, 2.3 / fog.density);
  }

  private triggerWeaponReload(durationMs: number, now: number): void {
    if (this.reloadUntil > 0) return;
    this.reloadUntil = now + durationMs;
    this.audio.playReload();
    const myEntry = this.room ? this.playerRigs.get(this.room.sessionId) : null;
    myEntry?.rig.triggerReload(durationMs);
  }

  private startManualReload(): void {
    if (!this.room || this.reloadUntil > 0) return;
    const state = this.room.state as any;
    const me = state?.players?.get(this.room.sessionId);
    if (!me || !me.alive || me.extracted) return;
    const wDef = WEAPONS[(me.weaponId as WeaponId) || 'pistol'];
    if (this.currentAmmo >= wDef.magSize) return;
    if (this.reserveAmmo <= 0) {
      this.audio.playDryFire();
      useGameStore.getState().pushToast('warning', 'Sem munição reserva! Procure caixas de munição.');
      return;
    }
    this.triggerWeaponReload(wDef.reloadMs, performance.now());
  }

  disconnect(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    void this.room?.leave();
    this.psychHorror.dispose();
    this.builder?.dispose();
    for (const beacon of this.signalBeacons.values()) this.disposeSignalBeacon(beacon);
    this.signalBeacons.clear();
    this.deaths.dispose();
    this.fx.dispose();
    this.controller.dispose();
    this.audio.dispose();
    this.ps1.dispose();
  }
}
