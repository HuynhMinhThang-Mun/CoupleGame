/**
 * Together Garden v0.6.0 — Balanced Hay Day-Inspired Economy & Progression Config
 *
 * Single source of truth for:
 *   - XP & Level unlock curve (matches SQL `_xp_needed_for_level`)
 *   - Crop planting/harvesting economics (seeds returned on harvest prevent soft-locks!)
 *   - Separate Animal Pens (chicken, cow, sheep, pig + optional duck, goat)
 *   - Factory build costs, unlock levels & multi-ingredient artisan recipes
 *   - Silo (crops/seeds) & Barn (animal goods/feed/crafted) storage capacity
 *   - Three progression tiers: Early (Lv 1-3), Mid (Lv 4-7), Late (Lv 8+)
 */

import type { AnimalSpecies } from '@/types/game';
import type { FactoryId } from './catalogV3';

export type PenId = 'chicken_coop' | 'cow_pasture' | 'sheep_pasture' | 'pig_pasture';

export interface AnimalPenDef {
  id: PenId;
  nameVi: string;
  emoji: string;
  texture: string;
  species: AnimalSpecies[];
  primarySpecies: AnimalSpecies;
  feedItemId: 'feed_poultry' | 'feed_cattle';
  feedLabelVi: string;
  productItemId: string;
  productLabelVi: string;
  buildCost: number;
  unlockLevel: number;
  capacity: number;
  maxCapacity: number;
  width: number;
  height: number;
  groundColor: string;
  borderColor: string;
  defaultX: number;
  defaultY: number;
  productionSecondsDemo: number;
  productionSecondsLive: number;
  feedFallbackCoins: number;
}

export const ANIMAL_PEN_CATALOG: AnimalPenDef[] = [
  {
    id: 'chicken_coop',
    nameVi: 'Chuồng Gà & Vịt',
    emoji: '🐔',
    texture: 'prop_coop',
    species: ['chicken', 'duck'],
    primarySpecies: 'chicken',
    feedItemId: 'feed_poultry',
    feedLabelVi: 'Cám Gà Vàng',
    productItemId: 'prod_egg',
    productLabelVi: 'Trứng',
    buildCost: 0, // Starter habitat
    unlockLevel: 1,
    capacity: 4,
    maxCapacity: 6,
    width: 280,
    height: 200,
    groundColor: '#d9d89c',
    borderColor: '#9ca158',
    defaultX: 1270,
    defaultY: 360,
    productionSecondsDemo: 25,
    productionSecondsLive: 120,
    feedFallbackCoins: 10,
  },
  {
    id: 'cow_pasture',
    nameVi: 'Bãi Cỏ Bò Sữa',
    emoji: '🐄',
    texture: 'prop_cow_barn',
    species: ['cow'],
    primarySpecies: 'cow',
    feedItemId: 'feed_cattle',
    feedLabelVi: 'Cám Bò Sữa',
    productItemId: 'prod_milk',
    productLabelVi: 'Sữa Bò',
    buildCost: 220,
    unlockLevel: 2,
    capacity: 4,
    maxCapacity: 6,
    width: 300,
    height: 210,
    groundColor: '#bfe08a',
    borderColor: '#7ea852',
    defaultX: 1620,
    defaultY: 360,
    productionSecondsDemo: 40,
    productionSecondsLive: 240,
    feedFallbackCoins: 16,
  },
  {
    id: 'sheep_pasture',
    nameVi: 'Bãi Cỏ Cừu & Dê',
    emoji: '🐑',
    texture: 'prop_hay_bale',
    species: ['sheep', 'goat'],
    primarySpecies: 'sheep',
    feedItemId: 'feed_cattle',
    feedLabelVi: 'Cám Bò Sữa',
    productItemId: 'prod_wool',
    productLabelVi: 'Len Cừu',
    buildCost: 260,
    unlockLevel: 3,
    capacity: 4,
    maxCapacity: 6,
    width: 270,
    height: 190,
    groundColor: '#d2e5b2',
    borderColor: '#86a96a',
    defaultX: 1270,
    defaultY: 575,
    productionSecondsDemo: 45,
    productionSecondsLive: 300,
    feedFallbackCoins: 18,
  },
  {
    id: 'pig_pasture',
    nameVi: 'Chuồng Heo Hồng',
    emoji: '🐷',
    texture: 'prop_barn',
    species: ['pig'],
    primarySpecies: 'pig',
    feedItemId: 'feed_cattle',
    feedLabelVi: 'Cám Bò Sữa',
    productItemId: 'prod_pork',
    productLabelVi: 'Thịt Heo',
    buildCost: 300,
    unlockLevel: 4,
    capacity: 4,
    maxCapacity: 6,
    width: 270,
    height: 190,
    groundColor: '#d8be98',
    borderColor: '#9c7852',
    defaultX: 1620,
    defaultY: 575,
    productionSecondsDemo: 50,
    productionSecondsLive: 360,
    feedFallbackCoins: 20,
  },
];

