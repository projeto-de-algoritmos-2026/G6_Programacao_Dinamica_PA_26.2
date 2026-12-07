import type { BackroomsZone, EntityKind, SpriteType, WeaponId } from '@spritebreach/shared';
import { assetUrl } from '../assetUrl.js';
import { ENTITY_STEP_CFG, ENTITY_VOCAL_CFG } from './entityAudioCatalog.js';

/** Lista única de sons (fonte única de verdade para SoundId e auditoria 1:1 — DRY!). */
export const ALL_SOUNDS = [
  'amb_lobby', 'amb_level0', 'amb_level1', 'amb_level2', 'amb_level3', 'amb_level4',
  'amb_level5', 'amb_level6', 'amb_level7', 'amb_level8', 'amb_blackout',
  'ent_bacteria_1', 'ent_bacteria_2', 'ent_whisper_1', 'ent_whisper_2',
  'ent_smiler_1', 'ent_smiler_2', 'ent_static_1', 'ent_static_2',
  'ent_partygoer', 'ent_watcher', 'ent_boiled', 'ent_kunekune',
  'ent_camhead', 'ent_mannequin', 'ent_glitch_phantom', 'ent_the_locust',
  'ent_shadow_crowd', 'ent_inverted_crawler', 'ent_skin_stealer', 'ent_clump',
  'ent_drowned_husk', 'ent_false_hydra', 'ent_wretch', 'ent_hound',
  'ent_party_host', 'ent_cartoon_cat', 'ent_bridge_worm', 'ent_vita_mimic',
  'ent_animation_head', 'ent_siren_head', 'ent_kitty_stalker', 'ent_porcelain_spider',
  'ent_stitched_plush', 'ent_hollow_faceling', 'ent_alternate_stalker', 'ent_malo_entity',
  'ent_teke_teke', 'ent_duller', 'ent_scp_939', 'ent_the_rake',
  'ent_scp_610', 'ent_road_stalker', 'ent_deathmoth_queen', 'ent_tiny_leviathan',
  'ent_ningen', 'ent_abyssal_angler', 'ent_scp_3199', 'ent_wendigo',
  'ent_weeping_angel', 'ent_sleep_reaper', 'ent_night_ghoul',
  'ent_memory_phantom', 'ent_mall_skeleton', 'ent_atrium_mimic',
  'ent_sun_scarecrow', 'ent_venus_maw', 'ent_sun_mantis',
  'liminal_door', 'liminal_steam', 'liminal_hum', 'liminal_knock',
  'step_carpet_1', 'step_carpet_2', 'step_carpet_3',
  'step_concrete_1', 'step_concrete_2', 'step_concrete_3',
  'step_water_1', 'step_water_2', 'step_water_3',
  'step_wood_1', 'step_wood_2',
  'step_grass_1', 'step_grass_2',
  'step_tile_1', 'step_tile_2',
  'mstep_heavy_1', 'mstep_heavy_2', 'mstep_bone_1', 'mstep_bone_2',
  'mstep_skitter_1', 'mstep_skitter_2', 'mstep_rustle_1', 'mstep_rustle_2',
  'mstep_mech_1', 'mstep_mech_2', 'mstep_wet_1', 'mstep_wet_2',
  'mstep_claw_1', 'mstep_claw_2',
  'ent_idle_breath', 'ent_idle_click', 'ent_idle_hum', 'ent_idle_scrape', 'ent_idle_giggle',
  'ent_chase_roar_1', 'ent_chase_roar_2', 'ent_chase_screech_1', 'ent_chase_screech_2',
  'ent_attack_bite', 'ent_attack_slash', 'ent_attack_slam',
  'ent_death_groan', 'ent_death_shriek', 'ent_death_dissolve',
  'sfx_slide', 'sfx_land', 'sfx_flashlight', 'sfx_heartbeat_slow', 'sfx_heartbeat_fast',
  'wpn_pistol', 'wpn_smg', 'wpn_shotgun', 'wpn_rifle',
  'sfx_hit_entity', 'sfx_hit_player', 'sfx_player_hurt', 'sfx_shield_hit', 'sfx_shield_break',
  'sprite_chirp_1', 'sprite_chirp_2', 'sprite_activate_water', 'sprite_activate_air', 'sprite_activate_light',
  'ui_pickup', 'ui_scanner', 'ui_knapsack_opt', 'sfx_radio_pickup', 'sfx_stamina_gasp',
  'radio_daisy', 'radio_numbers', 'radio_amazing_grace',
  'radio_lobotomy', 'radio_sayonara', 'radio_world_on_fire',
  'radio_heretic', 'radio_silhouette',
  'radio_forgotten', 'radio_distorted_trumpets', 'radio_shattered_dream',
  'radio_new_normal', 'radio_night_theme', 'radio_still_life',
  'radio_13_angels', 'radio_burning_memory', 'radio_living_in_sunlight',
  'ext_siren', 'ext_chime', 'sfx_blackout_drop',
  'fx_vhs_static', 'fx_stalker_whisper', 'fx_malo_breath', 'fx_blood_hit', 'fx_terror_sting',
  'fx_tinnitus', 'fx_claw_screen', 'fx_camera_glitch', 'fx_bone_crack',
  'fx_gun_reload', 'fx_gun_dryfire', 'fx_distant_knock',
  'fx_bulb_pop', 'fx_fluorescent_die', 'fx_chase_sting',
  'fx_stalker_steps', 'fx_heavy_breath', 'fx_ammo_pickup',
] as const;

export type SoundId = (typeof ALL_SOUNDS)[number];

