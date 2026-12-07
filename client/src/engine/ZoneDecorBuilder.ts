import * as THREE from 'three';
import { ZONE_ARCHITECTURE, type BackroomsMap, type BackroomsZone } from '@spritebreach/shared';
import { applyPS1Material } from './PS1Renderer.js';

export interface WalkableCell {
  gx: number;
  gz: number;
  wx: number;
  wz: number;
}

interface WallSlot {
  x: number;
  z: number;
  rotY: number;
  gx: number;
  gz: number;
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

function isWall(map: BackroomsMap, gx: number, gz: number): boolean {
  if (gx < 0 || gz < 0 || gx >= map.size || gz >= map.size) return true;
  return map.walls[gz * map.size + gx] === 1;
}

function collectWallSlots(map: BackroomsMap, cells: WalkableCell[]): WallSlot[] {
  const half = map.cellSize * 0.5;
  const slots: WallSlot[] = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (isWall(map, c.gx, c.gz - 1)) {
      slots.push({ x: c.wx, z: c.wz - half, rotY: 0, gx: c.gx, gz: c.gz });
    }
    if (isWall(map, c.gx, c.gz + 1)) {
      slots.push({ x: c.wx, z: c.wz + half, rotY: Math.PI, gx: c.gx, gz: c.gz });
    }
    if (isWall(map, c.gx - 1, c.gz)) {
      slots.push({ x: c.wx - half, z: c.wz, rotY: Math.PI / 2, gx: c.gx, gz: c.gz });
    }
    if (isWall(map, c.gx + 1, c.gz)) {
      slots.push({ x: c.wx + half, z: c.wz, rotY: -Math.PI / 2, gx: c.gx, gz: c.gz });
    }
  }
  return slots;
}

function collectOpenRoomCells(map: BackroomsMap, cells: WalkableCell[]): WalkableCell[] {
  const out: WalkableCell[] = [];
  for (let i = 0; i < cells.length; i++) {
    const c = cells[i];
    if (
      !isWall(map, c.gx - 1, c.gz) &&
      !isWall(map, c.gx + 1, c.gz) &&
      !isWall(map, c.gx, c.gz - 1) &&
      !isWall(map, c.gx, c.gz + 1)
    ) {
      out.push(c);
    }
  }
  return out;
}

function finalizeInst(group: THREE.Group, inst: THREE.InstancedMesh): void {
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  inst.computeBoundingSphere();
  inst.frustumCulled = true;
  group.add(inst);
}

export class ZoneDecorBuilder {
  private wheatTimeUniform = { value: 0 };
  private poolWaterMat: THREE.MeshBasicMaterial | null = null;
  private oceanWaterMat: THREE.MeshBasicMaterial | null = null;
  private crtScreenMat: THREE.MeshBasicMaterial | null = null;
  private emergencyWallMat: THREE.MeshBasicMaterial | null = null;
  private mallNeonMat: THREE.MeshBasicMaterial | null = null;

  buildAll(
    group: THREE.Group,
    map: BackroomsMap,
    zoneCells: Record<BackroomsZone, WalkableCell[]>,
    rng: () => number,
  ): void {
    const cs = map.cellSize;
    this.buildLevel0LobbyDecor(group, map, zoneCells[0], ZONE_ARCHITECTURE[0].wallHeight, rng);
    this.buildLevel1WarehouseDecor(group, map, zoneCells[1], cs, rng);
    this.buildLevel974KittyDecor(group, map, zoneCells[2], cs, rng);
    this.buildPoolroomsDecor(group, map, zoneCells[3], cs);
    this.buildLevelFunDecor(group, map, zoneCells[4], cs, rng);
    this.buildLevelRunDecor(group, map, zoneCells[5], cs);
    this.buildLevel94WheatField(group, map, zoneCells[6], cs, rng);
    this.buildLevel3999ArcadeDecor(group, map, zoneCells[7], rng);
    this.buildLevel188CourtyardDecor(group, map, zoneCells[8], cs);
    this.buildLevel4OfficeDecor(group, map, zoneCells[9], cs, rng);
    this.buildLevel5HotelDecor(group, map, zoneCells[10], cs);
    this.buildLevel11CityDecor(group, map, zoneCells[11], cs);
    this.buildLevel7FloodedDecor(group, map, zoneCells[12], cs);
    this.buildTheEndLibraryDecor(group, map, zoneCells[13], rng);
    this.buildLevel9SuburbsDecor(group, map, zoneCells[14], cs);
    this.buildLevel33MallDecor(group, map, zoneCells[15], cs);
    this.buildLevel150SunroomDecor(group, map, zoneCells[16], rng);
  }

