import { create } from 'zustand';
import {
  LOOT_CATALOG,
  type BackpackItemDTO,
  type BackroomsZone,
  type KnapsackResult,
  type RaidReport,
  type Rarity,
  type SignalWithStatus,
  type WeaponId,
} from '@spritebreach/shared';

export interface EncounterFxState {
  blood: number;
  clawSlash: number;
  staticLevel: number;
  eyesLevel: number;
  maloBreath: number;
  frostLevel: number;
  partyGlitch: number;
  terrorPulse: number;
  flashbang: number;
}

export interface NearbyLootItem {
  id: string;
  kind: 'loot' | 'weapon' | 'ammo';
  catalogId: string;
  name: string;
  weight: number;
  value: number;
  category: 'sprite' | 'relic' | 'consumable' | 'weapon';
  rarity: Rarity;
  spriteType?: string;
  aiState?: string;
  distance: number;
}

export interface SignalHudView extends SignalWithStatus {
  /** Distância (m) do jogador até o farol. */
  distance: number;
  /** Ângulo (rad) do farol em relação à mira: 0 = em frente, positivo = à direita. */
  bearing: number;
}

export interface StashRecord {
  nickname: string;
  suitColor: string;
  equippedSpriteId: string | null;
  credits: number;
  extractedRaids: number;
  spritesCollected: Record<string, number>;
  history: Array<{
    date: string;
    extractedValue: number;
    optimalValue: number;
    efficiencyPct: number;
    extracted: boolean;
  }>;
}

export interface ToastNotice {
  id: number;
  type: 'info' | 'warning' | 'alert';
  message: string;
}

const STASH_KEY = 'spritebreach_stash_v1';

