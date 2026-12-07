import type { EntityKind } from '@spritebreach/shared';
import type { SoundId } from './AudioEngine.js';

export interface EntityVocalProfile {
  sounds: readonly SoundId[];
  idleSounds?: readonly SoundId[];
  chaseSounds?: readonly SoundId[];
  attackSounds?: readonly SoundId[];
  deathSounds?: readonly SoundId[];
  chaseRate: number;
  patrolRate: number;
  chaseVol?: number;
  patrolVol?: number;
  maxDist?: number;
  refDist?: number;
}

export interface EntityStepProfile {
  pool: readonly SoundId[];
  chaseRate: number;
  patrolRate: number;
  chaseVol?: number;
  patrolVol?: number;
}

/** Catálogo 1:1 de vocalizações espaciais únicas para todas as 42 espécies das Backrooms. */
export const ENTITY_VOCAL_CFG: Record<EntityKind, EntityVocalProfile> = (() => {
  const base: Record<EntityKind, EntityVocalProfile> = {
  // 12 espécies originais (cada uma com arquivo próprio dedicado!)
  bacteria: { sounds: ['ent_bacteria_1', 'ent_bacteria_2'], chaseRate: 1.04, patrolRate: 0.86 },
  camhead: { sounds: ['ent_camhead'], chaseRate: 1.12, patrolRate: 0.94, maxDist: 34 },
  watcher: { sounds: ['ent_watcher'], chaseRate: 0.92, patrolRate: 0.84, maxDist: 34 },
  mannequin: { sounds: ['ent_mannequin'], chaseRate: 1.14, patrolRate: 0.96, chaseVol: 0.85, patrolVol: 0.35 },
  partygoer: { sounds: ['ent_partygoer'], chaseRate: 1.1, patrolRate: 0.9 },
  smiler: { sounds: ['ent_smiler_1', 'ent_smiler_2'], chaseRate: 0.98, patrolRate: 0.82 },
  glitch_phantom: { sounds: ['ent_glitch_phantom'], chaseRate: 1.14, patrolRate: 0.95 },
  the_locust: { sounds: ['ent_the_locust'], chaseRate: 1.16, patrolRate: 0.92 },
  shadow_crowd: { sounds: ['ent_shadow_crowd'], chaseRate: 1.08, patrolRate: 0.88, patrolVol: 0.52 },
  inverted_crawler: { sounds: ['ent_inverted_crawler'], chaseRate: 1.18, patrolRate: 0.94 },
  boiled_one: { sounds: ['ent_boiled'], chaseRate: 0.98, patrolRate: 0.86, maxDist: 38, refDist: 5.0 },
  kunekune: { sounds: ['ent_kunekune'], chaseRate: 1.12, patrolRate: 0.92, maxDist: 36 },

  // 30 espécies adicionais (todas com asset .mp3 original e assinatura acústica distinta!)
  skin_stealer: { sounds: ['ent_skin_stealer'], chaseRate: 1.15, patrolRate: 0.92 },
  clump: { sounds: ['ent_clump'], chaseRate: 1.16, patrolRate: 0.88 },
  drowned_husk: { sounds: ['ent_drowned_husk'], chaseRate: 1.08, patrolRate: 0.88 },
  false_hydra: { sounds: ['ent_false_hydra'], chaseRate: 1.06, patrolRate: 0.94, maxDist: 38, refDist: 5.0, patrolVol: 0.62 },
  wretch: { sounds: ['ent_wretch'], chaseRate: 1.14, patrolRate: 0.92 },
  hound: { sounds: ['ent_hound'], chaseRate: 1.14, patrolRate: 0.92 },
  party_host: { sounds: ['ent_party_host'], chaseRate: 1.06, patrolRate: 0.9, maxDist: 38, refDist: 5.2 },
  cartoon_cat: { sounds: ['ent_cartoon_cat'], chaseRate: 1.12, patrolRate: 0.94, maxDist: 34 },
  bridge_worm: { sounds: ['ent_bridge_worm'], chaseRate: 1.14, patrolRate: 0.86, patrolVol: 0.55, maxDist: 32 },
  vita_mimic: { sounds: ['ent_vita_mimic'], chaseRate: 1.16, patrolRate: 0.92, patrolVol: 0.42 },
  animation_head: { sounds: ['ent_animation_head'], chaseRate: 1.15, patrolRate: 0.92 },
  siren_head: { sounds: ['ent_siren_head'], chaseRate: 1.04, patrolRate: 0.92, chaseVol: 1.0, patrolVol: 0.72, maxDist: 54, refDist: 7.5 },
  kitty_stalker: { sounds: ['ent_kitty_stalker'], chaseRate: 1.08, patrolRate: 0.96, chaseVol: 0.62, patrolVol: 0.34, maxDist: 30 },
  porcelain_spider: { sounds: ['ent_porcelain_spider'], chaseRate: 1.18, patrolRate: 0.96 },
  stitched_plush: { sounds: ['ent_stitched_plush'], chaseRate: 1.12, patrolRate: 0.88, patrolVol: 0.46 },
  hollow_faceling: { sounds: ['ent_hollow_faceling'], chaseRate: 1.14, patrolRate: 0.92 },
  alternate_stalker: { sounds: ['ent_alternate_stalker'], chaseRate: 1.08, patrolRate: 0.92, patrolVol: 0.5, maxDist: 34 },
  malo_entity: { sounds: ['ent_malo_entity'], chaseRate: 1.1, patrolRate: 0.96, chaseVol: 0.82, patrolVol: 0.46, maxDist: 32 },
  teke_teke: { sounds: ['ent_teke_teke'], chaseRate: 1.16, patrolRate: 0.96 },
  duller: { sounds: ['ent_duller'], chaseRate: 1.1, patrolRate: 0.9, patrolVol: 0.42 },
  scp_939: { sounds: ['ent_scp_939'], chaseRate: 1.12, patrolRate: 0.96, patrolVol: 0.58, maxDist: 36 },
  the_rake: { sounds: ['ent_the_rake'], chaseRate: 1.16, patrolRate: 0.94 },
  scp_610: { sounds: ['ent_scp_610'], chaseRate: 1.08, patrolRate: 0.9, maxDist: 34 },
  road_stalker: { sounds: ['ent_road_stalker'], chaseRate: 1.06, patrolRate: 0.88, chaseVol: 0.94, patrolVol: 0.54, maxDist: 40, refDist: 5.5 },
  deathmoth_queen: { sounds: ['ent_deathmoth_queen'], chaseRate: 1.16, patrolRate: 0.94, maxDist: 34 },
  tiny_leviathan: { sounds: ['ent_tiny_leviathan'], chaseRate: 1.06, patrolRate: 0.92, chaseVol: 1.0, patrolVol: 0.74, maxDist: 56, refDist: 8.0 },
  ningen: { sounds: ['ent_ningen'], chaseRate: 1.08, patrolRate: 0.94, chaseVol: 0.96, patrolVol: 0.65, maxDist: 48, refDist: 6.5 },
  abyssal_angler: { sounds: ['ent_abyssal_angler'], chaseRate: 1.14, patrolRate: 0.92, patrolVol: 0.52 },
  scp_3199: { sounds: ['ent_scp_3199'], chaseRate: 1.18, patrolRate: 0.96 },
  wendigo: { sounds: ['ent_wendigo'], chaseRate: 1.1, patrolRate: 0.94, chaseVol: 0.96, patrolVol: 0.6, maxDist: 44, refDist: 5.5 },
  weeping_angel: { sounds: ['ent_weeping_angel'], chaseRate: 1.08, patrolRate: 0.9, chaseVol: 0.92, patrolVol: 0.46, maxDist: 38, refDist: 5.0 },
  sleep_reaper: { sounds: ['ent_sleep_reaper'], chaseRate: 1.05, patrolRate: 0.88, chaseVol: 0.96, patrolVol: 0.58, maxDist: 44, refDist: 5.5 },
  night_ghoul: { sounds: ['ent_night_ghoul'], chaseRate: 1.16, patrolRate: 0.92, maxDist: 34 },
  memory_phantom: { sounds: ['ent_memory_phantom'], chaseRate: 1.04, patrolRate: 0.92, chaseVol: 0.86, patrolVol: 0.56, maxDist: 38 },
  mall_skeleton: { sounds: ['ent_mall_skeleton'], chaseRate: 1.18, patrolRate: 0.94, maxDist: 34 },
  atrium_mimic: { sounds: ['ent_atrium_mimic'], chaseRate: 1.14, patrolRate: 0.9, chaseVol: 0.94, patrolVol: 0.32, maxDist: 32 },
  sun_scarecrow: { sounds: ['ent_sun_scarecrow'], chaseRate: 1.16, patrolRate: 0.92, chaseVol: 0.92, patrolVol: 0.48, maxDist: 36 },
  venus_maw: { sounds: ['ent_venus_maw'], chaseRate: 1.12, patrolRate: 0.88, chaseVol: 0.95, patrolVol: 0.5, maxDist: 34 },
  sun_mantis: { sounds: ['ent_sun_mantis'], chaseRate: 1.2, patrolRate: 0.96, chaseVol: 0.9, patrolVol: 0.52, maxDist: 36 },
  };

  // Enriquece TODAS as 51 espécies com pools distintos de idle/espreita, caça, ataque e morte!
  const playfulKinds = new Set<EntityKind>(['partygoer', 'party_host', 'kitty_stalker', 'stitched_plush', 'malo_entity', 'cartoon_cat', 'smiler']);
  const insectBoneKinds = new Set<EntityKind>(['the_locust', 'porcelain_spider', 'sun_mantis', 'deathmoth_queen', 'mall_skeleton', 'mannequin', 'inverted_crawler', 'scp_3199']);
  const analogGhostKinds = new Set<EntityKind>(['road_stalker', 'alternate_stalker', 'boiled_one', 'camhead', 'glitch_phantom', 'shadow_crowd', 'duller', 'watcher', 'memory_phantom', 'sleep_reaper', 'weeping_angel', 'kunekune', 'animation_head']);
  const wetAbyssKinds = new Set<EntityKind>(['clump', 'drowned_husk', 'false_hydra', 'scp_610', 'bridge_worm', 'tiny_leviathan', 'ningen', 'abyssal_angler', 'venus_maw']);
  const clawPredatorKinds = new Set<EntityKind>(['malo_entity', 'hound', 'the_rake', 'wendigo', 'scp_939', 'vita_mimic', 'teke_teke', 'night_ghoul', 'wretch', 'skin_stealer', 'bacteria', 'cartoon_cat', 'sun_mantis']);

  for (const kind of Object.keys(base) as EntityKind[]) {
    const p = base[kind];
    if (playfulKinds.has(kind)) {
      p.idleSounds = ['ent_idle_giggle', 'ent_idle_breath'];
      p.chaseSounds = ['ent_chase_screech_2', 'ent_chase_roar_2'];
      p.attackSounds = ['ent_attack_slash', 'ent_attack_bite'];
      p.deathSounds = ['ent_death_shriek', 'ent_death_groan'];
    } else if (insectBoneKinds.has(kind)) {
      p.idleSounds = ['ent_idle_click', 'ent_idle_scrape'];
      p.chaseSounds = ['ent_chase_screech_1', 'ent_chase_screech_2'];
      p.attackSounds = ['ent_attack_bite', 'ent_attack_slash'];
      p.deathSounds = ['ent_death_shriek', 'ent_death_dissolve'];
    } else if (analogGhostKinds.has(kind)) {
      p.idleSounds = ['ent_idle_hum', 'ent_idle_scrape', 'ent_idle_breath'];
      p.chaseSounds = ['ent_chase_screech_1', 'ent_chase_roar_2'];
      p.attackSounds = ['ent_attack_slam', 'ent_attack_slash'];
      p.deathSounds = ['ent_death_dissolve', 'ent_death_shriek'];
    } else if (wetAbyssKinds.has(kind)) {
      p.idleSounds = ['ent_idle_breath', 'ent_idle_hum'];
      p.chaseSounds = ['ent_chase_roar_1', 'ent_chase_roar_2'];
      p.attackSounds = ['ent_attack_bite', 'ent_attack_slam'];
      p.deathSounds = ['ent_death_groan', 'ent_death_dissolve'];
    } else if (clawPredatorKinds.has(kind)) {
      p.idleSounds = ['ent_idle_breath', 'ent_idle_scrape'];
      p.chaseSounds = ['ent_chase_roar_1', 'ent_chase_roar_2'];
      p.attackSounds = ['ent_attack_slash', 'ent_attack_bite'];
      p.deathSounds = ['ent_death_groan', 'ent_death_shriek'];
    } else {
      p.idleSounds = ['ent_idle_breath', 'ent_idle_hum'];
      p.chaseSounds = ['ent_chase_roar_1', 'ent_chase_screech_2'];
      p.attackSounds = ['ent_attack_slam', 'ent_attack_bite'];
      p.deathSounds = ['ent_death_groan', 'ent_death_dissolve'];
    }
  }
  return base;
})();

