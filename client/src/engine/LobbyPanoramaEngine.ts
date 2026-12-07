import * as THREE from 'three';
import {
  generateBackroomsMap,
  gridToWorld,
  ZONE_ARCHITECTURE,
  type BackroomsMap,
  type BackroomsZone,
} from '@spritebreach/shared';
import { BackroomsBuilder } from './BackroomsBuilder.js';
import { ZONE_LIGHT_PRESETS } from './CombatFx.js';
import { PS1Renderer } from './PS1Renderer.js';

export interface PanoramaShotInfo {
  zone: BackroomsZone;
  code: string;
  name: string;
  camNumber: number;
}

interface CameraShot extends PanoramaShotInfo {
  x: number;
  y: number;
  z: number;
  baseYaw: number;
  driftX: number;
  driftZ: number;
}

const FEATURED_ZONES: Array<{ zone: BackroomsZone; code: string; name: string }> = [
  { zone: 0, code: 'NÍVEL 0', name: 'O Lobby' },
  { zone: 3, code: 'NÍVEL 37', name: 'Poolrooms' },
  { zone: 4, code: 'NÍVEL FUN', name: 'Diversão =)' },
  { zone: 2, code: 'NÍVEL 974', name: 'A Casa do Kitty' },
  { zone: 7, code: 'NÍVEL 3999', name: 'O Verdadeiro Fim' },
  { zone: 6, code: 'NÍVEL 94', name: 'Animação' },
  { zone: 10, code: 'NÍVEL 5', name: 'Hotel do Terror' },
];

const SHOT_DURATION_SEC = 7.5;

/** Encontra a célula aberta com maior linha de visão livre dentro de uma zona para enquadramento cinematográfico. */
function findBestZoneShot(
  map: BackroomsMap,
  info: { zone: BackroomsZone; code: string; name: string },
  camNumber: number,
): CameraShot | null {
  const { size, walls, zones, cellSize } = map;
  const dirs: Array<[number, number, number]> = [
    [1, 0, -Math.PI / 2],
    [-1, 0, Math.PI / 2],
    [0, 1, Math.PI],
    [0, -1, 0],
  ];

  let bestScore = -1;
  let bestGx = 0;
  let bestGz = 0;
  let bestYaw = 0;
  let bestDx = 0;
  let bestDz = 0;

  for (let gz = 4; gz < size - 4; gz += 2) {
    for (let gx = 4; gx < size - 4; gx += 2) {
      const idx = gz * size + gx;
      if (walls[idx] !== 0 || zones[idx] !== info.zone) continue;

      // Garante espaço ao redor para a câmera nunca encostar numa parede
      let openNeighbors = 0;
      for (const [dx, dz] of dirs) {
        if (walls[(gz + dz) * size + (gx + dx)] === 0) openNeighbors++;
      }
      if (openNeighbors < 3) continue;

      for (const [dx, dz, yaw] of dirs) {
        let dist = 0;
        let sameZone = 0;
        for (let step = 1; step <= 14; step++) {
          const nx = gx + dx * step;
          const nz = gz + dz * step;
          if (nx < 2 || nz < 2 || nx >= size - 2 || nz >= size - 2) break;
          const nIdx = nz * size + nx;
          if (walls[nIdx] !== 0) break;
          dist++;
          if (zones[nIdx] === info.zone) sameZone++;
        }
        const score = sameZone * 2 + dist + openNeighbors * 1.5;
        if (score > bestScore) {
          bestScore = score;
          bestGx = gx;
          bestGz = gz;
          bestYaw = yaw;
          bestDx = dx;
          bestDz = dz;
        }
      }
    }
  }

  if (bestScore < 0) return null;
  const world = gridToWorld(bestGx, bestGz, cellSize);
  const arch = ZONE_ARCHITECTURE[info.zone];
  const camY = Math.min(arch.wallHeight * 0.56, info.zone === 6 ? 2.45 : 2.05);
  return {
    ...info,
    camNumber,
    x: world.x,
    y: camY,
    z: world.z,
    baseYaw: bestYaw,
    driftX: bestDx * 1.6,
    driftZ: bestDz * 1.6,
  };
}

/**
 * Panorama 3D vivo das Backrooms para o fundo do menu inicial:
 * percorre diversas áreas icônicas reais do mapa com a iluminação e estética PS1 do jogo,
 * zero PointLight dinâmico e liberação total de VRAM ao iniciar uma raid.
 */
export class LobbyPanoramaEngine {
  private ps1: PS1Renderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(64, window.innerWidth / window.innerHeight, 0.12, 120);
  private hemiLight = new THREE.HemisphereLight(0xfff4cc, 0x3b3422, 1.35);
  private dirLight = new THREE.DirectionalLight(0xfff2d0, 0.85);
  private fillLight = new THREE.DirectionalLight(0xcbd5e1, 0.35);
  private builder: BackroomsBuilder;
  private shots: CameraShot[] = [];
  private currentShotIdx = 0;
  private shotElapsed = 0;
  private totalElapsed = 0;
  private lastNow = performance.now();
  private rafId = 0;
  private disposed = false;

