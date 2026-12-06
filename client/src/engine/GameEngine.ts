import * as THREE from 'three';
import {
  castRayGrid,
  GAME_CONSTANTS,
  generateBackroomsMap,
  getStormCenter,
  getZoneAtGrid,
  LOOT_CATALOG,
  WEAPONS,
  worldToGrid,
  ZONE_ARCHITECTURE,
  type BackroomsMap,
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
}

export class GameEngine {
  private ps1: PS1Renderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.12, 150);
  // Lanterna tática forte saindo direto da arma/protagonista + luz de rebote curta
  private flashlight = new THREE.SpotLight(0xfff6dc, 42, 46, Math.PI / 3.7, 0.42, 1.15);
  private flashlightTarget = new THREE.Object3D();
  private flashlightBounce = new THREE.PointLight(0xfff4d4, 3.2, 9, 1.4);
  private flickerLight = new THREE.PointLight(0xfff2be, 2.2, 16, 1.8);
  // Luz dinâmica reutilizável ÚNICA para entidade/rádio mais próximo (elimina recompilação de shaders!)
  private accentLight = new THREE.PointLight(0xffb454, 0, 10, 1.6);
  private hemiLight = new THREE.HemisphereLight(0xfff4cc, 0x3b3422, 1.1);
  private dirLight = new THREE.DirectionalLight(0xfff2d0, 0.68);
  private fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.3);
  private audio = new AudioEngine();
  private controller: PlayerController;
  private builder: BackroomsBuilder | null = null;
  private map: BackroomsMap | null = null;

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
  private lastNetworkInputAt = 0;
  private lastHudSyncAt = 0;
  private lastShotAt = 0;
  private muzzleLightUntil = 0;
  private trackedWeaponKey = '';
  private currentAmmo = 12;
  private reloadUntil = 0;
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

    // Iluminação natural liminal equilibrada (adaptada dinamicamente por zona!)
    this.dirLight.position.set(18, 34, 14);
    this.fillLight.position.set(-16, 20, -18);
    this.scene.add(this.hemiLight, this.dirLight, this.fillLight);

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
    this.audio.unlock();

    try {
      // Pré-carrega todos os modelos 3D reais (.glb) antes de spawnar jogadores e monstros
      await preloadAllModels();
      const room = await RaidConnection.join({ nickname, suitColor, soloMode });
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
        const me = state.players.get(room.sessionId);
        if (me) {
          this.controller.x = me.x;
          this.controller.z = me.z;
          this.prevFootX = me.x;
          this.prevFootZ = me.z;
          this.hasFootOrigin = true;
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
    this.audio.playSpriteActivate(item?.spriteType);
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
      if (target.spriteType) {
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
              sprint: input.sprint && !input.ads,
              jump: input.jump,
              slide: input.slide,
              flashlightOn: this.controller.flashlightOn,
            });
          }

          // Sincroniza carregador quando troca de arma + finaliza recarga automática
          const equippedId = (me.weaponId as WeaponId) || 'pistol';
          const wDef = WEAPONS[equippedId];
          const wKey = `${equippedId}:${me.weaponRarity || 'common'}`;
          if (wKey !== this.trackedWeaponKey) {
            this.trackedWeaponKey = wKey;
            this.currentAmmo = wDef.magSize;
            this.reloadUntil = 0;
          }
          if (this.reloadUntil > 0 && now >= this.reloadUntil) {
            this.reloadUntil = 0;
            this.currentAmmo = wDef.magSize;
            this.audio.playPickup();
          }
          this.crosshairBloom = Math.max(0, this.crosshairBloom - dtSec * 3.8);

          // Atualiza câmera e zona ANTES do disparo para que mira e ponta do cano estejam 100% sincronizados!
          const gPos = worldToGrid(this.controller.x, this.controller.z, this.map.cellSize);
          const zone = getZoneAtGrid(gPos.gx, gPos.gz, this.map.size);
          const zoneArch = ZONE_ARCHITECTURE[zone];
          const maxCamY = zoneArch.openSky ? 7.5 : zoneArch.wallHeight - 0.36;
          this.controller.updateOverShoulderCamera(this.camera, this.map, maxCamY);

          if (input.firing && this.reloadUntil === 0) {
            if (this.currentAmmo <= 0) {
              this.triggerWeaponReload(wDef.reloadMs, now);
            } else if (now - this.lastShotAt >= wDef.fireRateMs) {
              this.lastShotAt = now;
              this.currentAmmo = Math.max(0, this.currentAmmo - 1);
              this.muzzleLightUntil = now + (wDef.id === 'shotgun' ? 85 : 55);
              this.crosshairBloom = Math.min(1, this.crosshairBloom + (wDef.id === 'shotgun' ? 0.9 : 0.42));
              this.camera.getWorldDirection(this.tmpVecA);

              // Sincroniza posição/rotação/mira do protagonista ANTES de ler a ponta exata do cano
              const myEntry = this.playerRigs.get(this.room.sessionId);
              if (myEntry) {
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

              // Recarga automática ao esvaziar o pente
              if (this.currentAmmo <= 0) {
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

          this.ps1.updateZoneAtmosphere(this.scene, zone, state.phase === 'blackout', timeSec);

          // Foley de movimento: passos por tipo de piso, slide e aterrissagem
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
            const stride = this.controller.isSprinting ? 2.45 : 2.05;
            if (this.stepDistAccum >= stride) {
              this.stepDistAccum = 0;
              this.audio.playFootstep(zone, this.controller.isSprinting);
            }
          }

          // Feedback visceral de dano recebido (distingue escudo absorvendo, escudo quebrando e dano na vida!)
          if (this.prevHp !== null && this.prevShield !== null) {
            const hitHp = me.hp < this.prevHp - 0.5;
            const hitShield = me.shield < this.prevShield - 0.5;
            if ((hitHp || hitShield) && now - this.lastHurtSfxAt > 180) {
              this.lastHurtSfxAt = now;
              const shieldBroke = this.prevShield > 0.5 && me.shield <= 0.5;
              this.audio.playPlayerHurt(shieldBroke, hitHp);
            }
          }
          this.prevHp = me.hp;
          this.prevShield = me.shield;

          // Respiração sutil de exaustão quando o fôlego chega perto de zero correndo
          if (me.stamina <= 10 && input.sprint && now - this.lastStaminaGaspAt > 11000) {
            this.lastStaminaGaspAt = now;
            this.audio.playStaminaGasp();
          }

          // Iluminação natural por zona (suavemente interpolada para cada ambiente das Backrooms!)
          const lp =
            state.phase === 'blackout'
              ? BLACKOUT_LIGHT_PRESET
              : ZONE_LIGHT_PRESETS[zone] ?? ZONE_LIGHT_PRESETS[0];
          this.tmpSkyCol.setHex(lp.sky);
          this.tmpGroundCol.setHex(lp.ground);
          this.hemiLight.color.lerp(this.tmpSkyCol, 0.06);
          this.hemiLight.groundColor.lerp(this.tmpGroundCol, 0.06);
          this.hemiLight.intensity = THREE.MathUtils.lerp(this.hemiLight.intensity, lp.hemi, 0.06);
          this.dirLight.intensity = THREE.MathUtils.lerp(this.dirLight.intensity, lp.dir, 0.06);

          // Luz ambiente superior dinâmica por zona (forte em espaços claros, quase apagada no breu!)
          this.flickerLight.position.set(
            this.controller.x,
            zoneArch.openSky ? 5.2 : Math.min(5.2, zoneArch.wallHeight - 0.35),
            this.controller.z,
          );
          if (state.phase === 'blackout') {
            this.flickerLight.intensity = 0.2;
          } else if (zone === 1) {
            // Level 1 — The Dead Mall: claraboia clara e fria de shopping vazio
            this.flickerLight.color.setHex(0xe0f2fe);
            this.flickerLight.intensity = 3.2;
          } else if (zone === 2) {
            // Level 2 — Pipe Dreams: lâmpada industrial âmbar fraca piscando nos túneis escuros
            this.flickerLight.color.setHex(0xd97706);
            const pipeGlitch = Math.sin(timeSec * 19.0) * Math.sin(timeSec * 6.3);
            this.flickerLight.intensity = pipeGlitch > 0.72 ? 1.25 : 0.45;
          } else if (zone === 3) {
            // Level 37 — Poolrooms: claridade aquática radiante
            this.flickerLight.color.setHex(0xa5f3fc);
            this.flickerLight.intensity = 3.4;
          } else if (zone === 5) {
            // Level ! — Run For Your Life: alarme hospitalar vermelho estroboscópico
            this.flickerLight.color.setHex(0xff1e1e);
            this.flickerLight.intensity = 1.9 + Math.sin(timeSec * 8.5) * 1.5;
          } else if (zone === 6) {
            // Level 94 — Motion (Wheat Field): luz difusa clara de céu aberto
            this.flickerLight.color.setHex(0xf0fdf4);
            this.flickerLight.intensity = 3.1;
          } else if (zone === 7) {
            // Level 6 — Lights Out: quase breu total, só flashes ocasionais de CRT vermelho!
            this.flickerLight.color.setHex(0xdc2626);
            const crtGlitch = Math.sin(timeSec * 29.0) * Math.cos(timeSec * 7.7);
            this.flickerLight.intensity = crtGlitch > 0.82 ? 1.15 : 0.12;
          } else if (zone === 8) {
            // Level 188 — The Courtyard: claridade nublada de pátio aberto
            this.flickerLight.color.setHex(0xf5f5ee);
            this.flickerLight.intensity = 3.0;
          } else {
            this.flickerLight.color.setHex(zone === 4 ? 0xffd6eb : 0xfff2c2);
            const glitch = Math.sin(timeSec * 37.0) * Math.sin(timeSec * 11.3);
            this.flickerLight.intensity = glitch > 0.88 ? 0.65 : 2.4;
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

          if (me.carriedSpriteType && now - this.lastSpriteChirpAt > 10500) {
            this.lastSpriteChirpAt = now;
            this.audio.playSpriteChirp();
          }
        }

        this.syncSceneFromState(state, now, timeSec, dtSec);
        if (me && me.alive && !me.extracted) {
          this.updateFlashlight();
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

  private updateFlashlight(): void {
    this.camera.getWorldDirection(this.tmpVecA);

    // Lanterna sai diretamente da ponta da arma / frente do protagonista!
    const myEntry = this.room ? this.playerRigs.get(this.room.sessionId) : undefined;
    if (myEntry) {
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

    this.flashlightTarget.position.copy(this.camera.position).addScaledVector(this.tmpVecA, 22);

    // Pequeno rebote de luz logo à frente da lanterna para iluminar o protagonista e o corredor próximo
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
        entry.rig.root.position.set(this.controller.x, this.controller.y, this.controller.z);
        entry.rig.root.rotation.y = this.controller.yaw;
      } else {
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
      entry.rig.root.visible = !hidden;
      if (hidden) return;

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
    let closestAccentTarget: { x: number; y: number; z: number; color: number; intensity: number; dist: number } | null = null;
    let anyChasingClose = false;
    state.entities.forEach((ent: any, id: string) => {
      if (ent.hp <= 0) return;
      activeEntities.add(id);
      const kind = (ent.kind || 'bacteria') as EntityKind;
      let entry = this.entityRigs.get(id);
      if (!entry) {
        const rig = createEntityRig(kind);
        rig.root.position.set(ent.x, 0, ent.z);
        this.scene.add(rig.root);
        entry = {
          rig,
          kind,
          prevX: ent.x,
          prevZ: ent.z,
          smoothedSpeed: 0,
          bleedTimer: 0,
          bleedDropAcc: 0,
          hitFlinch: 0,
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

      // Passos 3D espaciais dos monstros proporcionais ao deslocamento real de cada espécie!
      if (distToMe <= 28 && movedStepDist > 0.004 && entState !== 'stunned') {
        const stride =
          kind === 'inverted_crawler' || kind === 'the_locust'
            ? 1.15
            : kind === 'mannequin'
              ? 1.35
              : kind === 'boiled_one'
                ? 2.05
                : 1.75;
        const acc = (this.entityStepAccum.get(id) ?? 0) + movedStepDist;
        if (acc >= stride) {
          this.entityStepAccum.set(id, acc - stride);
          this.audio.playEntityFootstep(kind, ent.x, ent.z, entState === 'chase');
        } else {
          this.entityStepAccum.set(id, acc);
        }
      }
      if (distToMe < closestEntityDist) {
        closestEntityDist = distToMe;
      }
      if (entState === 'chase' && distToMe < 18) {
        anyChasingClose = true;
      }

      if (distToMe < 16 && (!closestAccentTarget || distToMe < closestAccentTarget.dist)) {
        const accentHex =
          kind === 'boiled_one'
            ? 0xdc2626
            : kind === 'partygoer'
              ? entState === 'chase' ? 0xef4444 : 0xfacc15
              : kind === 'watcher'
                ? 0xdce8ff
                : 0xeef5f0;
        closestAccentTarget = {
          x: entry.rig.root.position.x,
          y: 2.1,
          z: entry.rig.root.position.z,
          color: accentHex,
          intensity: entState === 'stunned' ? 0.2 : entState === 'chase' ? 2.1 : 1.15,
          dist: distToMe,
        };
      }

      // Vocalizações 3D espaciais únicas por entidade (susto ao travar perseguição + murmúrios na patrulha)
      const prevState = this.entityPrevStates.get(id) ?? 'patrol';
      const nextAllowedAt = this.entityVocalCooldowns.get(id) ?? 0;
      const justLockedChase = prevState !== 'chase' && entState === 'chase';

      const maxVocalDist = 22;
      if (entState === 'chase' && distToMe <= maxVocalDist && (justLockedChase || now >= nextAllowedAt)) {
        this.audio.playEntityVocal(kind, ent.x, ent.z, true);
        this.entityVocalCooldowns.set(id, now + 4400 + Math.random() * 3200);
      } else if (entState === 'patrol' && distToMe <= 16 && now >= nextAllowedAt) {
        this.audio.playEntityVocal(kind, ent.x, ent.z, false);
        this.entityVocalCooldowns.set(id, now + 8500 + Math.random() * 7500);
      }
      this.entityPrevStates.set(id, entState);

      entry.rig.root.visible = distToMe <= viewDist;
      if (entry.rig.root.visible && distToMe <= 78) {
        entry.rig.update(dtSec, timeSec, entState, entry.smoothedSpeed, distToMe);
      }
    });

    const meState = state.players?.get(myId);
    if (meState && meState.alive && !meState.extracted) {
      this.audio.updateTerrorState(
        closestEntityDist,
        anyChasingClose,
        meState.hp / GAME_CONSTANTS.MAX_HP,
      );
    }

    for (const [id, entry] of this.entityRigs.entries()) {
      if (!activeEntities.has(id)) {
        // Inicia animação de agonia e desintegração em vez de sumir instantaneamente!
        this.audio.playEntityVocal(
          entry.kind,
          entry.rig.root.position.x,
          entry.rig.root.position.z,
          true,
        );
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
          : `loot:${item.catalogId || ''}:${item.spriteType || ''}`;
      let tracked = this.worldItemRigs.get(id);
      if (!tracked || tracked.visualKey !== visualKey) {
        if (tracked) {
          this.scene.remove(tracked.rig.root);
        }
        const rarity: Rarity =
          item.kind === 'weapon'
            ? ((item.weaponRarity || 'common') as Rarity)
            : entry?.rarity ?? 'common';
        const rig = createWorldPickupRig(
          item.kind,
          item.catalogId,
          rarity,
          item.kind === 'weapon' ? ((item.weaponId || 'rifle') as WeaponId) : undefined,
          item.isSprite ? item.spriteType : undefined,
        );
        rig.root.position.set(item.x, 0, item.z);
        this.scene.add(rig.root);
        tracked = { rig, visualKey };
        this.worldItemRigs.set(id, tracked);
      }
      const itemDist = Math.hypot(item.x - this.controller.x, item.z - this.controller.z);
      tracked.rig.root.visible = itemDist <= viewDist;
      if (itemDist <= 28) {
        tracked.rig.update(dtSec, timeSec);
      }

      if (item.isSprite) {
        if (itemDist < 13 && (!closestWorldSprite || itemDist < closestWorldSprite.dist)) {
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

    const stormCenter = getStormCenter();
    const stormDistance = Math.max(
      0,
      Math.hypot(this.controller.x - stormCenter.x, this.controller.z - stormCenter.z) - state.stormRadius,
    );

    const equippedW = WEAPONS[(me.weaponId as WeaponId) || 'pistol'];
    useGameStore.getState().updateHud({
      hp: Math.round(me.hp),
      shield: Math.round(me.shield),
      stamina: Math.round(me.stamina),
      weaponId: (me.weaponId || 'pistol') as WeaponId,
      weaponRarity: (me.weaponRarity || 'common') as Rarity,
      ammo: this.currentAmmo,
      maxAmmo: equippedW.magSize,
      reloading: this.reloadUntil > 0,
      crosshairBloom: this.crosshairBloom,
      currentZone,
      inStorm: stormDistance > 0,
      stormDistance: Math.ceil(stormDistance),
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
    this.audio.playFlashlightToggle(false);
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
    this.triggerWeaponReload(wDef.reloadMs, performance.now());
  }

  disconnect(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    void this.room?.leave();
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