/** Perfis de passos / locomoção 3D diferenciados para cada espécie terrestre/aquática. */
export const ENTITY_STEP_CFG: Partial<Record<EntityKind, EntityStepProfile>> = {
  // Ossos secos / madeira / porcelana / articulações quebradas
  mannequin: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.24, patrolRate: 1.0 },
  wendigo: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.18, patrolRate: 0.94, patrolVol: 0.42 },
  wretch: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.26, patrolRate: 1.0 },
  skin_stealer: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.12, patrolRate: 0.88, patrolVol: 0.36 },
  hollow_faceling: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.2, patrolRate: 0.9 },
  scp_3199: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.32, patrolRate: 1.04 },
  vita_mimic: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.22, patrolRate: 0.86, patrolVol: 0.28 },

  // Skitter rápido (aranhas, quadrúpedes, rastejantes)
  inverted_crawler: { pool: ['mstep_skitter_1', 'mstep_skitter_2'], chaseRate: 1.18, patrolRate: 0.95 },
  the_locust: { pool: ['mstep_skitter_1', 'mstep_skitter_2'], chaseRate: 1.22, patrolRate: 0.95 },
  porcelain_spider: { pool: ['mstep_skitter_1', 'mstep_skitter_2'], chaseRate: 1.4, patrolRate: 1.08 },
  teke_teke: { pool: ['mstep_skitter_1', 'mstep_skitter_2'], chaseRate: 1.3, patrolRate: 1.02 },
  hound: { pool: ['mstep_claw_1', 'mstep_claw_2'], chaseRate: 1.22, patrolRate: 0.96 },
  scp_939: { pool: ['mstep_claw_1', 'mstep_claw_2'], chaseRate: 1.14, patrolRate: 0.88 },
  the_rake: { pool: ['mstep_claw_1', 'mstep_claw_2'], chaseRate: 1.28, patrolRate: 0.92 },
  bridge_worm: { pool: ['mstep_wet_1', 'mstep_wet_2'], chaseRate: 0.92, patrolRate: 0.78 },

  // Úmido / viscoso / submerso
  drowned_husk: { pool: ['mstep_wet_1', 'mstep_wet_2', 'step_water_1'], chaseRate: 1.08, patrolRate: 0.84, chaseVol: 0.88, patrolVol: 0.56 },
  clump: { pool: ['mstep_wet_1', 'mstep_wet_2'], chaseRate: 1.22, patrolRate: 0.92, chaseVol: 0.84, patrolVol: 0.45 },
  false_hydra: { pool: ['mstep_wet_1', 'mstep_wet_2'], chaseRate: 0.82, patrolRate: 0.72, chaseVol: 0.86, patrolVol: 0.52 },
  road_stalker: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 1.12, patrolRate: 0.78, chaseVol: 0.84, patrolVol: 0.44 },
  abyssal_angler: { pool: ['mstep_wet_1', 'step_water_2'], chaseRate: 1.12, patrolRate: 0.82 },
  ningen: { pool: ['mstep_wet_1', 'step_water_3'], chaseRate: 0.74, patrolRate: 0.68, chaseVol: 0.92, patrolVol: 0.62 },

  // Silencioso / sussurrante / perseguidores de canto
  kunekune: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.08, patrolRate: 0.92, chaseVol: 0.72, patrolVol: 0.42 },
  shadow_crowd: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.08, patrolRate: 0.92, chaseVol: 0.68, patrolVol: 0.36 },
  kitty_stalker: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 0.92, patrolRate: 0.85, chaseVol: 0.34, patrolVol: 0.16 },
  malo_entity: { pool: ['mstep_claw_1', 'mstep_claw_2', 'mstep_rustle_1'], chaseRate: 1.18, patrolRate: 0.88, chaseVol: 0.62, patrolVol: 0.28 },
  alternate_stalker: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.02, patrolRate: 0.84, chaseVol: 0.52, patrolVol: 0.24 },
  duller: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.1, patrolRate: 0.86, chaseVol: 0.5, patrolVol: 0.2 },
  stitched_plush: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 0.96, patrolRate: 0.8, chaseVol: 0.72, patrolVol: 0.32 },
  deathmoth_queen: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.38, patrolRate: 1.12, chaseVol: 0.76, patrolVol: 0.44 },

  // Mecânico / stop-motion / analógico
  camhead: { pool: ['mstep_mech_1', 'mstep_mech_2'], chaseRate: 1.08, patrolRate: 0.92 },
  glitch_phantom: { pool: ['mstep_mech_1', 'mstep_mech_2'], chaseRate: 1.12, patrolRate: 0.94 },
  animation_head: { pool: ['mstep_mech_1', 'mstep_mech_2'], chaseRate: 1.16, patrolRate: 0.94 },
  cartoon_cat: { pool: ['mstep_mech_1', 'mstep_mech_2'], chaseRate: 1.18, patrolRate: 0.92, chaseVol: 0.78, patrolVol: 0.46 },

  // Pesado / colossal
  boiled_one: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 0.78, patrolRate: 0.78, chaseVol: 0.96, patrolVol: 0.92 },
  siren_head: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 0.72, patrolRate: 0.72, chaseVol: 1.0, patrolVol: 0.96 },
  tiny_leviathan: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 0.68, patrolRate: 0.68, chaseVol: 1.0, patrolVol: 0.92 },
  party_host: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 0.76, patrolRate: 0.74, chaseVol: 0.92, patrolVol: 0.85 },
  scp_610: { pool: ['mstep_wet_1', 'mstep_heavy_2'], chaseRate: 0.86, patrolRate: 0.8, chaseVol: 0.92, patrolVol: 0.82 },
  bacteria: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 1.06, patrolRate: 0.9 },
  partygoer: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 1.06, patrolRate: 0.9 },

  // 9 novas espécies (Nível 9, Nível 33 e Nível 150)
  weeping_angel: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 1.22, patrolRate: 0.95, chaseVol: 0.9, patrolVol: 0.3 },
  sleep_reaper: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 0.95, patrolRate: 0.8, chaseVol: 0.65, patrolVol: 0.34 },
  night_ghoul: { pool: ['mstep_claw_1', 'mstep_claw_2'], chaseRate: 1.24, patrolRate: 0.96 },
  memory_phantom: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.02, patrolRate: 0.84, chaseVol: 0.55, patrolVol: 0.28 },
  mall_skeleton: { pool: ['mstep_bone_1', 'mstep_bone_2'], chaseRate: 1.28, patrolRate: 1.02 },
  atrium_mimic: { pool: ['mstep_heavy_1', 'mstep_heavy_2'], chaseRate: 1.18, patrolRate: 0.92, chaseVol: 0.92, patrolVol: 0.45 },
  sun_scarecrow: { pool: ['mstep_rustle_1', 'mstep_rustle_2'], chaseRate: 1.26, patrolRate: 0.98, chaseVol: 0.78, patrolVol: 0.35 },
  venus_maw: { pool: ['mstep_wet_1', 'mstep_wet_2'], chaseRate: 0.96, patrolRate: 0.78, chaseVol: 0.88, patrolVol: 0.45 },
  sun_mantis: { pool: ['mstep_claw_1', 'mstep_skitter_2'], chaseRate: 1.34, patrolRate: 1.04 },
};