function loadStash(): StashRecord {
  try {
    const raw = localStorage.getItem(STASH_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StashRecord>;
      const rawEquipped =
        typeof parsed.equippedSpriteId === 'string' ? parsed.equippedSpriteId : null;
      const validEquipped =
        rawEquipped && LOOT_CATALOG[rawEquipped]?.category === 'sprite' ? rawEquipped : null;
      const validCollected: Record<string, number> = {};
      if (parsed.spritesCollected && typeof parsed.spritesCollected === 'object') {
        for (const [k, v] of Object.entries(parsed.spritesCollected)) {
          if (LOOT_CATALOG[k]?.category === 'sprite' && typeof v === 'number' && v > 0) {
            validCollected[k] = v;
          }
        }
      }
      return {
        nickname: parsed.nickname || 'Explorer_01',
        suitColor: parsed.suitColor || '#eab308',
        equippedSpriteId: validEquipped,
        credits: parsed.credits ?? 0,
        extractedRaids: parsed.extractedRaids ?? 0,
        spritesCollected: validCollected,
        history: parsed.history ?? [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    nickname: 'Explorer_01',
    suitColor: '#eab308',
    equippedSpriteId: null,
    credits: 0,
    extractedRaids: 0,
    spritesCollected: {},
    history: [],
  };
}

function saveStash(stash: StashRecord): void {
  try {
    localStorage.setItem(STASH_KEY, JSON.stringify(stash));
  } catch {
    // ignore storage errors
  }
}

interface GameStoreState {
  screen: 'lobby' | 'playing' | 'report' | 'debug';
  connecting: boolean;
  connectionError: string | null;
  soloMode: boolean;

  // Player HUD
  playerId: string;
  hp: number;
  shield: number;
  stamina: number;
  weaponId: WeaponId;
  weaponRarity: Rarity;
  ammo: number;
  reserveAmmo: number;
  maxAmmo: number;
  reloading: boolean;
  crosshairBloom: number;
  currentZone: BackroomsZone;
  /** Fora da zona segura da Tempestade (tomando dano). */
  inStorm: boolean;
  /** Metros até voltar para dentro da zona segura (0 quando dentro). */
  stormDistance: number;
  timeRemaining: number;
  phase: 'active' | 'blackout' | 'ended';
  backpackCapacity: number;
  backpack: BackpackItemDTO[];
  nearbyLoot: NearbyLootItem[];
  nearbyExtraction: { id: string; status: string; countdown: number } | null;
  activeExtractionAlert: string | null;
  flashlightOn: boolean;
  adsActive: boolean;
  fps: number;
  hitmarker: 'none' | 'player' | 'entity';
  encounterFx: EncounterFxState;
  pointerLocked: boolean;

  // Sinais Liminais (Weighted Interval Scheduling)
  signals: SignalHudView[];
  elapsedSec: number;
  tunedSignalId: string;
  signalProgress: number;
  radarOpen: boolean;

  // Modals & DP
  scannerOpen: boolean;
  dpInspectorOpen: boolean;
  lastKnapsackResult: KnapsackResult | null;
  raidReport: RaidReport | null;

  // PS1 Video Settings
  ps1Scale: number; // 0.45..1.0
  ps1VertexSnap: boolean;

  // Audio Settings
  masterVolume: number; // 0..1
  audioMuted: boolean;

  // Toasts & Persistent Stash
  toasts: ToastNotice[];
  stash: StashRecord;

  setScreen: (screen: 'lobby' | 'playing' | 'report' | 'debug') => void;
  setConnecting: (connecting: boolean, error?: string | null) => void;
  setNickname: (nickname: string) => void;
  setSuitColor: (suitColor: string) => void;
  setEquippedSpriteId: (catalogId: string | null) => void;
  setSoloMode: (solo: boolean) => void;
  setScannerOpen: (open: boolean) => void;
  setRadarOpen: (open: boolean) => void;
  setDpInspectorOpen: (open: boolean) => void;
  setKnapsackResult: (result: KnapsackResult | null) => void;
  setRaidReport: (report: RaidReport | null) => void;
  setPs1Settings: (scale: number, vertexSnap: boolean) => void;
  setAudioSettings: (volume: number, muted: boolean) => void;
  toggleMute: () => void;
  updateHud: (partial: Partial<GameStoreState>) => void;
  pushToast: (type: ToastNotice['type'], message: string) => void;
  recordRaidToStash: (report: RaidReport) => void;
}

let toastSeq = 0;

export const useGameStore = create<GameStoreState>((set, get) => ({
  screen: 'lobby',
  connecting: false,
  connectionError: null,
  soloMode: true,

  playerId: '',
  hp: 100,
  shield: 50,
  stamina: 100,
  weaponId: 'pistol',
  weaponRarity: 'common',
  ammo: 10,
  reserveAmmo: 20,
  maxAmmo: 10,
  reloading: false,
  crosshairBloom: 0,
  currentZone: 0,
  inStorm: false,
  stormDistance: 0,
  timeRemaining: 360,
  phase: 'active',
  backpackCapacity: 20,
  backpack: [],
  nearbyLoot: [],
  nearbyExtraction: null,
  activeExtractionAlert: null,
  flashlightOn: true,
  adsActive: false,
  fps: 60,
  hitmarker: 'none',
  encounterFx: {
    blood: 0,
    clawSlash: 0,
    staticLevel: 0,
    eyesLevel: 0,
    maloBreath: 0,
    frostLevel: 0,
    partyGlitch: 0,
    terrorPulse: 0,
    flashbang: 0,
  },
  pointerLocked: false,

  signals: [],
  elapsedSec: 0,
  tunedSignalId: '',
  signalProgress: 0,
  radarOpen: false,

  scannerOpen: false,
  dpInspectorOpen: false,
  lastKnapsackResult: null,
  raidReport: null,

  ps1Scale: 0.9,
  ps1VertexSnap: true,

  masterVolume: (() => {
    try {
      const v = Number(localStorage.getItem('spritebreach_vol'));
      return Number.isFinite(v) && v >= 0 && v <= 1 ? v : 0.8;
    } catch {
      return 0.8;
    }
  })(),
  audioMuted: (() => {
    try {
      return localStorage.getItem('spritebreach_muted') === '1';
    } catch {
      return false;
    }
  })(),

  toasts: [],
  stash: loadStash(),

  setScreen: (screen) => set({ screen }),
  setConnecting: (connecting, error = null) => set({ connecting, connectionError: error }),
  setNickname: (nickname) => {
    const stash = { ...get().stash, nickname };
    saveStash(stash);
    set({ stash });
  },
  setSuitColor: (suitColor) => {
    const stash = { ...get().stash, suitColor };
    saveStash(stash);
    set({ stash });
  },
  setEquippedSpriteId: (equippedSpriteId) => {
    const stash = { ...get().stash, equippedSpriteId };
    saveStash(stash);
    set({ stash });
  },
  setSoloMode: (soloMode) => set({ soloMode }),
  setScannerOpen: (scannerOpen) => set({ scannerOpen }),
  setRadarOpen: (radarOpen) => set({ radarOpen }),
  setDpInspectorOpen: (dpInspectorOpen) => set({ dpInspectorOpen }),
  setKnapsackResult: (lastKnapsackResult) => set({ lastKnapsackResult }),
  setRaidReport: (raidReport) => set({ raidReport }),
  setPs1Settings: (ps1Scale, ps1VertexSnap) => set({ ps1Scale, ps1VertexSnap }),
  setAudioSettings: (masterVolume, audioMuted) => {
    const clamped = Math.max(0, Math.min(1, masterVolume));
    try {
      localStorage.setItem('spritebreach_vol', String(clamped));
      localStorage.setItem('spritebreach_muted', audioMuted ? '1' : '0');
    } catch {
      // ignore storage errors
    }
    set({ masterVolume: clamped, audioMuted });
  },
  toggleMute: () => {
    const next = !get().audioMuted;
    try {
      localStorage.setItem('spritebreach_muted', next ? '1' : '0');
    } catch {
      // ignore
    }
    set({ audioMuted: next });
  },
  updateHud: (partial) => set(partial),

  pushToast: (type, message) => {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, type, message }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 4200);
  },

  recordRaidToStash: (report) => {
    const prev = get().stash;
    const nextSprites = { ...prev.spritesCollected };
    if (report.extracted) {
      for (const item of report.extractedItems) {
        if (item.category === 'sprite') {
          nextSprites[item.catalogId] = (nextSprites[item.catalogId] || 0) + 1;
        }
      }
    }
    const next: StashRecord = {
      ...prev,
      credits: prev.credits + (report.extracted ? report.extractedValue : 0),
      extractedRaids: prev.extractedRaids + (report.extracted ? 1 : 0),
      spritesCollected: nextSprites,
      history: [
        {
          date: new Date().toLocaleTimeString(),
          extractedValue: report.extractedValue,
          optimalValue: report.optimalValue,
          efficiencyPct: report.efficiencyPct,
          extracted: report.extracted,
        },
        ...prev.history.slice(0, 9),
      ],
    };
    saveStash(next);
    set({ stash: next });
  },
}));