export function getPenForSpecies(species: AnimalSpecies): AnimalPenDef {
  return ANIMAL_PEN_CATALOG.find((p) => p.species.includes(species)) ?? ANIMAL_PEN_CATALOG[0]!;
}

export function getPenById(penId: string): AnimalPenDef | undefined {
  return ANIMAL_PEN_CATALOG.find((p) => p.id === penId);
}

/**
 * Matches SQL `_xp_needed_for_level(p_level integer)`:
 *   Lv 1 -> 120, Lv 2 -> 210, Lv 3 -> 320, scaling gently.
 */
export function xpNeededForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 100 + lv * 80 + (lv - 1) * (lv - 1) * 20;
}

export type ProgressionTier = 'early' | 'mid' | 'late';

export function getProgressionTier(level: number): ProgressionTier {
  if (level <= 3) return 'early';
  if (level <= 7) return 'mid';
  return 'late';
}

export interface StorageSummary {
  siloUsed: number;
  siloCapacity: number;
  barnUsed: number;
  barnCapacity: number;
}

export const SILO_BASE_CAPACITY = 60;
export const SILO_STEP_CAPACITY = 30;
export const BARN_BASE_CAPACITY = 50;
export const BARN_STEP_CAPACITY = 25;

export function getSiloCapacity(level: number): number {
  return SILO_BASE_CAPACITY + Math.max(0, Math.floor(level) - 1) * SILO_STEP_CAPACITY;
}

export function getBarnCapacity(level: number): number {
  return BARN_BASE_CAPACITY + Math.max(0, Math.floor(level) - 1) * BARN_STEP_CAPACITY;
}

export function computeStorageSummary(
  inventories: Record<string, number>,
  items: { id: string; category: string }[],
  siloLevel = 1,
  barnLevel = 1
): StorageSummary {
  const catMap = new Map(items.map((i) => [i.id, i.category]));
  let siloUsed = 0;
  let barnUsed = 0;
  for (const [itemId, qty] of Object.entries(inventories)) {
    if (qty <= 0) continue;
    const cat = catMap.get(itemId);
    if (cat === 'seed' || cat === 'crop') siloUsed += qty;
    else if (cat === 'animal_product' || cat === 'crafted' || cat === 'pet_food' || cat === 'fertilizer') barnUsed += qty;
  }
  return {
    siloUsed,
    siloCapacity: getSiloCapacity(siloLevel),
    barnUsed,
    barnCapacity: getBarnCapacity(barnLevel),
  };
}

/**
 * Balanced Crop Economy Table (Hay Day spirit: planting costs 1 seed,
 * harvest returns `cropYield` crops + `seedReturn` seeds so the loop
 * never soft-locks, while factory processing & truck orders deliver
 * the highest coin/XP margins).
 */
export interface CropEconomyRow {
  id: string;
  tier: ProgressionTier;
  unlockLevel: number;
  seedPrice: number;
  cropSellPrice: number;
  growthSecondsLive: number;
  growthSecondsDemo: number;
  yieldMin: number;
  yieldMax: number;
  seedReturnMin: number;
  seedReturnMax: number;
  xpReward: number;
}

