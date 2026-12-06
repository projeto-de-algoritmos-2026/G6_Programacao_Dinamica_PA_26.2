import * as THREE from 'three';
import { ZONE_ARCHITECTURE, type BackroomsMap, type BackroomsZone } from '@spritebreach/shared';
import { applyPS1Material } from './PS1Renderer.js';

export interface WalkableCell {
  gx: number;
  gz: number;
  wx: number;
  wz: number;
}

function makeWheatBladeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 64, 64);

  const stalks = [8, 16, 24, 32, 40, 48, 56];
  stalks.forEach((sx, i) => {
    const lean = ((i % 3) - 1) * 5;
    const h = 42 + ((i * 7) % 18);
    ctx.strokeStyle = i % 2 === 0 ? '#b7a55e' : '#968545';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, 64);
    ctx.quadraticCurveTo(sx + lean * 0.5, 64 - h * 0.5, sx + lean, 64 - h);
    ctx.stroke();

    ctx.fillStyle = i % 2 === 0 ? '#e3d082' : '#c8b263';
    ctx.fillRect(sx + lean - 2, 64 - h - 7, 5, 11);
    ctx.fillStyle = '#f2e5a4';
    ctx.fillRect(sx + lean - 1, 64 - h - 6, 2, 6);
  });

  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Construtor modular (SRP) de estruturas e decorações liminares instanciadas para todas as 9 zonas.
 * 100% THREE.InstancedMesh (1 draw call por prop) + ZERO PointLight dinâmico!
 */
export class ZoneDecorBuilder {
  private wheatTimeUniform = { value: 0 };
  private poolWaterMat: THREE.MeshBasicMaterial | null = null;
  private crtScreenMat: THREE.MeshBasicMaterial | null = null;
  private emergencyBarMat: THREE.MeshBasicMaterial | null = null;
  private mallNeonMat: THREE.MeshBasicMaterial | null = null;
  private balloonGroup: THREE.Group | null = null;

  buildAll(
    group: THREE.Group,
    map: BackroomsMap,
    zoneCells: Record<BackroomsZone, WalkableCell[]>,
    rng: () => number,
  ): void {
    const cs = map.cellSize;
    this.buildLevel0OfficeDecor(group, zoneCells[0], ZONE_ARCHITECTURE[0].wallHeight, rng);
    this.buildLevel1DeadMallDecor(group, map, zoneCells[1], ZONE_ARCHITECTURE[1].wallHeight, rng);
    this.buildLevel2PipesDecor(group, zoneCells[2], ZONE_ARCHITECTURE[2].wallHeight, cs, rng);
    this.buildPoolroomsDecor(group, zoneCells[3], ZONE_ARCHITECTURE[3].wallHeight, cs, rng);
    this.buildLevelFunDecor(group, zoneCells[4], ZONE_ARCHITECTURE[4].wallHeight, rng);
    this.buildLevelRunDecor(group, zoneCells[5], ZONE_ARCHITECTURE[5].wallHeight, rng);
    this.buildLevel94WheatField(group, map, zoneCells[6], cs, rng);
    this.buildLevel6CrtBunker(group, zoneCells[7], rng);
    this.buildLevel188CourtyardDecor(group, zoneCells[8], rng);
  }

