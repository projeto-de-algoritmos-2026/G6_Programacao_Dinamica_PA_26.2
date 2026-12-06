import * as THREE from 'three';
import {
  GAME_CONSTANTS,
  mulberry32,
  ZONE_ARCHITECTURE,
  type BackroomsMap,
  type BackroomsZone,
} from '@spritebreach/shared';
import { applyPS1Material } from './PS1Renderer.js';
import { createBackroomsTextures } from './TextureFactory.js';
import { ZoneDecorBuilder, type WalkableCell } from './ZoneDecorBuilder.js';

export interface ExtractionBeaconVisual {
  id: string;
  group: THREE.Group;
  ring: THREE.Mesh;
  beaconLight: THREE.Mesh;
}

interface QuadBatch {
  positions: number[];
  normals: number[];
  uvs: number[];
  colors: number[];
  indices: number[];
}

function createBatch(): QuadBatch {
  return { positions: [], normals: [], uvs: [], colors: [], indices: [] };
}

function pushQuadWithAO(
  batch: QuadBatch,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  normal: [number, number, number],
  uvScaleY = 1,
  ao: [number, number, number, number] = [1, 1, 1, 1],
): void {
  const baseVert = batch.positions.length / 3;
  const pts = [p0, p1, p2, p3];
  const uvs: Array<[number, number]> = [
    [0, 0],
    [1, 0],
    [1, uvScaleY],
    [0, uvScaleY],
  ];

  for (let i = 0; i < 4; i++) {
    batch.positions.push(pts[i][0], pts[i][1], pts[i][2]);
    batch.normals.push(normal[0], normal[1], normal[2]);
    batch.uvs.push(uvs[i][0], uvs[i][1]);
    const c = ao[i];
    batch.colors.push(c, c, c);
  }

  batch.indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
}

function batchToGeometry(batch: QuadBatch): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(batch.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(batch.colors, 3));
  geo.setIndex(batch.indices);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/**
 * A geometria do labirinto é agrupada em blocos de CHUNK_CELLS × CHUNK_CELLS
 * células (uma malha por material por bloco), cada um com bounding sphere
 * própria. Com uma malha por zona, a do Level 0 (o anel externo) envolvia o
 * mapa inteiro e nunca era descartada pelo frustum culling.
 *
 * 16 células = 64 m: blocos menores cortariam mais triângulos, mas
 * aumentariam demais o número de draw calls.
 */
export const CHUNK_CELLS = 16;

type BatchKind = 'wall' | 'floor' | 'ceiling';

export class BackroomsBuilder {
  public readonly group = new THREE.Group();
  public readonly extractionVisuals = new Map<string, ExtractionBeaconVisual>();

  private decor = new ZoneDecorBuilder();