export const CROP_ECONOMY: CropEconomyRow[] = [
  { id: 'wheat', tier: 'early', unlockLevel: 1, seedPrice: 8, cropSellPrice: 12, growthSecondsLive: 60, growthSecondsDemo: 12, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 8 },
  { id: 'corn', tier: 'early', unlockLevel: 1, seedPrice: 10, cropSellPrice: 16, growthSecondsLive: 90, growthSecondsDemo: 15, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 10 },
  { id: 'carrot', tier: 'early', unlockLevel: 1, seedPrice: 12, cropSellPrice: 19, growthSecondsLive: 120, growthSecondsDemo: 18, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 12 },
  { id: 'soybean', tier: 'early', unlockLevel: 2, seedPrice: 15, cropSellPrice: 24, growthSecondsLive: 150, growthSecondsDemo: 20, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 14 },
  { id: 'radish', tier: 'early', unlockLevel: 2, seedPrice: 16, cropSellPrice: 25, growthSecondsLive: 150, growthSecondsDemo: 20, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 14 },
  { id: 'strawberry', tier: 'early', unlockLevel: 2, seedPrice: 18, cropSellPrice: 30, growthSecondsLive: 180, growthSecondsDemo: 22, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 16 },
  { id: 'sugarcane', tier: 'mid', unlockLevel: 3, seedPrice: 22, cropSellPrice: 36, growthSecondsLive: 240, growthSecondsDemo: 25, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 20 },
  { id: 'tomato', tier: 'mid', unlockLevel: 4, seedPrice: 26, cropSellPrice: 44, growthSecondsLive: 300, growthSecondsDemo: 28, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 2, xpReward: 24 },
  { id: 'sunflower', tier: 'mid', unlockLevel: 5, seedPrice: 34, cropSellPrice: 58, growthSecondsLive: 420, growthSecondsDemo: 32, yieldMin: 2, yieldMax: 2, seedReturnMin: 1, seedReturnMax: 2, xpReward: 30 },
  { id: 'tulip', tier: 'late', unlockLevel: 6, seedPrice: 42, cropSellPrice: 72, growthSecondsLive: 540, growthSecondsDemo: 35, yieldMin: 2, yieldMax: 2, seedReturnMin: 1, seedReturnMax: 2, xpReward: 36 },
  { id: 'pumpkin', tier: 'late', unlockLevel: 8, seedPrice: 52, cropSellPrice: 92, growthSecondsLive: 720, growthSecondsDemo: 40, yieldMin: 2, yieldMax: 2, seedReturnMin: 1, seedReturnMax: 2, xpReward: 46 },
];

export const FACTORY_ECONOMY: Record<FactoryId, { buildCost: number; unlockLevel: number; tier: ProgressionTier; slotUpgradeBase: number }> = {
  feed_mill: { buildCost: 0, unlockLevel: 1, tier: 'early', slotUpgradeBase: 110 },
  bakery: { buildCost: 240, unlockLevel: 2, tier: 'early', slotUpgradeBase: 140 },
  dairy: { buildCost: 380, unlockLevel: 3, tier: 'mid', slotUpgradeBase: 180 },
  jam: { buildCost: 520, unlockLevel: 4, tier: 'mid', slotUpgradeBase: 220 },
};

export const ANIMAL_ECONOMY: Record<AnimalSpecies, { cost: number; unlockLevel: number; sellPrice: number; feedItemId: 'feed_poultry' | 'feed_cattle'; productItemId: string; tier: ProgressionTier }> = {
  chicken: { cost: 120, unlockLevel: 1, sellPrice: 32, feedItemId: 'feed_poultry', productItemId: 'prod_egg', tier: 'early' },
  duck: { cost: 190, unlockLevel: 2, sellPrice: 44, feedItemId: 'feed_poultry', productItemId: 'prod_duck_egg', tier: 'early' },
  cow: { cost: 340, unlockLevel: 2, sellPrice: 65, feedItemId: 'feed_cattle', productItemId: 'prod_milk', tier: 'early' },
  sheep: { cost: 420, unlockLevel: 3, sellPrice: 78, feedItemId: 'feed_cattle', productItemId: 'prod_wool', tier: 'mid' },
  goat: { cost: 460, unlockLevel: 4, sellPrice: 82, feedItemId: 'feed_cattle', productItemId: 'prod_goat_milk', tier: 'mid' },
  pig: { cost: 520, unlockLevel: 4, sellPrice: 95, feedItemId: 'feed_cattle', productItemId: 'prod_pork', tier: 'mid' },
};

/**
 * Computes progressive plot unlock cost (keeps expanding plots rewarding & meaningful).
 */
export function getPlotUnlockCost(plotIndex: number): number {
  if (plotIndex < 4) return 0;
  return 90 + (plotIndex - 4) * 75;
}

/**
 * Computes progressive upgrade cost for Silo/Barn storage.
 */
export function getStorageUpgradeCost(currentLevel: number): number {
  return 140 + Math.max(0, currentLevel - 1) * 110;
}

/**
 * Calculates truck order bonus multiplier over raw ingredient sell value.
 * Mid/late game orders reward more for combining crafted items.
 */
export function computeOrderReward(rawValue: number, level: number, hasCraftedItem: boolean): { coins: number; xp: number; hearts: number } {
  const mult = hasCraftedItem ? 1.55 : 1.3;
  const levelBonus = 1 + Math.min(0.4, Math.max(0, level - 1) * 0.04);
  return {
    coins: Math.round(rawValue * mult * levelBonus),
    xp: Math.max(20, Math.round(rawValue * 0.28 * levelBonus)),
    hearts: hasCraftedItem ? 5 : 3,
  };
}

/**
 * Economy sanity helper used by unit tests to verify seed sustainability & crafting profit.
 */
export function getCropEconomy(cropId: string): CropEconomyRow | undefined {
  return CROP_ECONOMY.find((c) => c.id === cropId);
}
