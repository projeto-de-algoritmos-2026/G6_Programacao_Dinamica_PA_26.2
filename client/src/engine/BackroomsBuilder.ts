import * as THREE from 'three';
import { GAME_CONSTANTS, type BackroomsMap, type BackroomsZone } from '@spritebreach/shared';
import { applyPS1Material } from './PS1Renderer.js';
import { createBackroomsTextures } from './TextureFactory.js';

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
  indices: number[];
}

function createBatch(): QuadBatch {
  return { positions: [], normals: [], uvs: [], indices: [] };
}

function pushSubdividedQuad(
  batch: QuadBatch,
  p0: [number, number, number],
  p1: [number, number, number],
  p2: [number, number, number],
  p3: [number, number, number],
  normal: [number, number, number],
  subX = 2,
  subY = 2,
): void {
  const baseVert = batch.positions.length / 3;

  for (let iy = 0; iy <= subY; iy++) {
    const v = iy / subY;
    for (let ix = 0; ix <= subX; ix++) {
      const u = ix / subX;
      const bx = p0[0] + (p1[0] - p0[0]) * u;
      const by = p0[1] + (p1[1] - p0[1]) * u;
      const bz = p0[2] + (p1[2] - p0[2]) * u;

      const tx = p3[0] + (p2[0] - p3[0]) * u;
      const ty = p3[1] + (p2[1] - p3[1]) * u;
      const tz = p3[2] + (p2[2] - p3[2]) * u;

      batch.positions.push(bx + (tx - bx) * v, by + (ty - by) * v, bz + (tz - bz) * v);
      batch.normals.push(normal[0], normal[1], normal[2]);
      batch.uvs.push(u, v);
    }
  }

  const stride = subX + 1;
  for (let iy = 0; iy < subY; iy++) {
    for (let ix = 0; ix < subX; ix++) {
      const a = baseVert + iy * stride + ix;
      const b = a + 1;
      const c = a + stride + 1;
      const d = a + stride;
      batch.indices.push(a, b, c, a, c, d);
    }
  }
}