  build(map: BackroomsMap): void {
    const textures = createBackroomsTextures();
    const cs = map.cellSize;
    const baseWallH = GAME_CONSTANTS.WALL_HEIGHT;
    const size = map.size;
    const rng = mulberry32(map.seed ^ 0x51a7c3);

    const isSolid = (gx: number, gz: number): boolean => {
      if (gx < 0 || gz < 0 || gx >= size || gz >= size) return true;
      return map.walls[gz * size + gx] === 1;
    };

    const getNeighborZone = (gx: number, gz: number, fallback: BackroomsZone): BackroomsZone => {
      if (gx < 0 || gz < 0 || gx >= size || gz >= size) return fallback;
      return map.zones[gz * size + gx] as BackroomsZone;
    };

    // chave: tipo|zona|blocoX|blocoZ
    const batches = new Map<string, { kind: BatchKind; zone: BackroomsZone; batch: QuadBatch }>();
    const batchFor = (kind: BatchKind, zone: BackroomsZone, gx: number, gz: number): QuadBatch => {
      const key = `${kind}|${zone}|${Math.floor(gx / CHUNK_CELLS)}|${Math.floor(gz / CHUNK_CELLS)}`;
      let entry = batches.get(key);
      if (!entry) {
        entry = { kind, zone, batch: createBatch() };
        batches.set(key, entry);
      }
      return entry.batch;
    };
    const zoneWalkableCells: Record<BackroomsZone, WalkableCell[]> = {
      0: [],
      1: [],
      2: [],
      3: [],
      4: [],
      5: [],
      6: [],
      7: [],
      8: [],
    };

    const emitWallFace = (
      batch: QuadBatch,
      dir: 'N' | 'S' | 'W' | 'E',
      x0: number,
      x1: number,
      z0: number,
      z1: number,
      yBot: number,
      yTop: number,
      ao: [number, number, number, number],
    ) => {
      const uvY = Math.max(0.25, (yTop - yBot) / baseWallH);
      if (dir === 'N') {
        pushQuadWithAO(batch, [x0, yBot, z0], [x1, yBot, z0], [x1, yTop, z0], [x0, yTop, z0], [0, 0, 1], uvY, ao);
      } else if (dir === 'S') {
        pushQuadWithAO(batch, [x1, yBot, z1], [x0, yBot, z1], [x0, yTop, z1], [x1, yTop, z1], [0, 0, -1], uvY, ao);
      } else if (dir === 'W') {
        pushQuadWithAO(batch, [x0, yBot, z1], [x0, yBot, z0], [x0, yTop, z0], [x0, yTop, z1], [1, 0, 0], uvY, ao);
      } else {
        pushQuadWithAO(batch, [x1, yBot, z0], [x1, yBot, z1], [x1, yTop, z1], [x1, yTop, z0], [-1, 0, 0], uvY, ao);
      }
    };

    for (let gz = 0; gz < size; gz++) {
      for (let gx = 0; gx < size; gx++) {
        const i = gz * size + gx;
        if (map.walls[i] === 1) continue;

        const zone = map.zones[i] as BackroomsZone;
        const wallBatch = batchFor('wall', zone, gx, gz);
        const arch = ZONE_ARCHITECTURE[zone];
        const hWall = arch.wallHeight;
        const x0 = gx * cs;
        const x1 = x0 + cs;
        const z0 = gz * cs;
        const z1 = z0 + cs;

        zoneWalkableCells[zone].push({ gx, gz, wx: x0 + cs * 0.5, wz: z0 + cs * 0.5 });

        // Piso (+Y) com Ambient Occlusion assado por vértice
        const nW = isSolid(gx - 1, gz) ? 1 : 0;
        const nE = isSolid(gx + 1, gz) ? 1 : 0;
        const nN = isSolid(gx, gz - 1) ? 1 : 0;
        const nS = isSolid(gx, gz + 1) ? 1 : 0;
        const cornerAO = (a: number, b: number) => (a + b >= 2 ? 0.64 : a + b === 1 ? 0.8 : 1.0);
        pushQuadWithAO(
          batchFor('floor', zone, gx, gz),
          [x0, 0, z1],
          [x1, 0, z1],
          [x1, 0, z0],
          [x0, 0, z0],
          [0, 1, 0],
          1,
          [cornerAO(nW, nS), cornerAO(nE, nS), cornerAO(nE, nN), cornerAO(nW, nN)],
        );

        // Teto (-Y) por zona (Level 94 campo de trigo e Level 188 pátio têm céu aberto!)
        if (!arch.openSky) {
          pushQuadWithAO(
            batchFor('ceiling', zone, gx, gz),
            [x0, hWall, z0],
            [x1, hWall, z0],
            [x1, hWall, z1],
            [x0, hWall, z1],
            [0, -1, 0],
            1,
            [0.94, 0.94, 0.94, 0.94],
          );
        }

        const topAO = arch.openSky ? 1.0 : 0.84;
        const wallAO: [number, number, number, number] = [0.66, 0.66, topAO, topAO];
        const fasciaAO: [number, number, number, number] = [0.82, 0.82, topAO, topAO];

        const neighbors: Array<{ dir: 'N' | 'S' | 'W' | 'E'; nx: number; nz: number; solid: boolean }> = [
          { dir: 'N', nx: gx, nz: gz - 1, solid: Boolean(nN) },
          { dir: 'S', nx: gx, nz: gz + 1, solid: Boolean(nS) },
          { dir: 'W', nx: gx - 1, nz: gz, solid: Boolean(nW) },
          { dir: 'E', nx: gx + 1, nz: gz, solid: Boolean(nE) },
        ];

        for (const nb of neighbors) {
          if (nb.solid) {
            emitWallFace(wallBatch, nb.dir, x0, x1, z0, z1, 0, hWall, wallAO);
          } else {
            // Se a célula vizinha tem teto mais baixo (ex.: transição Dead Mall 7.7m -> Lobby 3.6m
            // ou Campo/Pátio aberto -> corredor fechado), emite a fachada superior sobre a abertura!
            const nbZone = getNeighborZone(nb.nx, nb.nz, zone);
            const nbArch = ZONE_ARCHITECTURE[nbZone];
            if (!nbArch.openSky && (arch.openSky || hWall > nbArch.wallHeight + 0.05)) {
              const fasciaTop = arch.openSky ? Math.max(hWall, nbArch.wallHeight + 1.8) : hWall;
              emitWallFace(
                wallBatch,
                nb.dir,
                x0,
                x1,
                z0,
                z1,
                nbArch.wallHeight,
                fasciaTop,
                fasciaAO,
              );
            }
          }
        }
      }
    }

    const wallMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level0Wall, vertexColors: true })),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.mallWall,
          vertexColors: true,
          emissive: 0x262b30,
          emissiveIntensity: 0.28,
        }),
      ),
      2: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level2Wall, vertexColors: true })),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.poolWall,
          vertexColors: true,
          emissive: 0x1e4c56,
          emissiveIntensity: 0.28,
        }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.levelFunWall,
          vertexColors: true,
          emissive: 0x261522,
          emissiveIntensity: 0.22,
        }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.levelRunWall,
          vertexColors: true,
          emissive: 0x420608,
          emissiveIntensity: 0.34,
        }),
      ),
      6: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level94Wall,
          vertexColors: true,
          emissive: 0x353c38,
          emissiveIntensity: 0.32,
        }),
      ),
      7: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level6Wall,
          vertexColors: true,
          emissive: 0x160304,
          emissiveIntensity: 0.14,
        }),
      ),
      8: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level188Wall,
          vertexColors: true,
          emissive: 0x2e2e29,
          emissiveIntensity: 0.28,
        }),
      ),
    };

    const floorMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level0Floor, vertexColors: true })),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.mallFloor,
          vertexColors: true,
          emissive: 0x242c33,
          emissiveIntensity: 0.24,
        }),
      ),
      2: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.level2Wall, color: 0x574133, vertexColors: true }),
      ),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.poolWall,
          color: 0x76d9e6,
          vertexColors: true,
          emissive: 0x184c59,
          emissiveIntensity: 0.25,
        }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.level0Floor, color: 0xe3b1c2, vertexColors: true }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.levelRunWall, color: 0x5a1518, vertexColors: true }),
      ),
      6: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level0Floor,
          color: 0x7d7448,
          vertexColors: true,
          emissive: 0x262416,
          emissiveIntensity: 0.24,
        }),
      ),
      7: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.level6Wall, color: 0x1a1415, vertexColors: true }),
      ),
      8: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level1Wall,
          color: 0xaba89e,
          vertexColors: true,
          emissive: 0x262622,
          emissiveIntensity: 0.24,
        }),
      ),
    };

    const ceilingMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level0Ceiling,
          vertexColors: true,
          emissive: 0x45402d,
          emissiveIntensity: 0.48,
        }),
      ),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({
          color: 0xdbeaf2,
          vertexColors: true,
          emissive: 0x7ca2b8,
          emissiveIntensity: 0.65,
        }),
      ),
      2: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level2Wall,
          color: 0x382a22,
          vertexColors: true,
          emissive: 0x0f0a07,
          emissiveIntensity: 0.15,
        }),
      ),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.poolWall,
          color: 0xdff8fc,
          vertexColors: true,
          emissive: 0x62b4c4,
          emissiveIntensity: 0.6,
        }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level0Ceiling,
          color: 0xf5dbe8,
          vertexColors: true,
          emissive: 0x4a2f3e,
          emissiveIntensity: 0.45,
        }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level0Ceiling,
          color: 0x4a171a,
          vertexColors: true,
          emissive: 0x3b070a,
          emissiveIntensity: 0.35,
        }),
      ),
      6: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xcbd5d0 })),
      7: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.level6Wall,
          color: 0x0e0a0b,
          vertexColors: true,
          emissive: 0x050202,
          emissiveIntensity: 0.05,
        }),
      ),
      8: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xcbd0c8 })),
    };

    for (const { kind, zone, batch } of batches.values()) {
      if (batch.indices.length === 0) continue;
      const material = kind === 'wall' ? wallMats[zone] : kind === 'floor' ? floorMats[zone] : ceilingMats[zone];
      const mesh = new THREE.Mesh(batchToGeometry(batch), material);
      mesh.frustumCulled = true;
      // o labirinto é estático: a matriz é calculada uma vez só
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      this.group.add(mesh);
    }

    // Estruturas e decorações instanciadas por zona (SRP -> ZoneDecorBuilder)
    this.decor.buildAll(this.group, map, zoneWalkableCells, rng);

    // Portais / Elevadores de Extração
    const exitMat = applyPS1Material(
      new THREE.MeshBasicMaterial({ map: textures.exitDoor, side: THREE.DoubleSide }),
    );
    const extFrameGeo = new THREE.BoxGeometry(1.9, 2.8, 0.28);
    const extArchGeo = new THREE.TorusGeometry(1.35, 0.08, 6, 16, Math.PI);
    const extArchMat = new THREE.MeshBasicMaterial({ color: 0x34d399 });
    const extRingGeo = new THREE.RingGeometry(2.55, 2.95, 20);
    const extRingMat = new THREE.MeshBasicMaterial({
      color: 0x10b981,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    });
    const extBeaconGeo = new THREE.OctahedronGeometry(0.32, 0);

    for (const ext of map.extractions) {
      const g = new THREE.Group();
      g.position.set(ext.x, 0, ext.z);

      const frame = new THREE.Mesh(extFrameGeo, exitMat);
      frame.position.y = 1.4;
      g.add(frame);

      const arch = new THREE.Mesh(extArchGeo, extArchMat);
      arch.position.set(0, 1.55, 0);
      g.add(arch);

      const ring = new THREE.Mesh(extRingGeo, extRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      g.add(ring);

      const beaconLight = new THREE.Mesh(
        extBeaconGeo,
        new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      );
      beaconLight.position.y = 3.15;
      g.add(beaconLight);

      this.group.add(g);
      this.extractionVisuals.set(ext.id, { id: ext.id, group: g, ring, beaconLight });
    }

    // Frustum culling com bounding sphere exato em cada InstancedMesh decorativo!
    this.group.traverse((obj) => {
      if ((obj as THREE.InstancedMesh).isInstancedMesh) {
        const im = obj as THREE.InstancedMesh;
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere();
        im.frustumCulled = true;
      }
    });
  }

  dispose(): void {
    const disposedGeos = new Set<THREE.BufferGeometry>();
    const disposedMats = new Set<THREE.Material>();
    this.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        mesh.geometry.dispose();
        disposedGeos.add(mesh.geometry);
      }
      if (mesh.material) {
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (!disposedMats.has(m)) {
            m.dispose();
            disposedMats.add(m);
          }
        }
      }
    });
    this.group.clear();
    this.extractionVisuals.clear();
  }

  update(timeSec: number): void {
    this.decor.update(timeSec);
  }
}