  /** Level 0 (The Lobby): Painéis fluorescentes, manchas úmidas no carpete e mesas de escritório abandonadas */
  private buildLevel0OfficeDecor(
    group: THREE.Group,
    cells: WalkableCell[],
    wallH: number,
    rng: () => number,
  ): void {
    const lampCells = cells.filter((c) => c.gx % 3 === 0 && c.gz % 3 === 0);
    const puddleCells = cells.filter(() => rng() < 0.035);
    const deskCells = cells.filter(() => rng() < 0.01);
    const dummy = new THREE.Object3D();

    if (lampCells.length > 0) {
      const lampGeo = new THREE.BoxGeometry(1.65, 0.07, 0.68);
      const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff8cc });
      const inst = new THREE.InstancedMesh(lampGeo, lampMat, lampCells.length);
      lampCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.05, c.wz);
        dummy.rotation.set(0, (c.gx % 2) * (Math.PI / 2), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    if (puddleCells.length > 0) {
      const pudGeo = new THREE.CircleGeometry(1.05, 8);
      pudGeo.rotateX(-Math.PI / 2);
      const pudMat = new THREE.MeshBasicMaterial({
        color: 0x2a2410,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
      });
      const inst = new THREE.InstancedMesh(pudGeo, pudMat, puddleCells.length);
      puddleCells.forEach((c, i) => {
        const s = 0.65 + rng() * 0.85;
        dummy.position.set(c.wx + (rng() - 0.5) * 1.4, 0.02, c.wz + (rng() - 0.5) * 1.4);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(s, 1, s * (0.7 + rng() * 0.5));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    if (deskCells.length > 0) {
      const deskGeo = new THREE.BoxGeometry(1.35, 0.74, 0.68);
      const deskMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x7b6b45 }));
      const inst = new THREE.InstancedMesh(deskGeo, deskMat, deskCells.length);
      deskCells.forEach((c, i) => {
        dummy.position.set(c.wx + (rng() - 0.5) * 1.4, 0.37, c.wz + (rng() - 0.5) * 1.4);
        dummy.rotation.set(0, Math.floor(rng() * 4) * (Math.PI / 2), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }
  }

  /**
   * Level 1 (THE DEAD MALL — Shopping Liminal dos anos 90!):
   * Claraboia luminosa no teto alto (7.74m), letreiros neon pastel acima das vitrines,
   * floreiras com palmeiras artificiais PS1, bancos de shopping e quiosques abandonados!
   */
  private buildLevel1DeadMallDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    wallH: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();
    const size = map.size;
    const isSolid = (gx: number, gz: number) =>
      gx < 0 || gz < 0 || gx >= size || gz >= size || map.walls[gz * size + gx] === 1;

    // 1. Faixas de claraboia no teto alto do átrio (dão a sensação clara de shopping aberto!)
    const skyCells = cells.filter((c) => c.gx % 2 === 0 && c.gz % 2 === 0);
    if (skyCells.length > 0) {
      const skyGeo = new THREE.PlaneGeometry(3.4, 3.4);
      skyGeo.rotateX(Math.PI / 2);
      const skyMat = new THREE.MeshBasicMaterial({ color: 0xdff2ff });
      const inst = new THREE.InstancedMesh(skyGeo, skyMat, skyCells.length);
      skyCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.06, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    // 2. Vigas metálicas brancas de claraboia cruzando o átrio
    const beamCells = cells.filter((c) => c.gx % 4 === 0);
    if (beamCells.length > 0) {
      const beamGeo = new THREE.BoxGeometry(0.28, 0.34, map.cellSize);
      const beamMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xe6edf2 }));
      const inst = new THREE.InstancedMesh(beamGeo, beamMat, beamCells.length);
      beamCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.24, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    // 3. Letreiros neon pastel de lojas vazias montados nas paredes (3.5m de altura)
    const signSpots: Array<{ x: number; z: number; rotY: number; color: number }> = [];
    const neonPalette = [0x38bdf8, 0xf472b6, 0x34d399, 0xfbbf24, 0xc084fc];
    for (const c of cells) {
      if (c.gx % 4 !== 0 || c.gz % 3 !== 0) continue;
      if (isSolid(c.gx, c.gz - 1)) {
        signSpots.push({ x: c.wx, z: c.wz - 1.88, rotY: 0, color: neonPalette[(c.gx * 7 + c.gz) % neonPalette.length] });
      } else if (isSolid(c.gx, c.gz + 1)) {
        signSpots.push({ x: c.wx, z: c.wz + 1.88, rotY: Math.PI, color: neonPalette[(c.gx * 5 + c.gz) % neonPalette.length] });
      } else if (isSolid(c.gx - 1, c.gz)) {
        signSpots.push({ x: c.wx - 1.88, z: c.wz, rotY: Math.PI / 2, color: neonPalette[(c.gx + c.gz * 3) % neonPalette.length] });
      } else if (isSolid(c.gx + 1, c.gz)) {
        signSpots.push({ x: c.wx + 1.88, z: c.wz, rotY: -Math.PI / 2, color: neonPalette[(c.gx + c.gz * 11) % neonPalette.length] });
      }
    }
    if (signSpots.length > 0) {
      const signGeo = new THREE.BoxGeometry(2.6, 0.42, 0.16);
      this.mallNeonMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const inst = new THREE.InstancedMesh(signGeo, this.mallNeonMat, signSpots.length);
      const col = new THREE.Color();
      signSpots.forEach((sp, i) => {
        dummy.position.set(sp.x, 3.65, sp.z);
        dummy.rotation.set(0, sp.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        col.setHex(sp.color);
        inst.setColorAt(i, col);
      });
      group.add(inst);
    }

    // 4. Floreiras de shopping com palmeiras artificiais anos 90 (apenas em áreas abertas da galeria!)
    const openMallCells = cells.filter(
      (c) =>
        !isSolid(c.gx - 1, c.gz) &&
        !isSolid(c.gx + 1, c.gz) &&
        !isSolid(c.gx, c.gz - 1) &&
        !isSolid(c.gx, c.gz + 1),
    );
    const planterCells = openMallCells.filter((c) => c.gx % 5 === 2 && c.gz % 5 === 2);
    if (planterCells.length > 0) {
      const potGeo = new THREE.BoxGeometry(1.55, 0.62, 1.55);
      const potMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xd6d3cd }));
      const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 2.35, 6);
      const trunkMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x6b4c35 }));
      const crownGeo = new THREE.ConeGeometry(1.15, 0.95, 7);
      const crownMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0x2d7a4f, emissive: 0x0d2b1a, emissiveIntensity: 0.25 }),
      );

      const potInst = new THREE.InstancedMesh(potGeo, potMat, planterCells.length);
      const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, planterCells.length);
      const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, planterCells.length);

      planterCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.31, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        potInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(c.wx, 1.65, c.wz);
        dummy.rotation.set(0, rng() * Math.PI, (rng() - 0.5) * 0.08);
        dummy.updateMatrix();
        trunkInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(c.wx, 2.85, c.wz);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.updateMatrix();
        crownInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(potInst, trunkInst, crownInst);
    }

    // 5. Bancos de madeira/metal do shopping + quiosques vazios na galeria
    const benchCells = openMallCells.filter(() => rng() < 0.022);
    if (benchCells.length > 0) {
      const benchGeo = new THREE.BoxGeometry(1.85, 0.46, 0.58);
      const benchMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x9c7b58 }));
      const inst = new THREE.InstancedMesh(benchGeo, benchMat, benchCells.length);
      benchCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.23, c.wz);
        dummy.rotation.set(0, i % 2 === 0 ? 0 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    const kioskCells = openMallCells.filter((c) => c.gx % 7 === 0 && c.gz % 7 === 0);
    if (kioskCells.length > 0) {
      const kioskGeo = new THREE.BoxGeometry(2.1, 1.05, 1.35);
      const kioskMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xcbd5e1, emissive: 0x1e293b, emissiveIntensity: 0.2 }),
      );
      const inst = new THREE.InstancedMesh(kioskGeo, kioskMat, kioskCells.length);
      kioskCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.525, c.wz);
        dummy.rotation.set(0, (i % 2) * (Math.PI / 2), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }
  }

  /** Level 2 (Pipe Dreams): Feixes densos de tubulações no teto baixo + canos verticais & luzes âmbar fracas */
  private buildLevel2PipesDecor(
    group: THREE.Group,
    cells: WalkableCell[],
    wallH: number,
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    // 2 canos paralelos enferrujados correndo no teto baixo de cada célula
    const geo = new THREE.CylinderGeometry(0.16, 0.16, cs, 7);
    geo.rotateZ(Math.PI / 2);
    const mat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x6e432c }));
    const inst = new THREE.InstancedMesh(geo, mat, cells.length * 2);

    let k = 0;
    cells.forEach((c) => {
      const rotY = rng() < 0.5 ? 0 : Math.PI / 2;
      for (const offset of [-0.95, 0.95]) {
        dummy.position.set(c.wx, wallH - 0.3 - (k % 2) * 0.16, c.wz + offset);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(k++, dummy.matrix);
      }
    });
    group.add(inst);

    // Gaiolas de luz âmbar industrial muito esparsas (ambiente escuro/claustrofóbico!)
    const lightCells = cells.filter((_, i) => i % 7 === 0);
    if (lightCells.length > 0) {
      const lGeo = new THREE.BoxGeometry(0.42, 0.12, 0.22);
      const lMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
      const lInst = new THREE.InstancedMesh(lGeo, lMat, lightCells.length);
      lightCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.08, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        lInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(lInst);
    }
  }

  /** Level 37 (Poolrooms): Lâmina de água ciano + grandes claraboias luminosas no teto alto (6.3m) */
  private buildPoolroomsDecor(
    group: THREE.Group,
    cells: WalkableCell[],
    wallH: number,
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const waterGeo = new THREE.PlaneGeometry(cs, cs);
    waterGeo.rotateX(-Math.PI / 2);
    this.poolWaterMat = new THREE.MeshBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    });
    const waterInst = new THREE.InstancedMesh(waterGeo, this.poolWaterMat, cells.length);
    cells.forEach((c, i) => {
      dummy.position.set(c.wx, 0.24, c.wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      waterInst.setMatrixAt(i, dummy.matrix);
    });
    group.add(waterInst);

    // Claraboias brilhantes de teto (iluminação etérea Poolrooms!)
    const skyCells = cells.filter((c) => c.gx % 3 === 0 && c.gz % 3 === 0);
    if (skyCells.length > 0) {
      const sGeo = new THREE.PlaneGeometry(3.2, 3.2);
      sGeo.rotateX(Math.PI / 2);
      const sMat = new THREE.MeshBasicMaterial({ color: 0xe0fcff });
      const sInst = new THREE.InstancedMesh(sGeo, sMat, skyCells.length);
      skyCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.06, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        sInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(sInst);
    }

    // Plataformas/degraus baixos de azulejo branco emergindo da água
    const stepCells = cells.filter(() => rng() < 0.025);
    if (stepCells.length > 0) {
      const stGeo = new THREE.BoxGeometry(2.1, 0.34, 2.1);
      const stMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xdff8fc, emissive: 0x226878, emissiveIntensity: 0.2 }),
      );
      const stInst = new THREE.InstancedMesh(stGeo, stMat, stepCells.length);
      stepCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.17, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(stInst);
    }
  }

  /** Level Fun (=)): Mesas de festa, serpentinas no teto e cachos de balões flutuantes */
  private buildLevelFunDecor(
    group: THREE.Group,
    cells: WalkableCell[],
    wallH: number,
    rng: () => number,
  ): void {
    const tableCells = cells.filter(() => rng() < 0.028);
    const balloonCells = cells.filter(() => rng() < 0.045);
    const bannerCells = cells.filter((c) => c.gx % 5 === 0 && c.gz % 4 === 0);
    const dummy = new THREE.Object3D();

    if (tableCells.length > 0) {
      const tableGeo = new THREE.BoxGeometry(1.85, 0.78, 0.96);
      const tableMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xf4dce2, emissive: 0x2c1420, emissiveIntensity: 0.22 }),
      );
      const inst = new THREE.InstancedMesh(tableGeo, tableMat, tableCells.length);
      tableCells.forEach((c, i) => {
        dummy.position.set(c.wx + (rng() - 0.5) * 1.1, 0.39, c.wz + (rng() - 0.5) * 1.1);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    if (bannerCells.length > 0) {
      const banGeo = new THREE.BoxGeometry(3.5, 0.22, 0.06);
      const banMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const inst = new THREE.InstancedMesh(banGeo, banMat, bannerCells.length);
      const pal = [0xf43f5e, 0xfacc15, 0x38bdf8, 0xa855f7];
      const col = new THREE.Color();
      bannerCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.42, c.wz);
        dummy.rotation.set(0, (i % 2 === 0 ? 0.35 : -0.35), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        col.setHex(pal[i % pal.length]);
        inst.setColorAt(i, col);
      });
      group.add(inst);
    }

    if (balloonCells.length > 0) {
      this.balloonGroup = new THREE.Group();
      const bGeo = new THREE.SphereGeometry(0.24, 7, 6);
      bGeo.scale(0.92, 1.15, 0.92);
      const sGeo = new THREE.CylinderGeometry(0.008, 0.008, 1.75, 4);
      const palette = [0xdc2626, 0xeab308, 0xec4899, 0x38bdf8];

      const bMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x260909, emissiveIntensity: 0.25 }),
      );
      const sMat = new THREE.MeshBasicMaterial({ color: 0xd4d4d8 });
      const bInst = new THREE.InstancedMesh(bGeo, bMat, balloonCells.length);
      const sInst = new THREE.InstancedMesh(sGeo, sMat, balloonCells.length);
      const col = new THREE.Color();

      balloonCells.forEach((c, i) => {
        const bx = c.wx + (rng() - 0.5) * 2.2;
        const bz = c.wz + (rng() - 0.5) * 2.2;
        const by = wallH - 0.65 - rng() * 0.7;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bInst.setMatrixAt(i, dummy.matrix);
        col.setHex(palette[i % palette.length]);
        bInst.setColorAt(i, col);

        dummy.position.set(bx, by - 0.98, bz);
        dummy.updateMatrix();
        sInst.setMatrixAt(i, dummy.matrix);
      });
      this.balloonGroup.add(bInst, sInst);
      group.add(this.balloonGroup);
    }
  }

  /** Level ! (Run For Your Life): Barras de alarme vermelho no teto + macas hospitalares abandonadas */
  private buildLevelRunDecor(
    group: THREE.Group,
    cells: WalkableCell[],
    wallH: number,
    rng: () => number,
  ): void {
    const barCells = cells.filter((c) => (c.gx + c.gz) % 2 === 0);
    const dummy = new THREE.Object3D();
    if (barCells.length > 0) {
      const geo = new THREE.BoxGeometry(1.75, 0.14, 0.24);
      this.emergencyBarMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      const inst = new THREE.InstancedMesh(geo, this.emergencyBarMat, barCells.length);
      barCells.forEach((c, i) => {
        dummy.position.set(c.wx, wallH - 0.1, c.wz);
        dummy.rotation.set(0, i % 2 === 0 ? 0 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    const gurneyCells = cells.filter(() => rng() < 0.018);
    if (gurneyCells.length > 0) {
      const gGeo = new THREE.BoxGeometry(1.9, 0.72, 0.78);
      const gMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xb9c0c7, emissive: 0x3b0709, emissiveIntensity: 0.2 }),
      );
      const gInst = new THREE.InstancedMesh(gGeo, gMat, gurneyCells.length);
      gurneyCells.forEach((c, i) => {
        dummy.position.set(c.wx + (rng() - 0.5) * 1.4, 0.36, c.wz + (rng() - 0.5) * 1.4);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        gInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(gInst);
    }
  }

  /**
   * Level 94 (Motion): VASTO CAMPO DE TRIGO A CÉU ABERTO + Telhados pontudos sobre as casas brancas surreais!
   */
  private buildLevel94WheatField(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;

    // 1. Tufos de trigo cruzados com vento no vertex shader (1 draw call!)
    const p1 = new THREE.PlaneGeometry(1.55, 1.42);
    p1.translate(0, 0.71, 0);
    const p2 = new THREE.PlaneGeometry(1.55, 1.42);
    p2.rotateY(Math.PI / 2);
    p2.translate(0, 0.71, 0);

    const pos = new Float32Array(p1.attributes.position.array.length * 2);
    pos.set(p1.attributes.position.array, 0);
    pos.set(p2.attributes.position.array, p1.attributes.position.array.length);
    const norm = new Float32Array(p1.attributes.normal.array.length * 2);
    norm.set(p1.attributes.normal.array, 0);
    norm.set(p2.attributes.normal.array, p1.attributes.normal.array.length);
    const uv = new Float32Array(p1.attributes.uv.array.length * 2);
    uv.set(p1.attributes.uv.array, 0);
    uv.set(p2.attributes.uv.array, p1.attributes.uv.array.length);
    const idx1 = Array.from(p1.index!.array);
    const vCount = p1.attributes.position.count;
    const idx2 = idx1.map((v) => v + vCount);
    const tuftGeo = new THREE.BufferGeometry();
    tuftGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    tuftGeo.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
    tuftGeo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    tuftGeo.setIndex([...idx1, ...idx2]);

    const wheatTex = makeWheatBladeTexture();
    const wheatMat = new THREE.MeshLambertMaterial({
      map: wheatTex,
      alphaTest: 0.35,
      side: THREE.DoubleSide,
      emissive: 0x3b351e,
      emissiveIntensity: 0.3,
    });
    wheatMat.onBeforeCompile = (shader) => {
      shader.uniforms.uWheatTime = this.wheatTimeUniform;
      shader.vertexShader = `uniform float uWheatTime;\n` + shader.vertexShader;
      shader.vertexShader = shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
        #include <begin_vertex>
        float heightFactor = clamp(position.y / 1.42, 0.0, 1.0);
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float sway = sin(uWheatTime * 1.9 + worldBase.x * 0.24 + worldBase.z * 0.21) * 0.26;
        transformed.x += sway * heightFactor * heightFactor;
        transformed.z += cos(uWheatTime * 1.35 + worldBase.z * 0.27) * 0.14 * heightFactor * heightFactor;
        `,
      );
    };
    wheatMat.customProgramCacheKey = () => 'psx-wheat-wind-v2';

    const tuftsPerCell = Math.max(2, Math.min(4, Math.floor(2800 / Math.max(1, cells.length))));
    const total = cells.length * tuftsPerCell;
    const inst = new THREE.InstancedMesh(tuftGeo, wheatMat, total);
    const dummy = new THREE.Object3D();
    let k = 0;

    for (const c of cells) {
      for (let t = 0; t < tuftsPerCell; t++) {
        const ox = (rng() - 0.5) * (cs - 0.4);
        const oz = (rng() - 0.5) * (cs - 0.4);
        const scY = 0.8 + rng() * 0.55;
        const scX = 0.9 + rng() * 0.42;
        dummy.position.set(c.wx + ox, 0, c.wz + oz);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(scX, scY, scX);
        dummy.updateMatrix();
        inst.setMatrixAt(k++, dummy.matrix);
      }
    }
    group.add(inst);

    // 2. Telhados piramidais surreais sobre os blocos de casas brancas isoladas no campo!
    const houseRoofCells: Array<{ wx: number; wz: number }> = [];
    const size = map.size;
    for (let gz = 2; gz < size - 2; gz++) {
      for (let gx = 2; gx < size - 2; gx++) {
        const i = gz * size + gx;
        if (map.zones[i] !== 6 || map.walls[i] !== 1) continue;
        // Apenas blocos internos rodeados de campo aberto (as casas isoladas!)
        const dist = Math.hypot(gx + 0.5 - size / 2, gz + 0.5 - size / 2);
        if (dist > size * 0.155 && dist < size * 0.345) {
          houseRoofCells.push({ wx: (gx + 0.5) * cs, wz: (gz + 0.5) * cs });
        }
      }
    }
    if (houseRoofCells.length > 0) {
      const roofH = ZONE_ARCHITECTURE[6].wallHeight;
      const roofGeo = new THREE.ConeGeometry(cs * 0.78, 2.2, 4);
      roofGeo.rotateY(Math.PI / 4);
      const roofMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0x3b3d3a, emissive: 0x111312, emissiveIntensity: 0.2 }),
      );
      const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, houseRoofCells.length);
      houseRoofCells.forEach((hc, i) => {
        dummy.position.set(hc.wx, roofH + 1.1, hc.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        roofInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(roofInst);
    }

    // 3. Postes solitários de cerca de madeira espalhados pelo campo
    const postCells = cells.filter(() => rng() < 0.02);
    if (postCells.length > 0) {
      const postGeo = new THREE.BoxGeometry(0.18, 1.35, 0.18);
      const postMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x6b5a42 }));
      const postInst = new THREE.InstancedMesh(postGeo, postMat, postCells.length);
      postCells.forEach((c, i) => {
        dummy.position.set(c.wx + (rng() - 0.5) * 1.6, 0.67, c.wz + (rng() - 0.5) * 1.6);
        dummy.rotation.set((rng() - 0.5) * 0.12, rng() * Math.PI, (rng() - 0.5) * 0.12);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(postInst);
    }
  }

  /** Level 6 (Lights Out / Boiled Broadcast): Pilhas de TVs CRT carmesim no breu + monólitos de servidor */
  private buildLevel6CrtBunker(
    group: THREE.Group,
    cells: WalkableCell[],
    rng: () => number,
  ): void {
    const tvCells = cells.filter(() => rng() < 0.11);
    const rackCells = cells.filter(() => rng() < 0.04);
    const dummy = new THREE.Object3D();

    if (tvCells.length > 0) {
      const bodyGeo = new THREE.BoxGeometry(0.74, 0.58, 0.62);
      const screenGeo = new THREE.PlaneGeometry(0.58, 0.42);
      const bodyMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x161316 }));
      this.crtScreenMat = new THREE.MeshBasicMaterial({ color: 0xdc2626 });

      const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, tvCells.length);
      const scrInst = new THREE.InstancedMesh(screenGeo, this.crtScreenMat, tvCells.length);

      tvCells.forEach((c, i) => {
        const tx = c.wx + (rng() - 0.5) * 2.0;
        const tz = c.wz + (rng() - 0.5) * 2.0;
        const rotY = rng() * Math.PI * 2;
        dummy.position.set(tx, 0.29, tz);
        dummy.rotation.set(0, rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(tx + Math.sin(rotY) * 0.315, 0.31, tz + Math.cos(rotY) * 0.315);
        dummy.updateMatrix();
        scrInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(bodyInst, scrInst);
    }

    if (rackCells.length > 0) {
      const rackGeo = new THREE.BoxGeometry(0.85, 2.35, 0.72);
      const rackMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x121014 }));
      const rackInst = new THREE.InstancedMesh(rackGeo, rackMat, rackCells.length);
      rackCells.forEach((c, i) => {
        dummy.position.set(c.wx + (rng() - 0.5) * 1.5, 1.175, c.wz + (rng() - 0.5) * 1.5);
        dummy.rotation.set(0, Math.floor(rng() * 4) * (Math.PI / 2), 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rackInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(rackInst);
    }
  }

  /** Level 188 (The Courtyard): Bancos de concreto brutalista + balizadores baixos simétricos */
  private buildLevel188CourtyardDecor(
    group: THREE.Group,
    cells: WalkableCell[],
    rng: () => number,
  ): void {
    const benchCells = cells.filter((c) => c.gx % 6 === 2 && c.gz % 6 === 2);
    const bollardCells = cells.filter((c) => c.gx % 5 === 0 && c.gz % 5 === 3 && rng() < 0.75);
    const dummy = new THREE.Object3D();

    if (benchCells.length > 0) {
      const geo = new THREE.BoxGeometry(2.1, 0.52, 0.64);
      const mat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xa8aba2 }));
      const inst = new THREE.InstancedMesh(geo, mat, benchCells.length);
      benchCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.26, c.wz);
        dummy.rotation.set(0, i % 2 === 0 ? 0 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      group.add(inst);
    }

    if (bollardCells.length > 0) {
      const postGeo = new THREE.CylinderGeometry(0.14, 0.17, 1.05, 6);
      const postMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x767a73 }));
      const capGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.14, 6);
      const capMat = new THREE.MeshBasicMaterial({ color: 0xeff2e8 });

      const postInst = new THREE.InstancedMesh(postGeo, postMat, bollardCells.length);
      const capInst = new THREE.InstancedMesh(capGeo, capMat, bollardCells.length);

      bollardCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.525, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(c.wx, 1.12, c.wz);
        dummy.updateMatrix();
        capInst.setMatrixAt(i, dummy.matrix);
      });
      group.add(postInst, capInst);
    }
  }

  /** Atualiza animações ambientais leves a cada frame */
  update(timeSec: number): void {
    this.wheatTimeUniform.value = timeSec;
    if (this.poolWaterMat) {
      this.poolWaterMat.opacity = 0.29 + Math.sin(timeSec * 2.1) * 0.06;
    }
    if (this.crtScreenMat) {
      const staticPulse = Math.sin(timeSec * 31) * Math.cos(timeSec * 13);
      this.crtScreenMat.color.setHex(
        staticPulse > 0.72 ? 0xfca5a5 : staticPulse > 0.15 ? 0xb91c1c : 0x3b0808,
      );
    }
    if (this.emergencyBarMat) {
      this.emergencyBarMat.color.setHex(Math.sin(timeSec * 7.5) > 0 ? 0xff2222 : 0x5c0606);
    }
    if (this.mallNeonMat) {
      const hum = Math.sin(timeSec * 23) * Math.sin(timeSec * 7.3);
      this.mallNeonMat.color.setHex(hum > 0.9 ? 0xcbd5e1 : 0xffffff);
    }
    if (this.balloonGroup) {
      this.balloonGroup.position.y = Math.sin(timeSec * 1.8) * 0.09;
    }
  }
}