  private buildLevel0LobbyDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    wallH: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const dampCells = cells.filter(() => rng() < 0.03);
    if (dampCells.length > 0) {
      const geo = new THREE.CircleGeometry(1.1, 10);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x2c2511,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      });
      const inst = new THREE.InstancedMesh(geo, mat, dampCells.length);
      dampCells.forEach((c, i) => {
        const s = 0.65 + rng() * 0.75;
        dummy.position.set(c.wx + (rng() - 0.5) * 1.1, 0.014, c.wz + (rng() - 0.5) * 1.1);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(s, 1, s * (0.72 + rng() * 0.45));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }

    const wallSlots = collectWallSlots(map, cells).filter((s) => (s.gx + s.gz) % 3 === 0);
    if (wallSlots.length > 0) {
      const geo = new THREE.BoxGeometry(0.18, wallH, 0.08);
      const mat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0x9b8e58, emissive: 0x241f10, emissiveIntensity: 0.14 }),
      );
      const inst = new THREE.InstancedMesh(geo, mat, wallSlots.length);
      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.position.set(s.x + nx * 0.04, wallH * 0.5, s.z + nz * 0.04);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }
  }

  private buildLevel1WarehouseDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const puddleCells = cells.filter(() => rng() < 0.032);
    if (puddleCells.length > 0) {
      const geo = new THREE.CircleGeometry(1.2, 10);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color: 0x16202a,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      const inst = new THREE.InstancedMesh(geo, mat, puddleCells.length);
      puddleCells.forEach((c, i) => {
        const s = 0.7 + rng() * 0.8;
        dummy.position.set(c.wx + (rng() - 0.5) * 0.9, 0.014, c.wz + (rng() - 0.5) * 0.9);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(s, 1, s * (0.65 + rng() * 0.55));
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }

    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length > 0) {
      const pipeGeo = new THREE.CylinderGeometry(0.065, 0.065, cs, 6);
      pipeGeo.rotateZ(Math.PI / 2);
      const pipeMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0x56616d, emissive: 0x141a20, emissiveIntensity: 0.16 }),
      );
      const pipeInst = new THREE.InstancedMesh(pipeGeo, pipeMat, wallSlots.length);

      const stripeGeo = new THREE.BoxGeometry(cs, 0.14, 0.03);
      const stripeMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xb48622, emissive: 0x261a05, emissiveIntensity: 0.18 }),
      );
      const stripeInst = new THREE.InstancedMesh(stripeGeo, stripeMat, wallSlots.length);

      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(s.x + nx * 0.09, 2.35, s.z + nz * 0.09);
        dummy.updateMatrix();
        pipeInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(s.x + nx * 0.02, 1.05, s.z + nz * 0.02);
        dummy.updateMatrix();
        stripeInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, pipeInst);
      finalizeInst(group, stripeInst);
    }
  }

  private buildLevel974KittyDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length === 0) return;

    const dresserSlots = wallSlots.filter((s) => (s.gx + s.gz) % 3 === 0 && rng() < 0.48);
    if (dresserSlots.length > 0) {
      const bodyGeo = new THREE.BoxGeometry(1.16, 0.78, 0.46);
      const topGeo = new THREE.BoxGeometry(1.24, 0.06, 0.52);
      const drawerGeo = new THREE.BoxGeometry(0.96, 0.24, 0.04);
      const plushBodyGeo = new THREE.SphereGeometry(0.14, 8, 7);
      const plushHeadGeo = new THREE.SphereGeometry(0.11, 8, 7);
      const plushEarGeo = new THREE.SphereGeometry(0.045, 6, 5);
      const blockGeo = new THREE.BoxGeometry(0.24, 0.24, 0.24);

      const whiteMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xfdf2f8, emissive: 0x3b1f34, emissiveIntensity: 0.18 }),
      );
      const topMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xfbcfe8, emissive: 0x38192f, emissiveIntensity: 0.2 }),
      );
      const pastelMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x2e1a2b, emissiveIntensity: 0.22 }),
      );

      const n = dresserSlots.length;
      const bodyInst = new THREE.InstancedMesh(bodyGeo, whiteMat, n);
      const topInst = new THREE.InstancedMesh(topGeo, topMat, n);
      const drawerInst = new THREE.InstancedMesh(drawerGeo, pastelMat, n * 2);
      const plushBodyInst = new THREE.InstancedMesh(plushBodyGeo, pastelMat, n);
      const plushHeadInst = new THREE.InstancedMesh(plushHeadGeo, pastelMat, n);
      const plushEarInst = new THREE.InstancedMesh(plushEarGeo, pastelMat, n * 2);
      const blockInst = new THREE.InstancedMesh(blockGeo, pastelMat, n * 2);

      const palette = [0xf9a8d4, 0xd8b4fe, 0xbae6fd, 0xfef08a, 0xa7f3d0];

      dresserSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        const tx = Math.cos(s.rotY);
        const tz = -Math.sin(s.rotY);
        const px = s.x + nx * 0.28;
        const pz = s.z + nz * 0.28;

        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(px, 0.39, pz);
        dummy.updateMatrix();
        bodyInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.81, pz);
        dummy.updateMatrix();
        topInst.setMatrixAt(i, dummy.matrix);

        const drawerColorA = palette[i % palette.length];
        const drawerColorB = palette[(i + 2) % palette.length];
        dummy.position.set(px + nx * 0.24, 0.24, pz + nz * 0.24);
        dummy.updateMatrix();
        drawerInst.setMatrixAt(i * 2, dummy.matrix);
        col.setHex(drawerColorA);
        drawerInst.setColorAt(i * 2, col);

        dummy.position.set(px + nx * 0.24, 0.56, pz + nz * 0.24);
        dummy.updateMatrix();
        drawerInst.setMatrixAt(i * 2 + 1, dummy.matrix);
        col.setHex(drawerColorB);
        drawerInst.setColorAt(i * 2 + 1, col);

        const plushX = px - tx * 0.26;
        const plushZ = pz - tz * 0.26;
        const plushHex = palette[(i + 1) % palette.length];
        col.setHex(plushHex);

        dummy.position.set(plushX, 0.96, plushZ);
        dummy.scale.set(1, 1.08, 0.92);
        dummy.updateMatrix();
        plushBodyInst.setMatrixAt(i, dummy.matrix);
        plushBodyInst.setColorAt(i, col);

        dummy.position.set(plushX, 1.15, plushZ);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plushHeadInst.setMatrixAt(i, dummy.matrix);
        plushHeadInst.setColorAt(i, col);

        for (let e = 0; e < 2; e++) {
          const side = e === 0 ? -1 : 1;
          dummy.position.set(plushX + tx * side * 0.085, 1.25, plushZ + tz * side * 0.085);
          dummy.updateMatrix();
          plushEarInst.setMatrixAt(i * 2 + e, dummy.matrix);
          plushEarInst.setColorAt(i * 2 + e, col);
        }

        const bx = px + tx * 0.82;
        const bz = pz + tz * 0.82;
        dummy.rotation.set(0, s.rotY + 0.14, 0);
        dummy.position.set(bx, 0.12, bz);
        dummy.updateMatrix();
        blockInst.setMatrixAt(i * 2, dummy.matrix);
        col.setHex(palette[(i + 3) % palette.length]);
        blockInst.setColorAt(i * 2, col);

        dummy.rotation.set(0, s.rotY - 0.26, 0);
        dummy.position.set(bx, 0.36, bz);
        dummy.updateMatrix();
        blockInst.setMatrixAt(i * 2 + 1, dummy.matrix);
        col.setHex(palette[(i + 4) % palette.length]);
        blockInst.setColorAt(i * 2 + 1, col);
      });

      finalizeInst(group, bodyInst);
      finalizeInst(group, topInst);
      finalizeInst(group, drawerInst);
      finalizeInst(group, plushBodyInst);
      finalizeInst(group, plushHeadInst);
      finalizeInst(group, plushEarInst);
      finalizeInst(group, blockInst);
    }

    const frameSlots = wallSlots.filter((s) => (s.gx + s.gz) % 3 === 1);
    if (frameSlots.length > 0) {
      const frameGeo = new THREE.BoxGeometry(0.92, 0.72, 0.045);
      const canvasGeo = new THREE.BoxGeometry(0.76, 0.56, 0.02);
      const frameMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xfdf2f8, emissive: 0x361e2e, emissiveIntensity: 0.2 }),
      );
      const canvasMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x3b1f34, emissiveIntensity: 0.28 }),
      );
      const frameInst = new THREE.InstancedMesh(frameGeo, frameMat, frameSlots.length);
      const canvasInst = new THREE.InstancedMesh(canvasGeo, canvasMat, frameSlots.length);
      const artPal = [0xf9a8d4, 0xc4b5fd, 0x93c5fd, 0xfde68a];

      frameSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(s.x + nx * 0.04, 1.98, s.z + nz * 0.04);
        dummy.updateMatrix();
        frameInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(s.x + nx * 0.065, 1.98, s.z + nz * 0.065);
        dummy.updateMatrix();
        canvasInst.setMatrixAt(i, dummy.matrix);
        col.setHex(artPal[i % artPal.length]);
        canvasInst.setColorAt(i, col);
      });
      finalizeInst(group, frameInst);
      finalizeInst(group, canvasInst);
    }

    const trimGeo = new THREE.BoxGeometry(cs, 0.1, 0.05);
    const trimMat = applyPS1Material(
      new THREE.MeshLambertMaterial({ color: 0xfdf2f8, emissive: 0x3a2030, emissiveIntensity: 0.2 }),
    );
    const trimInst = new THREE.InstancedMesh(trimGeo, trimMat, wallSlots.length);
    wallSlots.forEach((s, i) => {
      const nx = Math.sin(s.rotY);
      const nz = Math.cos(s.rotY);
      dummy.position.set(s.x + nx * 0.035, 1.02, s.z + nz * 0.035);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      trimInst.setMatrixAt(i, dummy.matrix);
    });
    finalizeInst(group, trimInst);
  }

  private buildPoolroomsDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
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
      dummy.position.set(c.wx, 0.22, c.wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      waterInst.setMatrixAt(i, dummy.matrix);
    });
    finalizeInst(group, waterInst);

    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length > 0) {
      const geo = new THREE.BoxGeometry(cs, 0.3, 0.22);
      const mat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xe6fafd, emissive: 0x266270, emissiveIntensity: 0.2 }),
      );
      const inst = new THREE.InstancedMesh(geo, mat, wallSlots.length);
      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.position.set(s.x + nx * 0.11, 0.15, s.z + nz * 0.11);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }
  }

  private buildLevelFunDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();
    const col = new THREE.Color();
    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length === 0) return;

    const tableSlots = wallSlots.filter((s) => (s.gx + s.gz) % 3 === 0 && rng() < 0.52);
    if (tableSlots.length > 0) {
      const clothGeo = new THREE.BoxGeometry(1.48, 0.72, 0.68);
      const topGeo = new THREE.BoxGeometry(1.54, 0.06, 0.74);
      const cakeGeo = new THREE.CylinderGeometry(0.18, 0.19, 0.16, 10);
      const icingGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.045, 10);
      const flameGeo = new THREE.ConeGeometry(0.025, 0.09, 6);
      const giftGeo = new THREE.BoxGeometry(0.32, 0.32, 0.32);
      const stringGeo = new THREE.CylinderGeometry(0.006, 0.006, 1.55, 4);
      const balloonGeo = new THREE.SphereGeometry(0.19, 8, 7);

      const clothMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x220c16, emissiveIntensity: 0.2 }),
      );
      const topMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xfef9c3, emissive: 0x2b2208, emissiveIntensity: 0.18 }),
      );
      const cakeMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xfde68a, emissive: 0x2a1a08, emissiveIntensity: 0.2 }),
      );
      const icingMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xf472b6, emissive: 0x3b0f26, emissiveIntensity: 0.22 }),
      );
      const flameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const stringMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
      const balloonMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x28101c, emissiveIntensity: 0.28 }),
      );

      const n = tableSlots.length;
      const clothInst = new THREE.InstancedMesh(clothGeo, clothMat, n);
      const topInst = new THREE.InstancedMesh(topGeo, topMat, n);
      const cakeInst = new THREE.InstancedMesh(cakeGeo, cakeMat, n);
      const icingInst = new THREE.InstancedMesh(icingGeo, icingMat, n);
      const flameInst = new THREE.InstancedMesh(flameGeo, flameMat, n);
      const giftInst = new THREE.InstancedMesh(giftGeo, clothMat, n * 2);
      const stringInst = new THREE.InstancedMesh(stringGeo, stringMat, n * 2);
      const balloonInst = new THREE.InstancedMesh(balloonGeo, balloonMat, n * 2);

      const partyPal = [0xf43f5e, 0xfacc15, 0x38bdf8, 0xa855f7, 0x4ade80];

      tableSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        const tx = Math.cos(s.rotY);
        const tz = -Math.sin(s.rotY);
        const px = s.x + nx * 0.4;
        const pz = s.z + nz * 0.4;

        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(px, 0.36, pz);
        dummy.updateMatrix();
        clothInst.setMatrixAt(i, dummy.matrix);
        col.setHex(partyPal[i % partyPal.length]);
        clothInst.setColorAt(i, col);

        dummy.position.set(px, 0.75, pz);
        dummy.updateMatrix();
        topInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.86, pz);
        dummy.updateMatrix();
        cakeInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 0.945, pz);
        dummy.updateMatrix();
        icingInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px, 1.03, pz);
        dummy.updateMatrix();
        flameInst.setMatrixAt(i, dummy.matrix);

        const gx1 = px + tx * 0.96;
        const gz1 = pz + tz * 0.96;
        dummy.rotation.set(0, s.rotY + 0.22, 0);
        dummy.position.set(gx1, 0.16, gz1);
        dummy.updateMatrix();
        giftInst.setMatrixAt(i * 2, dummy.matrix);
        col.setHex(partyPal[(i + 1) % partyPal.length]);
        giftInst.setColorAt(i * 2, col);

        dummy.rotation.set(0, s.rotY - 0.35, 0);
        dummy.scale.set(0.75, 0.75, 0.75);
        dummy.position.set(gx1 - tx * 0.04, 0.44, gz1 - tz * 0.04);
        dummy.updateMatrix();
        giftInst.setMatrixAt(i * 2 + 1, dummy.matrix);
        col.setHex(partyPal[(i + 3) % partyPal.length]);
        giftInst.setColorAt(i * 2 + 1, col);

        for (let b = 0; b < 2; b++) {
          const side = b === 0 ? -0.68 : 0.68;
          const bx = px + tx * side + nx * (b === 0 ? 0.08 : -0.05);
          const bz = pz + tz * side + nz * (b === 0 ? 0.08 : -0.05);
          const by = b === 0 ? 2.38 : 2.58;

          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(1, (by - 0.78) / 1.55, 1);
          dummy.position.set(bx, 0.78 + (by - 0.78) * 0.5, bz);
          dummy.updateMatrix();
          stringInst.setMatrixAt(i * 2 + b, dummy.matrix);

          dummy.scale.set(0.92, 1.16, 0.92);
          dummy.position.set(bx, by, bz);
          dummy.updateMatrix();
          balloonInst.setMatrixAt(i * 2 + b, dummy.matrix);
          col.setHex(partyPal[(i + b * 2 + 2) % partyPal.length]);
          balloonInst.setColorAt(i * 2 + b, col);
        }
      });

      finalizeInst(group, clothInst);
      finalizeInst(group, topInst);
      finalizeInst(group, cakeInst);
      finalizeInst(group, icingInst);
      finalizeInst(group, flameInst);
      finalizeInst(group, giftInst);
      finalizeInst(group, stringInst);
      finalizeInst(group, balloonInst);
    }

    const stripeGeo = new THREE.BoxGeometry(cs, 0.16, 0.04);
    const stripeMat = applyPS1Material(
      new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x241418, emissiveIntensity: 0.22 }),
    );
    const stripeInst = new THREE.InstancedMesh(stripeGeo, stripeMat, wallSlots.length);
    const pal = [0xf43f5e, 0xfacc15, 0x38bdf8, 0x4ade80];
    wallSlots.forEach((s, i) => {
      const nx = Math.sin(s.rotY);
      const nz = Math.cos(s.rotY);
      dummy.position.set(s.x + nx * 0.04, 2.05, s.z + nz * 0.04);
      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stripeInst.setMatrixAt(i, dummy.matrix);
      col.setHex(pal[(s.gx + s.gz) % pal.length]);
      stripeInst.setColorAt(i, col);
    });
    finalizeInst(group, stripeInst);
  }

  private buildLevelRunDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const laneGeo = new THREE.PlaneGeometry(0.42, cs * 0.72);
    laneGeo.rotateX(-Math.PI / 2);
    const laneMat = new THREE.MeshBasicMaterial({
      color: 0x991b1b,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });
    const laneInst = new THREE.InstancedMesh(laneGeo, laneMat, cells.length);
    cells.forEach((c, i) => {
      const horizontal = !isWall(map, c.gx - 1, c.gz) && !isWall(map, c.gx + 1, c.gz);
      dummy.position.set(c.wx, 0.015, c.wz);
      dummy.rotation.set(0, horizontal ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      laneInst.setMatrixAt(i, dummy.matrix);
    });
    finalizeInst(group, laneInst);

    const wallSlots = collectWallSlots(map, cells).filter((s) => (s.gx + s.gz) % 2 === 0);
    if (wallSlots.length > 0) {
      const geo = new THREE.BoxGeometry(1.2, 0.14, 0.08);
      this.emergencyWallMat = new THREE.MeshBasicMaterial({ color: 0xff2222 });
      const inst = new THREE.InstancedMesh(geo, this.emergencyWallMat, wallSlots.length);
      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.position.set(s.x + nx * 0.045, 2.25, s.z + nz * 0.045);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }
  }

  private buildLevel94WheatField(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;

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
    p1.dispose();
    p2.dispose();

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
    finalizeInst(group, inst);

    const houseRoofCells: Array<{ wx: number; wz: number }> = [];
    const size = map.size;
    for (let gz = 2; gz < size - 2; gz++) {
      for (let gx = 2; gx < size - 2; gx++) {
        const i = gz * size + gx;
        if (map.zones[i] !== 6 || map.walls[i] !== 1) continue;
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
      finalizeInst(group, roofInst);
    }
  }

  private buildLevel3999ArcadeDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    rng: () => number,
  ): void {
    const wallSlots = collectWallSlots(map, cells).filter(
      (s) => (s.gx + s.gz) % 2 === 0 && rng() < 0.42,
    );
    if (wallSlots.length === 0) return;

    const dummy = new THREE.Object3D();
    const bodyGeo = new THREE.BoxGeometry(0.84, 1.88, 0.72);
    const deckGeo = new THREE.BoxGeometry(0.86, 0.12, 0.34);
    const screenGeo = new THREE.PlaneGeometry(0.62, 0.46);
    const marqueeGeo = new THREE.PlaneGeometry(0.74, 0.18);

    const bodyMat = applyPS1Material(
      new THREE.MeshLambertMaterial({ color: 0x1e1b4b, emissive: 0x0f0a2c, emissiveIntensity: 0.25 }),
    );
    const deckMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x0f172a }));
    this.crtScreenMat = new THREE.MeshBasicMaterial({ color: 0xec4899 });
    const marqueeMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

    const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, wallSlots.length);
    const deckInst = new THREE.InstancedMesh(deckGeo, deckMat, wallSlots.length);
    const scrInst = new THREE.InstancedMesh(screenGeo, this.crtScreenMat, wallSlots.length);
    const marqInst = new THREE.InstancedMesh(marqueeGeo, marqueeMat, wallSlots.length);

    wallSlots.forEach((s, i) => {
      const nx = Math.sin(s.rotY);
      const nz = Math.cos(s.rotY);
      const bx = s.x + nx * 0.38;
      const bz = s.z + nz * 0.38;

      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(bx, 0.94, bz);
      dummy.updateMatrix();
      bodyInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx + nx * 0.34, 0.92, bz + nz * 0.34);
      dummy.updateMatrix();
      deckInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx + nx * 0.37, 1.32, bz + nz * 0.37);
      dummy.updateMatrix();
      scrInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(bx + nx * 0.37, 1.75, bz + nz * 0.37);
      dummy.updateMatrix();
      marqInst.setMatrixAt(i, dummy.matrix);
    });

    finalizeInst(group, bodyInst);
    finalizeInst(group, deckInst);
    finalizeInst(group, scrInst);
    finalizeInst(group, marqInst);
  }

  private buildLevel188CourtyardDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length > 0) {
      const curbGeo = new THREE.BoxGeometry(cs, 0.18, 0.36);
      const curbMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xa2a59d, emissive: 0x1a1c18, emissiveIntensity: 0.14 }),
      );
      const inst = new THREE.InstancedMesh(curbGeo, curbMat, wallSlots.length);
      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.position.set(s.x + nx * 0.18, 0.09, s.z + nz * 0.18);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }

    const drainCells = collectOpenRoomCells(map, cells).filter((c) => c.gx % 4 === 0 && c.gz % 4 === 0);
    if (drainCells.length > 0) {
      const geo = new THREE.PlaneGeometry(0.85, 0.85);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({ color: 0x3b3e38 });
      const inst = new THREE.InstancedMesh(geo, mat, drainCells.length);
      drainCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.014, c.wz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }
  }

  private buildLevel4OfficeDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const paperCells = cells.filter(() => rng() < 0.09);
    if (paperCells.length > 0) {
      const geo = new THREE.PlaneGeometry(0.24, 0.32);
      geo.rotateX(-Math.PI / 2);
      const mat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xe5e7eb, emissive: 0x1f2937, emissiveIntensity: 0.15 }),
      );
      const inst = new THREE.InstancedMesh(geo, mat, paperCells.length);
      paperCells.forEach((c, i) => {
        dummy.position.set(c.wx + (rng() - 0.5) * (cs * 0.6), 0.014, c.wz + (rng() - 0.5) * (cs * 0.6));
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }

    const boardSlots = collectWallSlots(map, cells).filter((s) => (s.gx * 3 + s.gz) % 5 === 0);
    if (boardSlots.length > 0) {
      const frameGeo = new THREE.BoxGeometry(1.65, 0.96, 0.06);
      const frameMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x475569 }));
      const boardGeo = new THREE.PlaneGeometry(1.52, 0.84);
      const boardMat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xdbe4ec, emissive: 0x1c252d, emissiveIntensity: 0.18 }),
      );
      const frameInst = new THREE.InstancedMesh(frameGeo, frameMat, boardSlots.length);
      const boardInst = new THREE.InstancedMesh(boardGeo, boardMat, boardSlots.length);

      boardSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(s.x + nx * 0.035, 1.68, s.z + nz * 0.035);
        dummy.updateMatrix();
        frameInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(s.x + nx * 0.07, 1.68, s.z + nz * 0.07);
        dummy.updateMatrix();
        boardInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, frameInst);
      finalizeInst(group, boardInst);
    }
  }

  private buildLevel5HotelDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const runnerGeo = new THREE.PlaneGeometry(1.5, cs);
    runnerGeo.rotateX(-Math.PI / 2);
    const runnerMat = applyPS1Material(
      new THREE.MeshLambertMaterial({ color: 0x6b1024, emissive: 0x26060e, emissiveIntensity: 0.24 }),
    );
    const runnerInst = new THREE.InstancedMesh(runnerGeo, runnerMat, cells.length);
    cells.forEach((c, i) => {
      const horiz = !isWall(map, c.gx - 1, c.gz) && !isWall(map, c.gx + 1, c.gz);
      dummy.position.set(c.wx, 0.015, c.wz);
      dummy.rotation.set(0, horiz ? Math.PI / 2 : 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      runnerInst.setMatrixAt(i, dummy.matrix);
    });
    finalizeInst(group, runnerInst);

    const sconceSlots = collectWallSlots(map, cells).filter((s) => (s.gx + s.gz) % 2 === 0);
    if (sconceSlots.length > 0) {
      const plateGeo = new THREE.BoxGeometry(0.14, 0.34, 0.06);
      const plateMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x926b2a }));
      const shadeGeo = new THREE.CylinderGeometry(0.11, 0.07, 0.2, 6);
      const shadeMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });

      const plateInst = new THREE.InstancedMesh(plateGeo, plateMat, sconceSlots.length);
      const shadeInst = new THREE.InstancedMesh(shadeGeo, shadeMat, sconceSlots.length);

      sconceSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(s.x + nx * 0.04, 2.05, s.z + nz * 0.04);
        dummy.updateMatrix();
        plateInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(s.x + nx * 0.16, 2.18, s.z + nz * 0.16);
        dummy.updateMatrix();
        shadeInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, plateInst);
      finalizeInst(group, shadeInst);
    }
  }

  private buildLevel11CityDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const roadCells = collectOpenRoomCells(map, cells).filter((c) => (c.gx + c.gz) % 2 === 0);
    if (roadCells.length > 0) {
      const dashGeo = new THREE.PlaneGeometry(0.22, cs * 0.56);
      dashGeo.rotateX(-Math.PI / 2);
      const dashMat = new THREE.MeshBasicMaterial({ color: 0xd4a934 });
      const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, roadCells.length);
      roadCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.015, c.wz);
        dummy.rotation.set(0, c.gx % 2 === 0 ? 0 : Math.PI / 2, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, dashInst);
    }

    const lampSlots = collectWallSlots(map, cells).filter((s) => s.gx % 4 === 0 && s.gz % 4 === 0);
    if (lampSlots.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, 4.9, 6);
      const poleMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x2d3748 }));
      const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.0);
      const bulbGeo = new THREE.SphereGeometry(0.2, 6, 5);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });

      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampSlots.length);
      const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampSlots.length);
      const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampSlots.length);

      lampSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        const px = s.x + nx * 0.24;
        const pz = s.z + nz * 0.24;
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(px, 2.45, pz);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px + nx * 0.45, 4.85, pz + nz * 0.45);
        dummy.updateMatrix();
        armInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px + nx * 0.88, 4.72, pz + nz * 0.88);
        dummy.updateMatrix();
        bulbInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, poleInst);
      finalizeInst(group, armInst);
      finalizeInst(group, bulbInst);
    }
  }

  private buildLevel7FloodedDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const waterGeo = new THREE.PlaneGeometry(cs, cs);
    waterGeo.rotateX(-Math.PI / 2);
    this.oceanWaterMat = new THREE.MeshBasicMaterial({
      color: 0x0c4a6e,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const waterInst = new THREE.InstancedMesh(waterGeo, this.oceanWaterMat, cells.length);
    cells.forEach((c, i) => {
      dummy.position.set(c.wx, 0.14, c.wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      waterInst.setMatrixAt(i, dummy.matrix);
    });
    finalizeInst(group, waterInst);

    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length > 0) {
      const geo = new THREE.BoxGeometry(cs, 0.42, 0.06);
      const mat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0x102830, emissive: 0x06141a, emissiveIntensity: 0.16 }),
      );
      const inst = new THREE.InstancedMesh(geo, mat, wallSlots.length);
      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.position.set(s.x + nx * 0.03, 0.21, s.z + nz * 0.03);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }
  }

  private buildTheEndLibraryDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    rng: () => number,
  ): void {
    const wallSlots = collectWallSlots(map, cells).filter(
      (s) => (s.gx + s.gz) % 3 === 0 && rng() < 0.36,
    );
    if (wallSlots.length === 0) return;

    const dummy = new THREE.Object3D();
    const topGeo = new THREE.BoxGeometry(1.38, 0.08, 0.68);
    const legGeo = new THREE.BoxGeometry(1.26, 0.7, 0.56);
    const monGeo = new THREE.BoxGeometry(0.5, 0.42, 0.4);
    const scrGeo = new THREE.PlaneGeometry(0.38, 0.28);

    const woodMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x6e4d33 }));
    const legMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x4b3422 }));
    const monMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0xd6d3cd }));
    const scrMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

    const topInst = new THREE.InstancedMesh(topGeo, woodMat, wallSlots.length);
    const legInst = new THREE.InstancedMesh(legGeo, legMat, wallSlots.length);
    const monInst = new THREE.InstancedMesh(monGeo, monMat, wallSlots.length);
    const scrInst = new THREE.InstancedMesh(scrGeo, scrMat, wallSlots.length);

    wallSlots.forEach((s, i) => {
      const nx = Math.sin(s.rotY);
      const nz = Math.cos(s.rotY);
      const px = s.x + nx * 0.36;
      const pz = s.z + nz * 0.36;

      dummy.rotation.set(0, s.rotY, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.set(px, 0.74, pz);
      dummy.updateMatrix();
      topInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px, 0.35, pz);
      dummy.updateMatrix();
      legInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px - nx * 0.06, 0.99, pz - nz * 0.06);
      dummy.updateMatrix();
      monInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(px + nx * 0.15, 1.0, pz + nz * 0.15);
      dummy.updateMatrix();
      scrInst.setMatrixAt(i, dummy.matrix);
    });

    finalizeInst(group, topInst);
    finalizeInst(group, legInst);
    finalizeInst(group, monInst);
    finalizeInst(group, scrInst);
  }

  private buildLevel9SuburbsDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const roadCells = collectOpenRoomCells(map, cells).filter((c) => (c.gx + c.gz) % 2 === 0);
    if (roadCells.length > 0) {
      const dashGeo = new THREE.PlaneGeometry(0.18, cs * 0.5);
      dashGeo.rotateX(-Math.PI / 2);
      const dashMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8 });
      const dashInst = new THREE.InstancedMesh(dashGeo, dashMat, roadCells.length);
      roadCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.015, c.wz);
        dummy.rotation.set(0, c.gz % 2 === 0 ? Math.PI / 2 : 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        dashInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, dashInst);
    }

    const lampSlots = collectWallSlots(map, cells).filter((s) => s.gx % 4 === 0 && s.gz % 4 === 0);
    if (lampSlots.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.075, 0.1, 5.4, 6);
      const poleMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x242b38 }));
      const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.05);
      const bulbGeo = new THREE.SphereGeometry(0.22, 7, 6);
      const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfcd34d });

      const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampSlots.length);
      const armInst = new THREE.InstancedMesh(armGeo, poleMat, lampSlots.length);
      const bulbInst = new THREE.InstancedMesh(bulbGeo, bulbMat, lampSlots.length);

      lampSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        const px = s.x + nx * 0.22;
        const pz = s.z + nz * 0.22;
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);

        dummy.position.set(px, 2.7, pz);
        dummy.updateMatrix();
        poleInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px + nx * 0.48, 5.35, pz + nz * 0.48);
        dummy.updateMatrix();
        armInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px + nx * 0.92, 5.2, pz + nz * 0.92);
        dummy.updateMatrix();
        bulbInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, poleInst);
      finalizeInst(group, armInst);
      finalizeInst(group, bulbInst);
    }
  }

  private buildLevel33MallDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    cs: number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const inlayCells = collectOpenRoomCells(map, cells).filter((c) => c.gx % 3 === 0 && c.gz % 3 === 0);
    if (inlayCells.length > 0) {
      const geo = new THREE.RingGeometry(cs * 0.22, cs * 0.34, 4);
      geo.rotateX(-Math.PI / 2);
      const mat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xa68964, emissive: 0x261c10, emissiveIntensity: 0.2 }),
      );
      const inst = new THREE.InstancedMesh(geo, mat, inlayCells.length);
      inlayCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.015, c.wz);
        dummy.rotation.set(0, Math.PI / 4, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }

    const wallSlots = collectWallSlots(map, cells);
    if (wallSlots.length > 0) {
      const geo = new THREE.BoxGeometry(cs, 0.09, 0.05);
      this.mallNeonMat = new THREE.MeshBasicMaterial({ color: 0xfde68a });
      const inst = new THREE.InstancedMesh(geo, this.mallNeonMat, wallSlots.length);
      wallSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        dummy.position.set(s.x + nx * 0.03, 2.85, s.z + nz * 0.03);
        dummy.rotation.set(0, s.rotY, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }
  }

  private buildLevel150SunroomDecor(
    group: THREE.Group,
    map: BackroomsMap,
    cells: WalkableCell[],
    rng: () => number,
  ): void {
    if (cells.length === 0) return;
    const dummy = new THREE.Object3D();

    const stoneCells = collectOpenRoomCells(map, cells).filter((c) => (c.gx + c.gz) % 2 === 0);
    if (stoneCells.length > 0) {
      const geo = new THREE.CircleGeometry(0.62, 7);
      geo.rotateX(-Math.PI / 2);
      const mat = applyPS1Material(
        new THREE.MeshLambertMaterial({ color: 0xf3ead0, emissive: 0x3b351e, emissiveIntensity: 0.2 }),
      );
      const inst = new THREE.InstancedMesh(geo, mat, stoneCells.length);
      stoneCells.forEach((c, i) => {
        dummy.position.set(c.wx, 0.015, c.wz);
        dummy.rotation.set(0, rng() * Math.PI, 0);
        dummy.scale.set(1, 1, 0.82);
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, inst);
    }

    const flowerSlots = collectWallSlots(map, cells).filter((s) => (s.gx + s.gz) % 2 === 0 && rng() < 0.68);
    if (flowerSlots.length > 0) {
      const stemGeo = new THREE.CylinderGeometry(0.045, 0.065, 2.0, 5);
      const stemMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x4d7c0f }));
      const petalGeo = new THREE.CylinderGeometry(0.42, 0.36, 0.1, 9);
      petalGeo.rotateX(Math.PI / 2);
      const petalMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const coreGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.14, 8);
      coreGeo.rotateX(Math.PI / 2);
      const coreMat = applyPS1Material(new THREE.MeshLambertMaterial({ color: 0x451a03 }));

      const stemInst = new THREE.InstancedMesh(stemGeo, stemMat, flowerSlots.length);
      const petalInst = new THREE.InstancedMesh(petalGeo, petalMat, flowerSlots.length);
      const coreInst = new THREE.InstancedMesh(coreGeo, coreMat, flowerSlots.length);

      flowerSlots.forEach((s, i) => {
        const nx = Math.sin(s.rotY);
        const nz = Math.cos(s.rotY);
        const px = s.x + nx * 0.28;
        const pz = s.z + nz * 0.28;
        const sc = 0.78 + rng() * 0.36;

        dummy.position.set(px, 1.0 * sc, pz);
        dummy.rotation.set(0, s.rotY, (rng() - 0.5) * 0.08);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        stemInst.setMatrixAt(i, dummy.matrix);

        dummy.position.set(px + nx * 0.06, 2.0 * sc, pz + nz * 0.06);
        dummy.rotation.set(-0.2, s.rotY, 0);
        dummy.updateMatrix();
        petalInst.setMatrixAt(i, dummy.matrix);
        coreInst.setMatrixAt(i, dummy.matrix);
      });
      finalizeInst(group, stemInst);
      finalizeInst(group, petalInst);
      finalizeInst(group, coreInst);
    }
  }

  update(timeSec: number): void {
    this.wheatTimeUniform.value = timeSec;
    if (this.poolWaterMat) {
      this.poolWaterMat.opacity = 0.29 + Math.sin(timeSec * 2.1) * 0.06;
    }
    if (this.oceanWaterMat) {
      this.oceanWaterMat.opacity = 0.44 + Math.sin(timeSec * 1.4) * 0.05;
    }
    if (this.crtScreenMat) {
      const staticPulse = Math.sin(timeSec * 11);
      this.crtScreenMat.color.setHex(
        staticPulse > 0.3 ? 0x38bdf8 : staticPulse > -0.3 ? 0xec4899 : 0xa855f7,
      );
    }
    if (this.emergencyWallMat) {
      this.emergencyWallMat.color.setHex(Math.sin(timeSec * 7.5) > 0 ? 0xff2222 : 0x5c0606);
    }
    if (this.mallNeonMat) {
      const hum = Math.sin(timeSec * 23) * Math.sin(timeSec * 7.3);
      this.mallNeonMat.color.setHex(hum > 0.9 ? 0xf59e0b : 0xfde68a);
    }
  }
}