const WEAPON_AUDIO: Record<WeaponId, { id: SoundId; vol: number; reverb: number }> = {
  pistol: { id: 'wpn_pistol', vol: 0.56, reverb: 0.35 },
  smg: { id: 'wpn_smg', vol: 0.46, reverb: 0.28 },
  shotgun: { id: 'wpn_shotgun', vol: 0.72, reverb: 0.52 },
  rifle: { id: 'wpn_rifle', vol: 0.58, reverb: 0.4 },
};

const ZONE_AMBIENT_MAP: Record<BackroomsZone, SoundId> = {
  0: 'amb_level0',
  1: 'amb_level1',
  2: 'amb_level4', // Nível 974 — A Casa do Kitty
  3: 'amb_level3',
  4: 'amb_level4',
  5: 'amb_level5',
  6: 'amb_level6',
  7: 'amb_level7', // Nível 3999 — O Verdadeiro Fim (fliperama espacial)
  8: 'amb_level8',
  9: 'amb_level0', // Nível 4 — Escritório Abandonado
  10: 'amb_level8', // Nível 5 — Hotel do Terror
  11: 'amb_level1', // Nível 11 — A Cidade Infinita
  12: 'amb_level3', // Nível 7 — Talassofobia (oceano)
  13: 'amb_level1', // The End ("O Fim" — biblioteca moderna)
  14: 'amb_level8', // Nível 9 — Os Subúrbios Noturnos
  15: 'amb_level0', // Nível 33 — O Shopping Infinito
  16: 'amb_level6', // Nível 150 — A Estufa Solar
};

const ZONE_AMBIENT_GAIN: Record<SoundId, number> = {
  amb_lobby: 0.24,
  amb_level0: 0.34,
  amb_level1: 0.32,
  amb_level2: 0.32,
  amb_level3: 0.38,
  amb_level4: 0.36,
  amb_level5: 0.34,
  amb_level6: 0.36,
  amb_level7: 0.38,
  amb_level8: 0.34,
  amb_blackout: 0.42,
} as Record<SoundId, number>;

const ZONE_REVERB_WET: Record<BackroomsZone, number> = {
  0: 0.24, // Carpete úmido abafa um pouco, mas corredor ainda ecoa
  1: 0.38, // Concreto úmido
  2: 0.34, // Corredor metálico estreito
  3: 0.68, // Poolrooms: eco enorme de piscina vazia!
  4: 0.42, // Level Fun: salão vazio sombrio
  5: 0.48, // Level !: corredor hospitalar longo
  6: 0.54, // Level 94 — Motion: horizonte liminal pálido oco
  7: 0.44, // Level 6 — Boiled Broadcast: breu estático opressivo
  8: 0.62, // Level 188 — The Courtyard: pátio brutalista reverberante
  9: 0.28, // Level 4 — Abandoned Office
  10: 0.45, // Level 5 — Terror Hotel
  11: 0.56, // Level 11 — Endless City
  12: 0.64, // Level 7 — Flooded Mansion
  13: 0.72, // The End — Biblioteca
  14: 0.52, // Level 9 — Os Subúrbios Noturnos (eco aberto noturno)
  15: 0.58, // Level 33 — O Shopping Infinito (átrio nostálgico reverberante)
  16: 0.46, // Level 150 — A Estufa Solar (vidro e pedra sob sol aberto)
};

interface PlayOptions {
  volume?: number;
  rate?: number;
  pitchJitter?: number;
  reverbSend?: number;
  loop?: boolean;
}

interface SpatialOptions extends PlayOptions {
  x: number;
  y?: number;
  z: number;
  refDistance?: number;
  maxDistance?: number;
  rolloff?: number;
}

interface ActiveLoop {
  id: SoundId;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface ActiveSpatialRadio {
  radioId: string;
  trackId: SoundId;
  source: AudioBufferSourceNode;
  gain: GainNode;
  panner: PannerNode;
}

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Motor de Áudio Uncanny / PS1 Horror com:
 * - 55 assets CC0 masterizados em estética Backrooms VHS/PS1
 * - Áudio 3D espacial real (Web Audio HRTF PannerNode sincronizado com a câmera)
 * - Reverb convolucional de corredor liminal que muda por zona (ex.: Poolrooms eco cavernoso)
 * - Crossfade suave de paisagens sonoras entre os 6 níveis das Backrooms + Apagão
 * - Camada de pavor dinâmico (batimento cardíaco + zumbido analógico CRT por proximidade de entidades)
 * - Alucinações liminais distantes e imprevisíveis (portas, batidas atrás da parede, sussurros)
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private reverbReturnGain: GainNode | null = null;

  // Camada procedural sutil de zumbido fluorescente 60Hz/120Hz (somada ao sample no Level 0)
  private ballastGain: GainNode | null = null;
  // Camada de pavor/tinnitus analógico quando entidades se aproximam ou HP cai
  private dreadOsc: OscillatorNode | null = null;
  private dreadSubOsc: OscillatorNode | null = null;
  private dreadGain: GainNode | null = null;

  // Loops ativos
  private currentAmb: ActiveLoop | null = null;
  private desiredAmbId: SoundId = 'amb_lobby';
  private heartbeatLoop: ActiveLoop | null = null;
  private heartbeatMode: 'none' | 'slow' | 'fast' = 'none';
  private activeRadio: ActiveSpatialRadio | null = null;
  private desiredRadioKey: string | null = null;

  // Cache de buffers decodificados + carregamento sem duplicação
  private buffers = new Map<SoundId, AudioBuffer>();
  private loadingPromises = new Map<SoundId, Promise<AudioBuffer | null>>();
  private preloadingStarted = false;

  // Estado & controle do usuário
  private volume = 0.8;
  private muted = false;
  private currentZone: BackroomsZone = 0;
  private wasBlackout = false;
  private stepIdx = 0;
  private disposed = false;

