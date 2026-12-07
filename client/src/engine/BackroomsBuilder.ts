import * as THREE from 'three';
import {
  ALL_ZONES,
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
  uvYStart = 0,
): void {
  const baseVert = batch.positions.length / 3;
  const pts = [p0, p1, p2, p3];
  const uvs: Array<[number, number]> = [
    [0, uvYStart],
    [1, uvYStart],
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

/**
 * Modo de mapeamento vertical (V) das paredes por zona:
 * - 'single': parede arquitetural de pé-direito único (V=0 no chão, V=1 no teto; fáscias usam faixa superior limpa).
 * - 'tiled': parede modular/multi-andar 100% periódica em Y com número exato de repetições (sem cortar janelas/azulejos).
 */
const ZONE_WALL_UV: Record<BackroomsZone, { mode: 'single' | 'tiled'; repeatsY: number }> = {
  0: { mode: 'single', repeatsY: 1 },    // Level 0: rodapé + papel de parede amarelo até o teto
  1: { mode: 'tiled', repeatsY: 1.5 },   // Level 1: blocos de concreto de galpão (5.04m)
  2: { mode: 'single', repeatsY: 1 },    // Level 974: lambril branco + papel de parede pastel
  3: { mode: 'tiled', repeatsY: 1.5 },   // Level 37: azulejos quadrados 16x16 (24 fiadas exatas em 6.3m)
  4: { mode: 'single', repeatsY: 1 },    // Level Fun: rodapé + faixa festiva + parede limpa
  5: { mode: 'single', repeatsY: 1 },    // Level !: azulejo hospitalar inferior + bate-maca vermelho + gesso
  6: { mode: 'single', repeatsY: 1 },    // Level 94: fachada completa de casa suburbana surreal (5.94m)
  7: { mode: 'tiled', repeatsY: 1.5 },   // Level 3999: vidraça espacial 2x2 (3 módulos exatos em 4.86m)
  8: { mode: 'tiled', repeatsY: 3 },     // Level 188: exatamente 3 andares de janelas em 10.44m
  9: { mode: 'single', repeatsY: 1 },    // Level 4: drywall corporativo + rodapé vinílico
  10: { mode: 'single', repeatsY: 1 },   // Level 5: boiserie mogno + damasco bordô + sancas
  11: { mode: 'tiled', repeatsY: 3 },    // Level 11: exatamente 3 andares de arranha-céu em 9.54m
  12: { mode: 'tiled', repeatsY: 2 },    // Level 7: muralha oceânica de concreto úmido (2 repetições exatas)
  13: { mode: 'single', repeatsY: 1 },   // The End: estante completa de biblioteca do piso ao teto
  14: { mode: 'single', repeatsY: 1 },   // Level 9: fachada completa de casa suburbana noturna
  15: { mode: 'single', repeatsY: 1 },   // Level 33: vitrine nostálgica de shopping dos anos 80
  16: { mode: 'single', repeatsY: 1 },   // Level 150: parede de vidro e ferro forjado da estufa solar
};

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

function makeZoneRecord<T>(factory: (z: BackroomsZone) => T): Record<BackroomsZone, T> {
  const rec = {} as Record<BackroomsZone, T>;
  for (const z of ALL_ZONES) rec[z] = factory(z);
  return rec;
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
  private ceilingMats = new Map<BackroomsZone, { mat: THREE.MeshLambertMaterial; baseEmissive: number }>();
  private lastDimZone: BackroomsZone | null = null;

  build(map: BackroomsMap): void {
    const textures = createBackroomsTextures();
    const cs = map.cellSize;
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
    const zoneWalkableCells = makeZoneRecord<WalkableCell[]>(() => []);

    const emitWallFace = (
      batch: QuadBatch,
      zone: BackroomsZone,
      hWall: number,
      dir: 'N' | 'S' | 'W' | 'E',
      x0: number,
      x1: number,
      z0: number,
      z1: number,
      yBot: number,
      yTop: number,
      ao: [number, number, number, number],
    ) => {
      const uvCfg = ZONE_WALL_UV[zone];
      let vBot = 0;
      let vTop = uvCfg.repeatsY;
      if (yBot > 0.05) {
        if (uvCfg.mode === 'single') {
          // Fáscia acima de uma passagem mais baixa: usa apenas a faixa superior limpa da parede (sem rodapé flutuante!)
          vBot = 0.52;
          vTop = 0.96;
        } else {
          // Fáscia em parede modular/multi-andar: alinha perfeitamente com as fiadas da parede adjacente!
          vBot = (yBot / hWall) * uvCfg.repeatsY;
          vTop = (yTop / hWall) * uvCfg.repeatsY;
        }
      }
      if (dir === 'N') {
        pushQuadWithAO(batch, [x0, yBot, z0], [x1, yBot, z0], [x1, yTop, z0], [x0, yTop, z0], [0, 0, 1], vTop, ao, vBot);
      } else if (dir === 'S') {
        pushQuadWithAO(batch, [x1, yBot, z1], [x0, yBot, z1], [x0, yTop, z1], [x1, yTop, z1], [0, 0, -1], vTop, ao, vBot);
      } else if (dir === 'W') {
        pushQuadWithAO(batch, [x0, yBot, z1], [x0, yBot, z0], [x0, yTop, z0], [x0, yTop, z1], [1, 0, 0], vTop, ao, vBot);
      } else {
        pushQuadWithAO(batch, [x1, yBot, z0], [x1, yBot, z1], [x1, yTop, z1], [x1, yTop, z0], [-1, 0, 0], vTop, ao, vBot);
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
            emitWallFace(wallBatch, zone, hWall, nb.dir, x0, x1, z0, z1, 0, hWall, wallAO);
          } else {
            // Se a célula vizinha tem teto mais baixo (ex.: transição Dead Mall 7.7m -> Lobby 3.6m
            // ou Campo/Pátio aberto -> corredor fechado), emite a fachada superior sobre a abertura!
            const nbZone = getNeighborZone(nb.nx, nb.nz, zone);
            const nbArch = ZONE_ARCHITECTURE[nbZone];
            if (!nbArch.openSky && (arch.openSky || hWall > nbArch.wallHeight + 0.05)) {
              const fasciaTop = arch.openSky ? Math.max(hWall, nbArch.wallHeight + 1.8) : hWall;
              emitWallFace(
                wallBatch,
                zone,
                hWall,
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
      0: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.zones[0].wall, vertexColors: true })),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[1].wall,
          vertexColors: true,
          emissive: 0x1a2026,
          emissiveIntensity: 0.2,
        }),
      ),
      2: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[2].wall,
          vertexColors: true,
          emissive: 0x3b2434,
          emissiveIntensity: 0.24,
        }),
      ),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[3].wall,
          vertexColors: true,
          emissive: 0x385860,
          emissiveIntensity: 0.22,
        }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[4].wall,
          vertexColors: true,
          emissive: 0x241c20,
          emissiveIntensity: 0.2,
        }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[5].wall,
          vertexColors: true,
          emissive: 0x3a080a,
          emissiveIntensity: 0.28,
        }),
      ),
      6: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[6].wall,
          vertexColors: true,
          emissive: 0x2e2e26,
          emissiveIntensity: 0.24,
        }),
      ),
      7: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[7].wall,
          vertexColors: true,
          emissive: 0x18122b,
          emissiveIntensity: 0.34,
        }),
      ),
      8: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[8].wall,
          vertexColors: true,
          emissive: 0x2a2924,
          emissiveIntensity: 0.24,
        }),
      ),
      9: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[9].wall,
          vertexColors: true,
          emissive: 0x24282c,
          emissiveIntensity: 0.22,
        }),
      ),
      10: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[10].wall,
          vertexColors: true,
          emissive: 0x241014,
          emissiveIntensity: 0.22,
        }),
      ),
      11: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[11].wall,
          vertexColors: true,
          emissive: 0x222830,
          emissiveIntensity: 0.24,
        }),
      ),
      12: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[12].wall,
          vertexColors: true,
          emissive: 0x0a1c28,
          emissiveIntensity: 0.2,
        }),
      ),
      13: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[13].wall,
          vertexColors: true,
          emissive: 0x26221c,
          emissiveIntensity: 0.22,
        }),
      ),
      14: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[14].wall,
          vertexColors: true,
          emissive: 0x1a1e2e,
          emissiveIntensity: 0.26,
        }),
      ),
      15: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[15].wall,
          vertexColors: true,
          emissive: 0x2e2418,
          emissiveIntensity: 0.24,
        }),
      ),
      16: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[16].wall,
          vertexColors: true,
          emissive: 0x423a18,
          emissiveIntensity: 0.3,
        }),
      ),
    };

    const floorMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(new THREE.MeshLambertMaterial({ map: textures.zones[0].floor, vertexColors: true })),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[1].floor,
          vertexColors: true,
          emissive: 0x181c20,
          emissiveIntensity: 0.18,
        }),
      ),
      2: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[2].floor,
          vertexColors: true,
          emissive: 0x321c2c,
          emissiveIntensity: 0.22,
        }),
      ),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[3].floor,
          vertexColors: true,
          emissive: 0x184852,
          emissiveIntensity: 0.24,
        }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[4].floor,
          vertexColors: true,
          emissive: 0x16182c,
          emissiveIntensity: 0.22,
        }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[5].floor,
          vertexColors: true,
          emissive: 0x2e080a,
          emissiveIntensity: 0.26,
        }),
      ),
      6: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[6].floor,
          vertexColors: true,
          emissive: 0x1a2e14,
          emissiveIntensity: 0.22,
        }),
      ),
      7: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[7].floor,
          vertexColors: true,
          emissive: 0x161028,
          emissiveIntensity: 0.28,
        }),
      ),
      8: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[8].floor,
          vertexColors: true,
          emissive: 0x22221e,
          emissiveIntensity: 0.2,
        }),
      ),
      9: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[9].floor,
          vertexColors: true,
          emissive: 0x1e2428,
          emissiveIntensity: 0.2,
        }),
      ),
      10: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[10].floor,
          vertexColors: true,
          emissive: 0x220c10,
          emissiveIntensity: 0.22,
        }),
      ),
      11: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[11].floor,
          vertexColors: true,
          emissive: 0x181c20,
          emissiveIntensity: 0.2,
        }),
      ),
      12: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[12].floor,
          vertexColors: true,
          emissive: 0x061622,
          emissiveIntensity: 0.22,
        }),
      ),
      13: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[13].floor,
          vertexColors: true,
          emissive: 0x22201c,
          emissiveIntensity: 0.22,
        }),
      ),
      14: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[14].floor,
          vertexColors: true,
          emissive: 0x0e1422,
          emissiveIntensity: 0.2,
        }),
      ),
      15: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[15].floor,
          vertexColors: true,
          emissive: 0x2c2319,
          emissiveIntensity: 0.24,
        }),
      ),
      16: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[16].floor,
          vertexColors: true,
          emissive: 0x36341c,
          emissiveIntensity: 0.26,
        }),
      ),
    };

    const ceilingMats: Record<BackroomsZone, THREE.MeshLambertMaterial> = {
      0: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[0].ceiling,
          vertexColors: true,
          emissive: 0x3b3626,
          emissiveIntensity: 0.38,
        }),
      ),
      1: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[1].ceiling,
          vertexColors: true,
          emissive: 0x1e242c,
          emissiveIntensity: 0.26,
        }),
      ),
      2: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[2].ceiling,
          vertexColors: true,
          emissive: 0x3e2636,
          emissiveIntensity: 0.3,
        }),
      ),
      3: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[3].ceiling,
          vertexColors: true,
          emissive: 0x467884,
          emissiveIntensity: 0.38,
        }),
      ),
      4: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[4].ceiling,
          vertexColors: true,
          emissive: 0x342a32,
          emissiveIntensity: 0.32,
        }),
      ),
      5: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[5].ceiling,
          vertexColors: true,
          emissive: 0x3c080a,
          emissiveIntensity: 0.34,
        }),
      ),
      6: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xcbd5d0 })),
      7: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[7].ceiling,
          vertexColors: true,
          emissive: 0x1e1436,
          emissiveIntensity: 0.34,
        }),
      ),
      8: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xcbd0c8 })),
      9: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[9].ceiling,
          vertexColors: true,
          emissive: 0x343e46,
          emissiveIntensity: 0.36,
        }),
      ),
      10: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[10].ceiling,
          vertexColors: true,
          emissive: 0x261812,
          emissiveIntensity: 0.26,
        }),
      ),
      11: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xc3ccd4 })),
      12: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x0b1f2e })),
      13: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[13].ceiling,
          vertexColors: true,
          emissive: 0x363430,
          emissiveIntensity: 0.36,
        }),
      ),
      14: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x0a1020 })),
      15: applyPS1Material(
        new THREE.MeshLambertMaterial({
          map: textures.zones[15].ceiling,
          vertexColors: true,
          emissive: 0x453824,
          emissiveIntensity: 0.38,
        }),
      ),
      16: applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xf7e7a8 })),
    };

    ALL_ZONES.forEach((z) => {
      // Equilibra emissivo das superfícies: legível em zonas claras e escuro real em zonas noturnas/apagões
      wallMats[z].emissiveIntensity *= 0.58;
      floorMats[z].emissiveIntensity *= 0.58;
      ceilingMats[z].emissiveIntensity *= 0.68;
      this.ceilingMats.set(z, { mat: ceilingMats[z], baseEmissive: ceilingMats[z].emissiveIntensity });
    });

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
    this.ceilingMats.clear();
    this.lastDimZone = null;
  }

  /** Escurece o emissivo das luminárias do teto na zona atual durante apagões localizados/globais. */
  setCeilingLightFactor(zone: BackroomsZone, lightFactor: number): void {
    if (this.lastDimZone !== null && this.lastDimZone !== zone) {
      const prev = this.ceilingMats.get(this.lastDimZone);
      if (prev) prev.mat.emissiveIntensity = prev.baseEmissive;
    }
    const cur = this.ceilingMats.get(zone);
    if (cur) {
      cur.mat.emissiveIntensity = cur.baseEmissive * THREE.MathUtils.clamp(lightFactor, 0.04, 1);
      this.lastDimZone = zone;
    }
  }

  update(timeSec: number): void {
    this.decor.update(timeSec);
  }
}
