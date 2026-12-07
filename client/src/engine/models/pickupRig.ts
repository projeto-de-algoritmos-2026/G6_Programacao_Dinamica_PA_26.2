import * as THREE from 'three';
import { RARITY_COLORS, type Rarity, type SpriteType, type WeaponId } from '@spritebreach/shared';
import { applyPS1Material } from '../PS1Renderer.js';
import {
  getCachedPS1Lambert,
  gltfCache,
  normalizeModelToMaxDim,
  stylizePS1Model,
} from './assetCache.js';
import { buildWeapon3D } from './playerRig.js';
import { buildRadio3D } from './radioModels.js';
import { createSpriteRig } from './spriteRig.js';

// ============================================================================
// 4. PICKUPS NO CHÃO (Armas .glb + Props .glb + Sprites Vivos)
// ============================================================================

export interface WorldPickupRig {
  root: THREE.Group;
  update: (dtSec: number, timeSec: number, isSleeping?: boolean, aiState?: string) => void;
}

// Geometrias e materiais compartilhados para pickups (ZERO alocação/recompilação de shader ao pegar/dropar!)
const sharedShadowGeoSmall = new THREE.CircleGeometry(0.24, 10);
const sharedShadowGeoLarge = new THREE.CircleGeometry(0.34, 12);
const sharedShadowMat = new THREE.MeshBasicMaterial({
  color: 0x050507,
  transparent: true,
  opacity: 0.42,
  depthWrite: false,
});
const sharedHaloGeoSmall = new THREE.RingGeometry(0.18, 0.21, 12);
const sharedHaloGeoRadio = new THREE.RingGeometry(0.24, 0.28, 14);
export function createWorldPickupRig(
  kind: 'loot' | 'weapon' | 'ammo',
  catalogId: string,
  rarity: Rarity,
  weaponId?: WeaponId,
  spriteType?: string,
): WorldPickupRig {
  const root = new THREE.Group();
  const color = new THREE.Color(RARITY_COLORS[rarity] || '#9ca3af');
  const isRadio = catalogId.startsWith('radio_');

  // Sombra de contato discreta no chão (geometria/material compartilhados)
  const shadow = new THREE.Mesh(
    isRadio || kind === 'weapon' ? sharedShadowGeoLarge : sharedShadowGeoSmall,
    sharedShadowMat,
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  root.add(shadow);

  // Anel de raridade ultra-sutil e fino no chão
  const subtleHaloMat = new THREE.MeshBasicMaterial({
    color: isRadio ? 0xf59e0b : color,
    transparent: true,
    opacity: isRadio ? 0.28 : kind === 'weapon' ? 0.2 : 0.14,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const subtleHalo = new THREE.Mesh(
    isRadio ? sharedHaloGeoRadio : sharedHaloGeoSmall,
    subtleHaloMat,
  );
  subtleHalo.rotation.x = -Math.PI / 2;
  subtleHalo.position.y = 0.018;
  root.add(subtleHalo);

  if (kind === 'loot' && spriteType) {
    const spriteRig = createSpriteRig(spriteType as SpriteType);
    spriteRig.root.position.y = 0.02;
    root.add(spriteRig.root);
    const phase = Math.random() * Math.PI * 2;
    return {
      root,
      update(dtSec, timeSec, isSleeping = false, aiState = 'idle') {
        spriteRig.update(timeSec, phase, false, isSleeping, aiState);
        if (!isSleeping && aiState === 'idle') {
          spriteRig.root.rotation.y += dtSec * 0.55;
        }
        subtleHaloMat.opacity = isSleeping ? 0.08 : 0.16 + Math.sin(timeSec * 2.4 + phase) * 0.06;
      },
    };
  }

  const propHolder = new THREE.Group();
  root.add(propHolder);

  const seedRot = Math.random() * Math.PI * 2;
  const phase = Math.random() * Math.PI * 2;

  if (kind === 'ammo') {
    const crateMat = getCachedPS1Lambert(0x3f4f36);
    const lidMat = getCachedPS1Lambert(0x2f3b28);
    const brassMat = getCachedPS1Lambert(0xd9a441);
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.2, 0.22), crateMat);
    body.position.y = 0.1;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.24), lidMat);
    lid.position.y = 0.21;
    const latch = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 0.25), brassMat);
    latch.position.y = 0.16;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.035, 0.225), brassMat);
    stripe.position.y = 0.11;
    propHolder.add(body, lid, latch, stripe);
    propHolder.rotation.y = seedRot;
    subtleHaloMat.color.setHex(0xeab308);
    return {
      root,
      update(_dtSec, timeSec) {
        subtleHaloMat.opacity = 0.16 + Math.sin(timeSec * 2.5 + phase) * 0.07;
      },
    };
  }

  if (kind === 'weapon') {
    const gun = buildWeapon3D(weaponId || 'rifle', rarity);
    gun.scale.setScalar(1.05);
    gun.rotation.z = Math.PI / 2;
    propHolder.position.y = 0.11;
    propHolder.rotation.y = seedRot;
    propHolder.add(gun);

    return {
      root,
      update(_dtSec, timeSec) {
        subtleHaloMat.opacity = 0.14 + Math.sin(timeSec * 2.0 + phase) * 0.08;
      },
    };
  }

  if (isRadio) {
    // ZERO PointLight dentro do pickup (a luz quente do rádio mais próximo é controlada
    // por uma única PointLight reutilizável no GameEngine — elimina 100% o lag spike ao coletar!)
    const radioMesh = buildRadio3D(catalogId);
    propHolder.position.y = 0.02;
    propHolder.rotation.y = seedRot;
    propHolder.add(radioMesh.group);
    subtleHaloMat.color.setHex(radioMesh.glowHexA);

    return {
      root,
      update(dtSec, timeSec) {
        const flicker = 0.85 + Math.sin(timeSec * 19.0 + phase) * 0.1 + Math.sin(timeSec * 4.3) * 0.12;
        radioMesh.dialMat.color.setHex(flicker > 0.9 ? radioMesh.glowHexB : radioMesh.glowHexA);
        subtleHaloMat.opacity = 0.2 + Math.sin(timeSec * 2.6 + phase) * 0.09;
        if (radioMesh.spinParts) {
          for (const sp of radioMesh.spinParts) {
            sp.obj.rotation[sp.axis] += dtSec * sp.speed;
          }
        }
        if (radioMesh.bobParts) {
          for (const bp of radioMesh.bobParts) {
            bp.obj.position.y = bp.baseY + Math.sin(timeSec * bp.speed + phase + bp.offset) * bp.amp;
          }
        }
        if (radioMesh.swingPivot) {
          radioMesh.swingPivot.rotation.z = Math.sin(timeSec * 1.15 + phase) * 0.09;
          radioMesh.swingPivot.rotation.x = Math.cos(timeSec * 0.78 + phase) * 0.045;
        }
      },
    };
  }

  // Relíquia / consumível temático apoiado discretamente no chão
  const relic = buildRelic3D(catalogId, color);
  propHolder.position.y = 0.02;
  propHolder.rotation.y = seedRot;
  propHolder.add(relic);

  const glintMat = new THREE.SpriteMaterial({
    color,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const glint = new THREE.Sprite(glintMat);
  glint.scale.set(0.1, 0.1, 1);
  glint.position.set(0, 0.22, 0);
  root.add(glint);

  return {
    root,
    update(_dtSec, timeSec) {
      const pulse = 0.5 + 0.5 * Math.sin(timeSec * 2.2 + phase);
      subtleHaloMat.opacity = 0.1 + pulse * 0.1;
      glintMat.opacity = 0.12 + pulse * 0.24;
      const gs = 0.075 + pulse * 0.045;
      glint.scale.set(gs, gs, 1);
    },
  };
}


function buildRelic3D(catalogId: string, rarityColor: THREE.Color): THREE.Group {
  const g = new THREE.Group();

  if (catalogId === 'almond_water') {
    const gltf = gltfCache.get('prop_almond');
    if (gltf) {
      const m = gltf.scene.clone(true);
      normalizeModelToMaxDim(m, 0.34);
      stylizePS1Model(m, { tintColor: 0xbae6fd });
      m.position.y = 0.16;
      g.add(m);
      return g;
    }
  }
  if (catalogId === 'industrial_battery') {
    const gltf = gltfCache.get('prop_battery');
    if (gltf) {
      const m = gltf.scene.clone(true);
      normalizeModelToMaxDim(m, 0.36);
      stylizePS1Model(m, { tintColor: 0x94a3b8 });
      m.position.y = 0.16;
      g.add(m);
      return g;
    }
  }
  if (catalogId === 'vhs_tape') {
    const casing = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.048, 0.2),
      getCachedPS1Lambert(0x18181b),
    );
    casing.position.y = 0.024;
    const label = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.052, 0.06),
      getCachedPS1Lambert(0xd6d3d1),
    );
    label.position.set(0, 0.026, -0.045);
    g.add(casing, label);
    return g;
  }
  if (catalogId === 'fluorescent_bulb') {
    const tube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.026, 0.026, 0.56, 8),
      new THREE.MeshBasicMaterial({ color: 0xfef9c3 }),
    );
    tube.rotation.z = Math.PI / 2;
    tube.position.y = 0.03;
    const capMat = getCachedPS1Lambert(0x71717a);
    for (const sx of [-0.28, 0.28]) {
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.029, 0.029, 0.04, 8), capMat);
      cap.rotation.z = Math.PI / 2;
      cap.position.set(sx, 0.03, 0);
      g.add(cap);
    }
    g.add(tube);
    return g;
  }
  if (catalogId === 'office_keycard') {
    const card = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.012, 0.14),
      getCachedPS1Lambert(0xe7e5d0),
    );
    card.position.y = 0.012;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(0.222, 0.014, 0.03),
      getCachedPS1Lambert(0xa16207),
    );
    stripe.position.set(0, 0.013, -0.035);
    g.add(card, stripe);
    return g;
  }
  if (catalogId === 'rusty_toolbox') {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.18, 0.22),
      getCachedPS1Lambert(0x7c2d12),
    );
    box.position.y = 0.09;
    const lid = new THREE.Mesh(
      new THREE.BoxGeometry(0.44, 0.04, 0.24),
      getCachedPS1Lambert(0x9a3412),
    );
    lid.position.y = 0.19;
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.025, 0.03),
      getCachedPS1Lambert(0x52525b),
    );
    handle.position.y = 0.24;
    g.add(box, lid, handle);
    return g;
  }
  if (catalogId === 'pipe_valve') {
    const mat = getCachedPS1Lambert(0x991b1b);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.028, 6, 12), mat);
    wheel.rotation.x = Math.PI / 2;
    wheel.position.y = 0.045;
    const spoke1 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.025, 0.025), mat);
    spoke1.position.y = 0.045;
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 0.3), mat);
    spoke2.position.y = 0.045;
    const nut = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.06, 6),
      getCachedPS1Lambert(0x52525b),
    );
    nut.position.y = 0.05;
    g.add(wheel, spoke1, spoke2, nut);
    return g;
  }
  if (catalogId === 'pool_tile_relic') {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.035, 0.28),
      getCachedPS1Lambert(0x67e8f9),
    );
    tile.position.y = 0.022;
    const groove = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.04, 0.24),
      getCachedPS1Lambert(0x22d3ee),
    );
    groove.position.y = 0.024;
    g.add(tile, groove);
    return g;
  }
  if (catalogId === 'party_mask') {
    const face = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.16, 0.03, 12),
      getCachedPS1Lambert(0xd9b32b),
    );
    face.position.y = 0.02;
    const darkMat = new THREE.MeshBasicMaterial({ color: 0x450a0a });
    for (const sx of [-0.05, 0.05]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.036, 0.055), darkMat);
      eye.position.set(sx, 0.022, -0.04);
      g.add(eye);
    }
    const grin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.036, 0.026), darkMat);
    grin.position.set(0, 0.022, 0.055);
    g.add(face, grin);
    return g;
  }
  if (catalogId === 'hospital_dossier') {
    const folder = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.032, 0.36),
      getCachedPS1Lambert(0xd6c7a9),
    );
    folder.position.y = 0.018;
    const stamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.036, 0.06),
      getCachedPS1Lambert(0xb91c1c),
    );
    stamp.position.set(0.02, 0.02, -0.04);
    g.add(folder, stamp);
    return g;
  }
  if (catalogId === 'old_polaroid') {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.2, 0.012, 0.24),
      getCachedPS1Lambert(0xe7e5e4),
    );
    frame.position.y = 0.01;
    const photo = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.015, 0.16),
      getCachedPS1Lambert(0x3f4e45),
    );
    photo.position.set(0, 0.011, -0.02);
    g.add(frame, photo);
    return g;
  }
  if (catalogId === 'wheat_talisman') {
    const stalkMat = getCachedPS1Lambert(0xc29b38);
    for (let i = -2; i <= 2; i++) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.42, 5), stalkMat);
      stalk.rotation.z = Math.PI / 2;
      stalk.rotation.y = i * 0.12;
      stalk.position.set(0, 0.035 + Math.abs(i) * 0.008, i * 0.018);
      g.add(stalk);
    }
    const tie = new THREE.Mesh(
      new THREE.CylinderGeometry(0.048, 0.048, 0.04, 8),
      getCachedPS1Lambert(0x5c3a21),
    );
    tie.rotation.z = Math.PI / 2;
    tie.position.y = 0.042;
    g.add(tie);
    return g;
  }
  if (catalogId === 'crt_capacitor') {
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.045, 0.24, 8),
      getCachedPS1Lambert(0x27272a),
    );
    glass.rotation.z = Math.PI / 2;
    glass.position.y = 0.1;
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xdc2626 }),
    );
    core.position.set(0.09, 0.1, 0);
    g.add(glass, core);
    return g;
  }
  if (catalogId === 'courtyard_key') {
    const brass = getCachedPS1Lambert(0xb59449);
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.015, 6, 10), brass);
    bow.rotation.x = Math.PI / 2;
    bow.position.set(-0.11, 0.022, 0);
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.024), brass);
    shaft.position.set(0.03, 0.022, 0);
    const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.02, 0.055), brass);
    tooth.position.set(0.1, 0.022, 0.032);
    const tag = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.016, 0.075),
      getCachedPS1Lambert(0x334155),
    );
    tag.position.set(-0.22, 0.018, 0.04);
    tag.rotation.y = 0.35;
    g.add(bow, shaft, tooth, tag);
    return g;
  }
  if (catalogId === 'porch_lantern') {
    const iron = getCachedPS1Lambert(0x27272a);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.095, 0.04, 8), iron);
    base.position.y = 0.02;
    const glass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.065, 0.06, 0.16, 8),
      new THREE.MeshBasicMaterial({ color: 0xfcd34d }),
    );
    glass.position.y = 0.12;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.075, 8), iron);
    cap.position.y = 0.235;
    g.add(base, glass, cap);
    return g;
  }
  if (catalogId === 'faded_receipt') {
    const paper = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.012, 0.24),
      getCachedPS1Lambert(0xe8dcc2),
    );
    paper.position.y = 0.012;
    const ink = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.014, 0.15),
      getCachedPS1Lambert(0x78654d),
    );
    ink.position.y = 0.013;
    g.add(paper, ink);
    return g;
  }
  if (catalogId === 'gilded_sundial') {
    const gold = getCachedPS1Lambert(0xd4a13e);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.032, 12), gold);
    disc.position.y = 0.018;
    const gnomon = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.14, 4), gold);
    gnomon.position.set(0, 0.08, -0.02);
    gnomon.rotation.x = 0.45;
    g.add(disc, gnomon);
    return g;
  }

  // Fallback (Cubo Liminal etc.) — relíquia geométrica sutil apoiada no chão
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.15, 0),
    applyPS1Material(new THREE.MeshLambertMaterial({ color: rarityColor })),
  );
  core.position.y = 0.16;
  const cage = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.28, 0.28),
    new THREE.MeshBasicMaterial({ color: rarityColor, wireframe: true, transparent: true, opacity: 0.55 }),
  );
  cage.position.y = 0.16;
  g.add(core, cage);
  return g;
}

