import type { BackroomsZone, Rarity, SpriteType, WeaponId } from '../types/game.js';

export interface WeaponDefinition {
  id: WeaponId;
  name: string;
  damage: number;
  fireRateMs: number;
  range: number;
  pellets: number;
  spread: number;
  color: string;
}

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  pistol: {
    id: 'pistol',
    name: 'Pistola Tática',
    damage: 18,
    fireRateMs: 280,
    range: 42,
    pellets: 1,
    spread: 0.015,
    color: '#9ca3af',
  },
  smg: {
    id: 'smg',
    name: 'SMG Liminal',
    damage: 12,
    fireRateMs: 110,
    range: 34,
    pellets: 1,
    spread: 0.045,
    color: '#60a5fa',
  },
  shotgun: {
    id: 'shotgun',
    name: 'Shotgun Tática',
    damage: 13,
    fireRateMs: 720,
    range: 20,
    pellets: 6,
    spread: 0.095,
    color: '#f97316',
  },
  rifle: {
    id: 'rifle',
    name: 'Rifle de Assalto',
    damage: 24,
    fireRateMs: 200,
    range: 64,
    pellets: 1,
    spread: 0.02,
    color: '#eab308',
  },
};

export const RARITY_MULTIPLIER: Record<Rarity, number> = {
  common: 1.0,
  uncommon: 1.15,
  rare: 1.3,
  epic: 1.48,
  legendary: 1.7,
  mythic: 1.9,
};

export const RARITY_COLORS: Record<Rarity, string> = {
  common: '#9ca3af',
  uncommon: '#22c55e',
  rare: '#3b82f6',
  epic: '#a855f7',
  legendary: '#f59e0b',
  mythic: '#fde047',
};

export interface LootCatalogEntry {
  catalogId: string;
  name: string;
  description: string;
  weight: number;
  value: number;
  category: 'sprite' | 'relic' | 'consumable';
  rarity: Rarity;
  spriteType?: SpriteType;
  minZone: BackroomsZone;
  color: string;
}

/**
 * Pesos e valores balanceados de forma que estratégias gulosas (por maior valor ou maior razão v/w)
 * falhem em combinações comuns na mochila W=20 — destacando o poder do Knapsack 0/1.
 */
export const LOOT_CATALOG: Record<string, LootCatalogEntry> = {
  almond_water: {
    catalogId: 'almond_water',
    name: 'Água de Amêndoa',
    description: 'Suprimento clássico das Backrooms. Leve e confiável.',
    weight: 2,
    value: 50,
    category: 'consumable',
    rarity: 'common',
    minZone: 0,
    color: '#d6d3d1',
  },
  vhs_tape: {
    catalogId: 'vhs_tape',
    name: 'Fita VHS Anômala',
    description: 'Gravação granulada de um corredor infinito.',
    weight: 3,
    value: 85,
    category: 'relic',
    rarity: 'uncommon',
    minZone: 0,
    color: '#4ade80',
  },
  fluorescent_bulb: {
    catalogId: 'fluorescent_bulb',
    name: 'Lâmpada Fluorescente',
    description: 'Ainda zumbindo a 60Hz mesmo desconectada.',
    weight: 5,
    value: 155,
    category: 'relic',
    rarity: 'rare',
    minZone: 0,
    color: '#93c5fd',
  },
  industrial_battery: {
    catalogId: 'industrial_battery',
    name: 'Bateria Industrial',
    description: 'Célula pesada do Level 1 com alta razão energia/peso.',
    weight: 6,
    value: 190,
    category: 'relic',
    rarity: 'epic',
    minZone: 1,
    color: '#c084fc',
  },
  liminal_cube: {
    catalogId: 'liminal_cube',
    name: 'Cubo Liminal',
    description: 'Artefato geométrico impossível das zonas profundas.',
    weight: 8,
    value: 310,
    category: 'relic',
    rarity: 'legendary',
    minZone: 1,
    color: '#fb923c',
  },
  sprite_water: {
    catalogId: 'sprite_water',
    name: 'Sprite de Água',
    description: 'Espírito-travesseiro azul. [Q] Restaura +50 HP e +50 Shield.',
    weight: 4,
    value: 140,
    category: 'sprite',
    rarity: 'rare',
    spriteType: 'water',
    minZone: 0,
    color: '#38bdf8',
  },
  sprite_air: {
    catalogId: 'sprite_air',
    name: 'Sprite de Ar',
    description: 'Espírito-travesseiro leve. [Q] Impulso Zero Build + velocidade.',
    weight: 3,
    value: 120,
    category: 'sprite',
    rarity: 'rare',
    spriteType: 'air',
    minZone: 0,
    color: '#e0f2fe',
  },
  sprite_light: {
    catalogId: 'sprite_light',
    name: 'Sprite de Luz',
    description: 'Espírito-travesseiro radiante. [Q] Clarão atordoa Smilers e entidades.',
    weight: 4,
    value: 165,
    category: 'sprite',
    rarity: 'epic',
    spriteType: 'light',
    minZone: 1,
    color: '#fde047',
  },
  sprite_liminal_gold: {
    catalogId: 'sprite_liminal_gold',
    name: 'Sprite Liminal Mítico',
    description: 'Espírito-travesseiro dourado raríssimo. Brilha e canta alto na mochila!',
    weight: 7,
    value: 350,
    category: 'sprite',
    rarity: 'mythic',
    spriteType: 'liminal_gold',
    minZone: 2,
    color: '#facc15',
  },
};

export const LOOT_LIST = Object.values(LOOT_CATALOG);

export function getWeaponDamage(weaponId: WeaponId, rarity: Rarity): number {
  return Math.round(WEAPONS[weaponId].damage * RARITY_MULTIPLIER[rarity]);
}