  unlock(): void {
    if (this.disposed) return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.setupGraph();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.preloadingStarted) {
      this.preloadingStarted = true;
      void this.preloadAll();
    }
    this.syncMasterGain();
    this.ensureDesiredAmbiencePlaying();
  }

  private setupGraph(): void {
    if (!this.ctx) return;
    const ctx = this.ctx;

    // Compressor suave para evitar clipping em tiroteios + gritos + sirenes
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -14;
    this.compressor.knee.value = 18;
    this.compressor.ratio.value = 6;
    this.compressor.attack.value = 0.005;
    this.compressor.release.value = 0.16;

    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : this.volume;

    this.masterGain.connect(this.compressor);
    this.compressor.connect(ctx.destination);

    // Reverb convolucional de corredor liminal (IR procedural stereo escuro e úmido)
    this.reverbNode = ctx.createConvolver();
    this.reverbNode.buffer = this.createLiminalImpulseResponse(ctx, 2.35, 2.6);

    const reverbFilter = ctx.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.value = 2100;

    this.reverbReturnGain = ctx.createGain();
    this.reverbReturnGain.gain.value = 0.28;

    this.reverbNode.connect(reverbFilter);
    reverbFilter.connect(this.reverbReturnGain);
    this.reverbReturnGain.connect(this.masterGain);

    // Camada sutil de reator fluorescente 60Hz/120Hz (modulado por piscada da luz no Level 0)
    const hum1 = ctx.createOscillator();
    const hum2 = ctx.createOscillator();
    hum1.type = 'sawtooth';
    hum1.frequency.value = 60;
    hum2.type = 'sine';
    hum2.frequency.value = 120.4; // leve batimento desafinado = sensação uncanny!
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 210;
    this.ballastGain = ctx.createGain();
    this.ballastGain.gain.value = 0.0;
    hum1.connect(humFilter);
    hum2.connect(humFilter);
    humFilter.connect(this.ballastGain);
    this.ballastGain.connect(this.masterGain);
    hum1.start();
    hum2.start();

    // Camada de pavor analógico (sub-pressão + tinnitus CRT muito sutil perto de monstros)
    this.dreadOsc = ctx.createOscillator();
    this.dreadOsc.type = 'sine';
    this.dreadOsc.frequency.value = 4180; // chiado CRT sutil de terror analógico
    const dreadHighGain = ctx.createGain();
    dreadHighGain.gain.value = 0.06;

    this.dreadSubOsc = ctx.createOscillator();
    this.dreadSubOsc.type = 'triangle';
    this.dreadSubOsc.frequency.value = 43; // pressão sub-grave opressiva
    const dreadSubFilter = ctx.createBiquadFilter();
    dreadSubFilter.type = 'lowpass';
    dreadSubFilter.frequency.value = 95;

    this.dreadGain = ctx.createGain();
    this.dreadGain.gain.value = 0.0;

    this.dreadOsc.connect(dreadHighGain);
    dreadHighGain.connect(this.dreadGain);
    this.dreadSubOsc.connect(dreadSubFilter);
    dreadSubFilter.connect(this.dreadGain);
    this.dreadGain.connect(this.masterGain);

    this.dreadOsc.start();
    this.dreadSubOsc.start();
  }

  /**
   * Gera um Impulse Response estéreo com reflexões iniciais de corredor + cauda escura
   * para dar sensação real de espaço vazio das Backrooms e eco de piscina nas Poolrooms.
   */
  private createLiminalImpulseResponse(
    ctx: AudioContext,
    durationSec: number,
    decay: number,
  ): AudioBuffer {
    const rate = ctx.sampleRate;
    const length = Math.floor(rate * durationSec);
    const impulse = ctx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < length; i++) {
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Filtro passa-baixa progressivo na cauda para eco abafado de concreto/azulejo
        lp = lp * 0.62 + white * 0.38;
        data[i] = lp * env * 0.55;
      }
      // Algumas reflexões iniciais de corredor estreito (slapback)
      const taps = [0.018, 0.041, 0.073, 0.115];
      taps.forEach((sec, idx) => {
        const pos = Math.floor(sec * rate) + (ch === 1 ? 19 : 0);
        if (pos < length) {
          data[pos] += (0.35 - idx * 0.06) * (idx % 2 === 0 ? 1 : -1);
        }
      });
    }
    return impulse;
  }

  private async loadSound(id: SoundId): Promise<AudioBuffer | null> {
    if (this.buffers.has(id)) return this.buffers.get(id)!;
    if (!this.ctx || this.disposed) return null;

    const existing = this.loadingPromises.get(id);
    if (existing) return existing;

    const promise = (async () => {
      try {
        const res = await fetch(assetUrl(`/audio/${id}.mp3`));
        if (!res.ok) return null;
        const arr = await res.arrayBuffer();
        if (!this.ctx || this.disposed) return null;
        const decoded = await this.ctx.decodeAudioData(arr);
        this.buffers.set(id, decoded);
        if (id === this.desiredAmbId && (!this.currentAmb || this.currentAmb.id !== id)) {
          this.switchAmbientLoop(id);
        }
        return decoded;
      } catch {
        return null;
      } finally {
        this.loadingPromises.delete(id);
      }
    })();

    this.loadingPromises.set(id, promise);
    return promise;
  }

  async preloadAll(): Promise<void> {
    // Carrega primeiro os ambientes críticos e passos/tiros, depois o restante em lotes
    const priority: SoundId[] = [
      this.desiredAmbId,
      'amb_level0',
      'step_carpet_1',
      'step_carpet_2',
      'step_carpet_3',
      'sfx_flashlight',
      'wpn_pistol',
      'wpn_smg',
      'wpn_shotgun',
      'wpn_rifle',
      'ent_bacteria_1',
      'ent_whisper_1',
      'sfx_heartbeat_slow',
    ];
    await Promise.all(priority.map((id) => this.loadSound(id)));

    // Carrega os demais efeitos em lotes, mas mantém as 16 faixas longas de rádio em LAZY-LOAD
    // (carregam sob demanda ao se aproximar de um rádio — reduz ~65% da RAM e tempo de boot!)
    const rest = ALL_SOUNDS.filter((id) => !priority.includes(id) && !id.startsWith('radio_'));
    const batchSize = 8;
    for (let i = 0; i < rest.length; i += batchSize) {
      if (this.disposed) return;
      await Promise.all(rest.slice(i, i + batchSize).map((id) => this.loadSound(id)));
    }
  }

  setMasterVolume(vol: number): void {
    this.volume = Math.max(0, Math.min(1, vol));
    this.syncMasterGain();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.syncMasterGain();
  }

  private syncMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    const target = this.muted ? 0 : this.volume;
    this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.04);
  }

  /**
   * Atualiza posição e orientação 3D do ouvinte (câmera) a cada frame.
   */
  updateListener(
    x: number,
    y: number,
    z: number,
    forwardX: number,
    forwardY: number,
    forwardZ: number,
    upX = 0,
    upY = 1,
    upZ = 0,
  ): void {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const now = this.ctx.currentTime;
    if (l.positionX) {
      l.positionX.setValueAtTime(x, now);
      l.positionY.setValueAtTime(y, now);
      l.positionZ.setValueAtTime(z, now);
      l.forwardX.setValueAtTime(forwardX, now);
      l.forwardY.setValueAtTime(forwardY, now);
      l.forwardZ.setValueAtTime(forwardZ, now);
      l.upX.setValueAtTime(upX, now);
      l.upY.setValueAtTime(upY, now);
      l.upZ.setValueAtTime(upZ, now);
    } else {
      l.setPosition(x, y, z);
      l.setOrientation(forwardX, forwardY, forwardZ, upX, upY, upZ);
    }
  }

  /**
   * Define a paisagem sonora atual (lobby ou um dos 6 níveis das Backrooms / Apagão).
   */
  setAtmosphere(
    mode: 'lobby' | 'raid',
    zone: BackroomsZone,
    isBlackout: boolean,
    lightFlickerIntensity = 1.0,
  ): void {
    this.currentZone = zone;

    if (mode === 'raid' && isBlackout && !this.wasBlackout) {
      this.wasBlackout = true;
      this.play2D('sfx_blackout_drop', { volume: 0.72, reverbSend: 0.45 });
    } else if (!isBlackout) {
      this.wasBlackout = false;
    }

    const nextAmb: SoundId =
      mode === 'lobby'
        ? 'amb_lobby'
        : isBlackout
          ? 'amb_blackout'
          : ZONE_AMBIENT_MAP[zone] ?? 'amb_level0';

    if (nextAmb !== this.desiredAmbId) {
      this.desiredAmbId = nextAmb;
      this.ensureDesiredAmbiencePlaying();
    }

    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    // Ajustar o nível do reverb de acordo com a acústica da sala (Poolrooms ecoa muito!)
    if (this.reverbReturnGain) {
      const wetTarget = mode === 'lobby' ? 0.3 : isBlackout ? 0.45 : ZONE_REVERB_WET[zone] ?? 0.3;
      this.reverbReturnGain.gain.setTargetAtTime(wetTarget, now, 0.35);
    }

    // Reator fluorescente sutil 60Hz apenas no Level 0 / Level 4 quando luz não está em apagão
    if (this.ballastGain) {
      const wantBallast =
        mode === 'raid' && !isBlackout && (zone === 0 || zone === 4)
          ? 0.016 * (0.65 + 0.35 * Math.min(1.5, lightFlickerIntensity))
          : 0.0;
      this.ballastGain.gain.setTargetAtTime(wantBallast, now, 0.12);
    }
  }

  private ensureDesiredAmbiencePlaying(): void {
    if (!this.ctx || this.disposed) return;
    if (this.currentAmb && this.currentAmb.id === this.desiredAmbId) return;
    if (this.buffers.has(this.desiredAmbId)) {
      this.switchAmbientLoop(this.desiredAmbId);
    } else {
      void this.loadSound(this.desiredAmbId);
    }
  }

  private switchAmbientLoop(id: SoundId): void {
    if (!this.ctx || !this.masterGain || this.disposed) return;
    const buffer = this.buffers.get(id);
    if (!buffer) return;

    const now = this.ctx.currentTime;
    const fadeSec = 1.6;

    // Fade-out suave da paisagem anterior
    if (this.currentAmb) {
      const prev = this.currentAmb;
      try {
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
        prev.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
        prev.source.stop(now + fadeSec + 0.08);
      } catch {
        // already stopped
      }
      this.currentAmb = null;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const gain = this.ctx.createGain();
    const targetVol = ZONE_AMBIENT_GAIN[id] ?? 0.32;
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(targetVol, now + fadeSec);

    src.connect(gain);
    gain.connect(this.masterGain);
    src.start(now, Math.random() * Math.max(0.1, buffer.duration * 0.5));

    this.currentAmb = { id, source: src, gain };
  }

  /**
   * Atualiza a tensão psicológica (batimento cardíaco + sub-pressão + tinnitus analógico)
   * baseado na distância da entidade mais próxima e na vida restante do jogador.
   */
  updateTerrorState(closestEntityDist: number, anyChasing: boolean, hpRatio: number): void {
    if (!this.ctx || !this.dreadGain || !this.masterGain) return;
    const now = this.ctx.currentTime;

    const proxThreat =
      closestEntityDist < 16
        ? Math.pow(1 - closestEntityDist / 16, 1.5) * (anyChasing ? 1.0 : 0.55)
        : 0;
    const lowHpThreat = hpRatio < 0.42 ? (0.42 - hpRatio) / 0.42 : 0;
    const terror = Math.min(1, Math.max(proxThreat, lowHpThreat));

    // Pressão sub-grave + chiado CRT sutil sobem conforme terror aumenta
    const dreadVol = terror > 0.12 ? (terror - 0.12) * 0.095 : 0;
    this.dreadGain.gain.setTargetAtTime(dreadVol, now, 0.25);

    // Batimento cardíaco dinâmico
    const desiredHb: 'none' | 'slow' | 'fast' =
      terror >= 0.58 ? 'fast' : terror >= 0.26 ? 'slow' : 'none';

    if (desiredHb !== this.heartbeatMode) {
      this.heartbeatMode = desiredHb;
      this.switchHeartbeat(desiredHb);
    }

    if (this.heartbeatLoop) {
      const hbVol = Math.min(0.45, 0.1 + terror * 0.36);
      this.heartbeatLoop.gain.gain.setTargetAtTime(hbVol, now, 0.22);
    }
  }

  private switchHeartbeat(mode: 'none' | 'slow' | 'fast'): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    if (this.heartbeatLoop) {
      const prev = this.heartbeatLoop;
      try {
        prev.gain.gain.cancelScheduledValues(now);
        prev.gain.gain.setValueAtTime(prev.gain.gain.value, now);
        prev.gain.gain.linearRampToValueAtTime(0.0001, now + 0.5);
        prev.source.stop(now + 0.55);
      } catch {
        // ignore
      }
      this.heartbeatLoop = null;
    }

    if (mode === 'none') return;
    const id: SoundId = mode === 'fast' ? 'sfx_heartbeat_fast' : 'sfx_heartbeat_slow';
    const buffer = this.buffers.get(id);
    if (!buffer) {
      void this.loadSound(id);
      return;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.4);
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);

    this.heartbeatLoop = { id, source: src, gain };
  }

  /**
   * Alucinações sonoras desativadas a pedido (mantido como no-op seguro para compatibilidade).
   */
  tickUncannyHallucinations(
    _nowMs: number,
    _playerX: number,
    _playerZ: number,
    _zone: BackroomsZone,
    _isBlackout: boolean,
  ): void {
    // Intencionalmente vazio: zero alucinações falsas de entidades ou batidas aleatórias.
  }

  // =====================================================================
  // REPRODUÇÃO CORE (2D e 3D ESPACIAL)
  // =====================================================================

  private play2D(id: SoundId, opts: PlayOptions = {}): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buffer = this.buffers.get(id);
    if (!buffer) {
      void this.loadSound(id);
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = Boolean(opts.loop);

    const jitter = opts.pitchJitter ?? 0;
    const rate = (opts.rate ?? 1.0) * (1 + (Math.random() * 2 - 1) * jitter);
    src.playbackRate.setValueAtTime(Math.max(0.4, Math.min(2.2, rate)), now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.volume ?? 0.5, now);

    src.connect(gain);
    gain.connect(this.masterGain);

    if (this.reverbNode && (opts.reverbSend ?? 0) > 0) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(opts.reverbSend!, now);
      gain.connect(send);
      send.connect(this.reverbNode);
    }

    src.start(now);
  }

  private playSpatial(id: SoundId, opts: SpatialOptions): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const buffer = this.buffers.get(id);
    if (!buffer) {
      void this.loadSound(id);
      return;
    }

    const ctx = this.ctx;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = Boolean(opts.loop);

    const jitter = opts.pitchJitter ?? 0;
    const rate = (opts.rate ?? 1.0) * (1 + (Math.random() * 2 - 1) * jitter);
    src.playbackRate.setValueAtTime(Math.max(0.4, Math.min(2.2, rate)), now);

    const panner = ctx.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = opts.refDistance ?? 2.8;
    panner.maxDistance = opts.maxDistance ?? 38;
    panner.rolloffFactor = opts.rolloff ?? 1.3;
    panner.coneInnerAngle = 360;
    panner.coneOuterAngle = 360;

    if (panner.positionX) {
      panner.positionX.setValueAtTime(opts.x, now);
      panner.positionY.setValueAtTime(opts.y ?? 1.3, now);
      panner.positionZ.setValueAtTime(opts.z, now);
    } else {
      panner.setPosition(opts.x, opts.y ?? 1.3, opts.z);
    }

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(opts.volume ?? 0.65, now);

    src.connect(gain);
    gain.connect(panner);
    panner.connect(this.masterGain);

    if (this.reverbNode && (opts.reverbSend ?? 0.35) > 0) {
      const send = ctx.createGain();
      send.gain.setValueAtTime(opts.reverbSend ?? 0.35, now);
      panner.connect(send);
      send.connect(this.reverbNode);
    }

    src.start(now);
  }

  // =====================================================================
  // API DE EVENTOS DO JOGO
  // =====================================================================

  /** Passos do jogador variando conforme o piso da zona atual das Backrooms (mais pesados se em sobrepeso) */
  playFootstep(zone: BackroomsZone, isSprinting: boolean, overencumbered = false): void {
    this.stepIdx = (this.stepIdx + 1) % 3;
    let id: SoundId;
    let vol = isSprinting ? 0.34 : 0.22;
    let reverbSend = 0.25;

    if (zone === 0) {
      const carpet: SoundId[] = ['step_carpet_1', 'step_carpet_2', 'step_carpet_3'];
      id = carpet[this.stepIdx];
      vol = isSprinting ? 0.38 : 0.25;
      reverbSend = 0.18;
    } else if (zone === 3 || zone === 12) {
      const water: SoundId[] = ['step_water_1', 'step_water_2', 'step_water_3'];
      id = water[this.stepIdx];
      vol = isSprinting ? 0.42 : 0.28;
      reverbSend = 0.65;
    } else if (zone === 6 || zone === 14 || zone === 16) {
      const grass: SoundId[] = ['step_grass_1', 'step_grass_2', 'mstep_rustle_1'];
      id = grass[this.stepIdx];
      vol = isSprinting ? 0.38 : 0.24;
      reverbSend = 0.2;
    } else if (zone === 2 || zone === 9 || zone === 10 || zone === 13) {
      const wood: SoundId[] = ['step_wood_1', 'step_wood_2', 'step_wood_1'];
      id = wood[this.stepIdx];
      vol = isSprinting ? 0.38 : 0.25;
      reverbSend = 0.34;
    } else if (zone === 4 || zone === 5 || zone === 7 || zone === 15) {
      const tile: SoundId[] = ['step_tile_1', 'step_tile_2', 'step_tile_1'];
      id = tile[this.stepIdx];
      vol = isSprinting ? 0.4 : 0.26;
      reverbSend = 0.48;
    } else {
      const concrete: SoundId[] = ['step_concrete_1', 'step_concrete_2', 'step_concrete_3'];
      id = concrete[this.stepIdx];
      reverbSend = 0.38;
    }

    this.play2D(id, {
      volume: overencumbered ? Math.min(0.68, vol * 1.48) : vol,
      rate: overencumbered ? (isSprinting ? 0.88 : 0.78) : isSprinting ? 1.08 : 0.96,
      pitchJitter: 0.09,
      reverbSend: overencumbered ? Math.min(0.75, reverbSend + 0.18) : reverbSend,
    });
  }

  playSlide(): void {
    this.play2D('sfx_slide', { volume: 0.46, pitchJitter: 0.08, reverbSend: 0.28 });
  }

  playLand(): void {
    this.play2D('sfx_land', { volume: 0.48, pitchJitter: 0.08, reverbSend: 0.34 });
  }

  playReload(): void {
    this.play2D('fx_gun_reload', { volume: 0.54, pitchJitter: 0.05, reverbSend: 0.18 });
  }

  playDryFire(): void {
    this.play2D('fx_gun_dryfire', { volume: 0.48, pitchJitter: 0.06, reverbSend: 0.12 });
  }

  playFlashlightToggle(on: boolean): void {
    this.play2D('sfx_flashlight', {
      volume: 0.55,
      rate: on ? 1.06 : 0.92,
      reverbSend: 0.14,
    });
  }

  /** Tiro local da arma equipada */
  playShot(weaponId: WeaponId): void {
    const cfg = WEAPON_AUDIO[weaponId] ?? WEAPON_AUDIO.pistol;
    this.play2D(cfg.id, { volume: cfg.vol, pitchJitter: 0.05, reverbSend: cfg.reverb });
  }

  /** Tiro 3D espacializado de outro jogador / bot ecoando nos corredores */
  playSpatialShot(weaponId: WeaponId, x: number, z: number): void {
    const cfg = WEAPON_AUDIO[weaponId] ?? WEAPON_AUDIO.pistol;
    this.playSpatial(cfg.id, {
      x, y: 1.35, z, volume: 0.68, pitchJitter: 0.06, reverbSend: 0.6,
      refDistance: 4.5, maxDistance: 46, rolloff: 1.1,
    });
  }

  playHitmarker(targetType: 'player' | 'entity' = 'entity'): void {
    if (targetType === 'player') {
      this.play2D('sfx_hit_player', { volume: 0.45, pitchJitter: 0.06, reverbSend: 0.05 });
    } else {
      this.play2D('sfx_hit_entity', { volume: 0.48, pitchJitter: 0.12, reverbSend: 0.15 });
    }
  }

  playPlayerHurt(shieldBroke: boolean, hitHp = true): void {
    if (shieldBroke) {
      this.play2D('sfx_shield_break', { volume: 0.65, pitchJitter: 0.05, reverbSend: 0.35 });
    }
    if (hitHp) {
      this.play2D('sfx_player_hurt', { volume: 0.64, pitchJitter: 0.07, reverbSend: 0.24 });
      this.play2D('fx_blood_hit', { volume: 0.62, pitchJitter: 0.09, reverbSend: 0.14 });
    } else if (!shieldBroke) {
      this.play2D('sfx_shield_hit', { volume: 0.56, pitchJitter: 0.08, reverbSend: 0.18 });
    }
  }

  /** Efeitos sonoros de tela/encontro com monstros (estática VHS, sussurros, bafo da MalO, garras, zumbido, susto). */
  playEncounterFx(
    id:
      | 'fx_vhs_static'
      | 'fx_stalker_whisper'
      | 'fx_malo_breath'
      | 'fx_terror_sting'
      | 'fx_chase_sting'
      | 'fx_tinnitus'
      | 'fx_claw_screen'
      | 'fx_camera_glitch'
      | 'fx_bone_crack'
      | 'fx_heavy_breath',
    volume = 0.55,
  ): void {
    this.play2D(id, {
      volume,
      pitchJitter: id === 'fx_vhs_static' || id === 'fx_camera_glitch' ? 0.12 : 0.05,
      reverbSend: id === 'fx_malo_breath' || id === 'fx_tinnitus' || id === 'fx_heavy_breath' ? 0.14 : 0.45,
    });
  }

  playAmmoPickup(): void {
    this.play2D('fx_ammo_pickup', { volume: 0.62, pitchJitter: 0.06, reverbSend: 0.18 });
  }

  /** Estouro de lâmpada fluorescente + reator morrendo em apagão localizado 3D */
  playLocalBulbBlackout(x: number, y: number, z: number): void {
    this.playSpatial('fx_bulb_pop', {
      x,
      y,
      z,
      volume: 0.86,
      pitchJitter: 0.08,
      reverbSend: 0.68,
      refDistance: 4.5,
      maxDistance: 32,
      rolloff: 1.1,
    });
    this.playSpatial('fx_fluorescent_die', {
      x,
      y,
      z,
      volume: 0.62,
      rate: 0.88,
      pitchJitter: 0.06,
      reverbSend: 0.52,
      refDistance: 4.0,
      maxDistance: 28,
      rolloff: 1.15,
    });
  }

  /** Efeito espacial 3D genérico para falsos alertas psicológicos (passos atrás da nuca, batidas na parede) */
  playPsychologicalSpatial(
    id: 'fx_stalker_steps' | 'fx_distant_knock' | 'liminal_knock' | 'liminal_door' | 'fx_stalker_whisper',
    x: number,
    y: number,
    z: number,
    volume = 0.72,
    rate = 1.0,
  ): void {
    this.playSpatial(id, {
      x,
      y,
      z,
      volume,
      rate,
      pitchJitter: 0.07,
      reverbSend: 0.62,
      refDistance: 2.2,
      maxDistance: 24,
      rolloff: 1.25,
    });
  }

  /** Vocalização uncanny 3D espacializada com pools distintos por estado (idle/patrol, chase, attack, death)! */
  playEntityVocal(
    kind: EntityKind,
    x: number,
    z: number,
    isChasing: boolean,
    mode: 'patrol' | 'chase' | 'attack' | 'death' = isChasing ? 'chase' : 'patrol',
  ): void {
    const cfg = ENTITY_VOCAL_CFG[kind] ?? ENTITY_VOCAL_CFG.watcher;
    const maxDist = cfg.maxDist ?? (mode === 'patrol' ? 24 : 34);
    const refDist = cfg.refDist ?? (mode === 'patrol' ? 2.8 : 4.4);
    let pool: readonly SoundId[] = cfg.sounds;
    if (mode === 'patrol' && cfg.idleSounds && Math.random() < 0.52) {
      pool = cfg.idleSounds;
    } else if (mode === 'chase' && cfg.chaseSounds && Math.random() < 0.46) {
      pool = cfg.chaseSounds;
    } else if (mode === 'attack' && cfg.attackSounds) {
      pool = cfg.attackSounds;
    } else if (mode === 'death' && cfg.deathSounds) {
      pool = cfg.deathSounds;
    }
    const baseVol =
      mode === 'attack'
        ? 0.94
        : mode === 'death'
          ? 0.88
          : isChasing
            ? (cfg.chaseVol ?? 0.92)
            : (cfg.patrolVol ?? 0.48);
    this.playSpatial(pickRandom(pool), {
      x,
      y: 1.6,
      z,
      volume: baseVol,
      rate: mode === 'death' ? 0.88 : isChasing ? cfg.chaseRate : cfg.patrolRate,
      pitchJitter: 0.09,
      reverbSend: 0.64,
      refDistance: refDist,
      maxDistance: maxDist,
      rolloff: 1.15,
    });
  }

  /** Passos 3D espacializados únicos por espécie de criatura. */
  playEntityFootstep(kind: EntityKind, x: number, z: number, isChasing: boolean): void {
    const cfg = ENTITY_STEP_CFG[kind];
    if (!cfg) return; // Watcher / Smiler flutuam silenciosamente
    this.playSpatial(pickRandom(cfg.pool), {
      x, y: 0.25, z,
      volume: isChasing ? (cfg.chaseVol ?? 0.85) : (cfg.patrolVol ?? 0.52),
      rate: isChasing ? cfg.chaseRate : cfg.patrolRate,
      pitchJitter: 0.1, reverbSend: 0.56, refDistance: 3.4, maxDistance: 28, rolloff: 1.25,
    });
  }

  /** Som fofo-etéreo de contraste dos Sprites (local na mochila) */
  playSpriteChirp(): void {
    this.play2D(pickRandom(['sprite_chirp_1', 'sprite_chirp_2'] as const), {
      volume: 0.34,
      pitchJitter: 0.08,
      reverbSend: 0.42,
    });
  }

  /** Sprite perdido no mapa chamando por perto em 3D */
  playSpatialSpriteChirp(x: number, z: number): void {
    this.playSpatial(pickRandom(['sprite_chirp_1', 'sprite_chirp_2'] as const), {
      x,
      y: 0.8,
      z,
      volume: 0.48,
      pitchJitter: 0.1,
      reverbSend: 0.55,
      refDistance: 2.2,
      maxDistance: 16,
      rolloff: 1.4,
    });
  }

  playSpriteActivate(spriteType?: SpriteType | string): void {
    if (
      spriteType === 'pool' ||
      spriteType === 'abyss' ||
      spriteType === 'kitty' ||
      spriteType === 'motion'
    ) {
      this.play2D('sprite_activate_water', { volume: 0.6, reverbSend: 0.48 });
    } else if (
      spriteType === 'run' ||
      spriteType === 'metro' ||
      spriteType === 'warehouse' ||
      spriteType === 'fun'
    ) {
      this.play2D('sprite_activate_air', { volume: 0.6, reverbSend: 0.4 });
    } else {
      // lobby, arcade, window, office, hotel, end
      this.play2D('sprite_activate_light', { volume: 0.65, reverbSend: 0.62 });
    }
  }

  playSpatialSpriteFlash(x: number, z: number): void {
    this.playSpatial('sprite_activate_light', {
      x,
      y: 1.4,
      z,
      volume: 0.78,
      reverbSend: 0.7,
      refDistance: 5,
      maxDistance: 36,
    });
  }

  playPickup(): void {
    this.play2D('ui_pickup', { volume: 0.52, pitchJitter: 0.06, reverbSend: 0.12 });
  }

  playRadioPickup(): void {
    this.stopWorldRadio(0.06);
    this.play2D('sfx_radio_pickup', { volume: 0.68, pitchJitter: 0.03, reverbSend: 0.16 });
  }

  playStaminaGasp(): void {
    this.play2D('sfx_stamina_gasp', { volume: 0.36, pitchJitter: 0.06, reverbSend: 0.12 });
  }

  /**
   * Transmissão contínua 3D espacializada do rádio colecionável uncanny mais próximo no mapa!
   * Ecoa pelos corredores com HRTF + reverb de zona para o jogador rastrear o rádio de ouvido.
   */
  updateWorldRadio(radioId: string | null, trackId: SoundId | null, x: number, z: number): void {
    if (!this.ctx || !this.masterGain || this.muted || !radioId || !trackId) {
      this.stopWorldRadio(0.32);
      return;
    }

    const now = this.ctx.currentTime;
    if (this.activeRadio && this.activeRadio.radioId === radioId && this.activeRadio.trackId === trackId) {
      this.activeRadio.panner.positionX.setTargetAtTime(x, now, 0.05);
      this.activeRadio.panner.positionY.setTargetAtTime(0.35, now, 0.05);
      this.activeRadio.panner.positionZ.setTargetAtTime(z, now, 0.05);
      return;
    }

    const key = `${radioId}:${trackId}`;
    if (this.desiredRadioKey === key) return;
    this.stopWorldRadio(0.25);
    this.desiredRadioKey = key;

    void this.loadSound(trackId).then((buffer: AudioBuffer | null) => {
      if (!buffer || this.disposed || !this.ctx || !this.masterGain || this.muted) return;
      if (this.desiredRadioKey !== key) return;

      const t = this.ctx.currentTime;
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.74, t + 0.65);

      const panner = this.ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 3.2;
      panner.maxDistance = 28;
      panner.rolloffFactor = 1.25;
      panner.positionX.value = x;
      panner.positionY.value = 0.35;
      panner.positionZ.value = z;

      source.connect(gain);
      gain.connect(panner);
      panner.connect(this.masterGain);

      if (this.reverbNode) {
        const wetSend = this.ctx.createGain();
        wetSend.gain.value = 0.58;
        panner.connect(wetSend);
        wetSend.connect(this.reverbNode);
      }

      // Começa em ponto aleatório da gravação para parecer uma transmissão viva
      const startOffset = Math.random() * Math.max(0.1, buffer.duration - 0.5);
      source.start(t, startOffset);
      this.activeRadio = { radioId, trackId, source, gain, panner };
    });
  }

  private stopWorldRadio(fadeSec = 0.25): void {
    this.desiredRadioKey = null;
    if (!this.activeRadio) return;
    const prev = this.activeRadio;
    this.activeRadio = null;
    try {
      if (this.ctx) {
        const t = this.ctx.currentTime;
        prev.gain.gain.cancelScheduledValues(t);
        prev.gain.gain.setValueAtTime(Math.max(0.0001, prev.gain.gain.value), t);
        prev.gain.gain.linearRampToValueAtTime(0.0001, t + fadeSec);
      }
      setTimeout(() => {
        try {
          prev.source.stop();
        } catch {
          // ignore
        }
      }, Math.ceil(fadeSec * 1000) + 60);
    } catch {
      // ignore
    }
  }

  playScannerToggle(open: boolean): void {
    this.play2D('ui_scanner', {
      volume: 0.42,
      rate: open ? 1.08 : 0.88,
      reverbSend: 0.08,
    });
  }

  playKnapsackOptimize(): void {
    this.play2D('ui_knapsack_opt', { volume: 0.52, reverbSend: 0.18 });
  }

  /** Sirene industrial espacializada na Fenda de Extração */
  playExtractionSiren(x: number, z: number): void {
    this.playSpatial('ext_siren', {
      x,
      y: 2.4,
      z,
      volume: 0.78,
      pitchJitter: 0.02,
      reverbSend: 0.65,
      refDistance: 6,
      maxDistance: 52,
      rolloff: 1.0,
    });
  }

  playRaidEnd(extracted: boolean): void {
    this.updateTerrorState(999, false, 1);
    this.stopWorldRadio(0.2);
    if (extracted) {
      this.play2D('ext_chime', { volume: 0.65, reverbSend: 0.7 });
    } else {
      this.play2D('ent_static_1', { volume: 0.68, rate: 0.8, reverbSend: 0.45 });
      this.play2D('sfx_blackout_drop', { volume: 0.6, reverbSend: 0.5 });
    }
  }

  dispose(): void {
    this.disposed = true;
    try {
      this.currentAmb?.source.stop();
    } catch {
      // ignore
    }
    try {
      this.heartbeatLoop?.source.stop();
    } catch {
      // ignore
    }
    try {
      this.dreadOsc?.stop();
      this.dreadSubOsc?.stop();
    } catch {
      // ignore
    }
    this.stopWorldRadio(0.05);
    this.currentAmb = null;
    this.heartbeatLoop = null;
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
    }
  }
}