  private skyColor = new THREE.Color(0xfff4cc);
  private groundColor = new THREE.Color(0x3b3422);

  constructor(
    container: HTMLElement,
    ps1Scale: number,
    ps1VertexSnap: boolean,
    private onShotChange?: (shot: PanoramaShotInfo, fadeOpacity: number) => void,
  ) {
    this.ps1 = new PS1Renderer(container);
    this.ps1.setConfig(ps1Scale, ps1VertexSnap);

    this.scene.fog = new THREE.FogExp2(0x2e2814, 0.045);
    this.scene.background = new THREE.Color(0x2e2814);
    this.dirLight.position.set(16, 32, 14);
    this.fillLight.position.set(-16, 18, -14);
    this.scene.add(this.hemiLight, this.dirLight, this.fillLight);

    const map = generateBackroomsMap(90210);
    this.builder = new BackroomsBuilder();
    this.builder.build(map);
    this.scene.add(this.builder.group);

    let camNum = 1;
    for (const z of FEATURED_ZONES) {
      const shot = findBestZoneShot(map, z, camNum);
      if (shot) {
        this.shots.push(shot);
        camNum++;
      }
    }

    this.applyShotLighting(0);
    window.addEventListener('resize', this.handleResize);
    this.lastNow = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  applyVideoSettings(scale: number, vertexSnap: boolean): void {
    this.ps1.setConfig(scale, vertexSnap);
  }

  nextShot(): void {
    if (this.shots.length <= 1) return;
    this.currentShotIdx = (this.currentShotIdx + 1) % this.shots.length;
    this.shotElapsed = 0;
    this.applyShotLighting(this.currentShotIdx);
  }

  private applyShotLighting(idx: number): void {
    const shot = this.shots[idx];
    if (!shot) return;
    const lp = ZONE_LIGHT_PRESETS[shot.zone] ?? ZONE_LIGHT_PRESETS[0];
    this.skyColor.setHex(lp.sky);
    this.groundColor.setHex(lp.ground);
    this.hemiLight.color.copy(this.skyColor);
    this.hemiLight.groundColor.copy(this.groundColor);
    this.hemiLight.intensity = lp.hemi * 1.15;
    this.dirLight.color.copy(this.skyColor);
    this.dirLight.intensity = lp.dir * 1.15;
    // Aplica imediatamente a atmosfera/neblina da nova zona sem atraso de lerp
    for (let k = 0; k < 24; k++) {
      this.ps1.updateZoneAtmosphere(this.scene, shot.zone, false, this.totalElapsed);
    }
    this.onShotChange?.(shot, 1);
  }

  private handleResize = (): void => {
    this.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
    this.camera.updateProjectionMatrix();
    this.ps1.resize();
  };

  private loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dtSec = Math.min(0.05, Math.max(0.001, (now - this.lastNow) / 1000));
    this.lastNow = now;
    this.totalElapsed += dtSec;
    this.shotElapsed += dtSec;

    if (this.shots.length > 0) {
      if (this.shotElapsed >= SHOT_DURATION_SEC) {
        this.shotElapsed = 0;
        this.currentShotIdx = (this.currentShotIdx + 1) % this.shots.length;
        this.applyShotLighting(this.currentShotIdx);
      }

      const shot = this.shots[this.currentShotIdx];
      const u = this.shotElapsed / SHOT_DURATION_SEC;
      const panAngle = Math.sin((u - 0.5) * Math.PI) * 0.38;
      const bobY = Math.sin(this.totalElapsed * 0.75) * 0.06;

      this.camera.position.set(
        shot.x + shot.driftX * u,
        shot.y + bobY,
        shot.z + shot.driftZ * u,
      );
      this.camera.rotation.order = 'YXZ';
      this.camera.rotation.set(-0.04 + Math.cos(this.totalElapsed * 0.5) * 0.025, shot.baseYaw + panAngle, 0);

      // Crossfade suave nas bordas de cada tomada (0.65s entrada / 0.65s saída)
      const fadeIn = Math.min(1, this.shotElapsed / 0.65);
      const fadeOut = Math.min(1, (SHOT_DURATION_SEC - this.shotElapsed) / 0.65);
      const fadeBlack = 1 - Math.min(fadeIn, fadeOut);
      this.onShotChange?.(shot, fadeBlack);
    }

    if (this.shots.length > 0) {
      this.ps1.updateZoneAtmosphere(this.scene, this.shots[this.currentShotIdx].zone, false, this.totalElapsed);
    }
    this.builder.update(this.totalElapsed);
    this.ps1.renderPSX(this.scene, this.camera, this.totalElapsed);
  };

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.scene.remove(this.builder.group);
    this.builder.dispose();
    this.ps1.dispose();
  }
}