function batchToGeometry(batch: QuadBatch): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(batch.positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(batch.normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(batch.uvs, 2));
  geo.setIndex(batch.indices);
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

const ALL_ZONES: BackroomsZone[] = [0, 1, 2, 3, 4, 5];

export class BackroomsBuilder {
  public readonly group = new THREE.Group();
  public readonly extractionVisuals = new Map<string, ExtractionBeaconVisual>();

  build(map: BackroomsMap): void {
    const textures = createBackroomsTextures();
    const cs = map.cellSize;
    const wallH = GAME_CONSTANTS.WALL_HEIGHT;
    const size = map.size;

    const isSolid = (gx: number, gz: number): boolean => {
      if (gx < 0 || gz < 0 || gx >= size || gz >= size) return true;
      return map.walls[gz * size + gx] === 1;
    };

    const wallBatches: Record<BackroomsZone, QuadBatch> = {
      0: createBatch(),
      1: createBatch(),
      2: createBatch(),
      3: createBatch(),
      4: createBatch(),
      5: createBatch(),
    };
    const floorBatches: Record<BackroomsZone, QuadBatch> = {
      0: createBatch(),
      1: createBatch(),
      2: createBatch(),
      3: createBatch(),
      4: createBatch(),
      5: createBatch(),
    };
    const ceilingBatch = createBatch();

    for (let gz = 0; gz < size; gz++) {
      for (let gx = 0; gx < size; gx++) {
        const i = gz * size + gx;
        if (map.walls[i] === 1) continue;

        const zone = map.zones[i] as BackroomsZone;
        const x0 = gx * cs;
        const x1 = x0 + cs;
        const z0 = gz * cs;
        const z1 = z0 + cs;

        // Piso (+Y)
        pushSubdividedQuad(
          floorBatches[zone],
          [x0, 0, z1],
          [x1, 0, z1],
          [x1, 0, z0],
          [x0, 0, z0],
          [0, 1, 0],
        );

        // Teto (-Y)
        pushSubdividedQuad(
          ceilingBatch,
          [x0, wallH, z0],
          [x1, wallH, z0],
          [x1, wallH, z1],
          [x0, wallH, z1],
          [0, -1, 0],
        );

        if (isSolid(gx, gz - 1)) {
          pushSubdividedQuad(
            wallBatches[zone],
            [x0, 0, z0],
            [x1, 0, z0],
            [x1, wallH, z0],
            [x0, wallH, z0],
            [0, 0, 1],
          );
        }
        if (isSolid(gx, gz + 1)) {
          pushSubdividedQuad(
            wallBatches[zone],
            [x1, 0, z1],
            [x0, 0, z1],
            [x0, wallH, z1],
            [x1, wallH, z1],
            [0, 0, -1],
          );
        }
        if (isSolid(gx - 1, gz)) {
          pushSubdividedQuad(
            wallBatches[zone],
            [x0, 0, z1],
            [x0, 0, z0],
            [x0, wallH, z0],
            [x0, wallH, z1],
            [1, 0, 0],
          );
        }
        if (isSolid(gx + 1, gz)) {
          pushSubdividedQuad(
            wallBatches[zone],
            [x1, 0, z0],
            [x1, 0, z1],
            [x1, wallH, z1],
            [x1, wallH, z0],
            [-1, 0, 0],
          );
        }
      }
    }

    const wallMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level0Wall })),
      1: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level1Wall })),
      2: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level2Wall })),
      3: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.poolWall })),
      4: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.levelFunWall })),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.levelRunWall,
          emissive: 0x3b0507,
          emissiveIntensity: 0.35,
        }),
      ),
    };

    const floorMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.level0Floor })),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.level1Wall, color: 0x5c626a }),
      ),
      2: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.level2Wall, color: 0x6b5040 }),
      ),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.poolWall, color: 0x5dc6d4 }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.level0Floor, color: 0xd9a7b8 }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({ map: textures.levelRunWall, color: 0x5e181b }),
      ),
    };

    const ceilingMat = applyPS1Material(
      new THREE.MeshLambertMaterial({
        map: textures.level0Ceiling,
        emissive: 0x3f3c2c,
        emissiveIntensity: 0.45,
      }),
    );

    ALL_ZONES.forEach((z) => {
      if (wallBatches[z].indices.length > 0) {
        const mesh = new THREE.Mesh(batchToGeometry(wallBatches[z]), wallMats[z]);
        mesh.frustumCulled = false;
        this.group.add(mesh);
      }
      if (floorBatches[z].indices.length > 0) {
        const mesh = new THREE.Mesh(batchToGeometry(floorBatches[z]), floorMats[z]);
        mesh.frustumCulled = false;
        this.group.add(mesh);
      }
    });

    if (ceilingBatch.indices.length > 0) {
      const ceilMesh = new THREE.Mesh(batchToGeometry(ceilingBatch), ceilingMat);
      ceilMesh.frustumCulled = false;
      this.group.add(ceilMesh);
    }

    // Portais / Elevadores de Extração
    const exitMat = applyPS1Material(
      new THREE.MeshBasicMaterial({ map: textures.exitDoor, side: THREE.DoubleSide }),
    );

    for (const ext of map.extractions) {
      const g = new THREE.Group();
      g.position.set(ext.x, 0, ext.z);

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.8, 0.28), exitMat);
      frame.position.y = 1.4;
      g.add(frame);

      const arch = new THREE.Mesh(
        new THREE.TorusGeometry(1.35, 0.08, 6, 16, Math.PI),
        new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      );
      arch.position.set(0, 1.55, 0);
      g.add(arch);

      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.55, 2.95, 20),
        new THREE.MeshBasicMaterial({
          color: 0x10b981,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.04;
      g.add(ring);

      const beaconLight = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: 0x34d399 }),
      );
      beaconLight.position.y = 3.15;
      g.add(beaconLight);

      this.group.add(g);
      this.extractionVisuals.set(ext.id, { id: ext.id, group: g, ring, beaconLight });
    }
  }
}
