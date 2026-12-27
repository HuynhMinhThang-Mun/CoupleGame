/**
 * Together Garden v0.7.0 — Balanced Economy, Fishing Rod, Storage & Order Config
 *
 * Single source of truth for:
 *   - XP & Level unlock curve (matches SQL `_xp_needed_for_level`)
 *   - Live Mode crop growth times (2m .. 120m) & Demo Mode shortened test timers
 *   - Live Mode animal production times (15m .. 55m)
 *   - Limited-use fishing rod constants
 *   - Silo (crops/seeds) & Barn (animal goods/feed/crafted/pet food) storage capacity
 *   - Multi-condition NPC order generator (Early 2, Mid 2-4, Late 3-5 unique items)
 *   - Pet care alert thresholds with recovery hysteresis
 */

import type { AnimalSpecies, ItemCatalog, OrderItem } from '@/types/game';
import type { FactoryId } from './catalogV3';

export type PenId = 'chicken_coop' | 'cow_pasture' | 'sheep_pasture' | 'pig_pasture';

export type CollectToolMode = 'collect_egg' | 'collect_milk' | 'collect_wool' | 'collect_pork';

export interface AnimalPenDef {
  id: PenId;
  nameVi: string;
  emoji: string;
  texture: string;
  species: AnimalSpecies[];
  primarySpecies: AnimalSpecies;
  feedItemId: 'feed_poultry' | 'feed_cattle';
  feedLabelVi: string;
  collectTool: CollectToolMode;
  collectToolLabelVi: string;
  collectToolEmoji: string;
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
    collectTool: 'collect_egg',
    collectToolLabelVi: 'Giỏ Nhặt Trứng',
    collectToolEmoji: '🧺',
    productItemId: 'prod_egg',
    productLabelVi: 'Trứng',
    buildCost: 0, // Starter habitat
    unlockLevel: 1,
    capacity: 4,
    maxCapacity: 6,
    width: 256,
    height: 160,
    groundColor: '#d9d89c',
    borderColor: '#9ca158',
    defaultX: 1440,
    defaultY: 304,
    productionSecondsDemo: 25,
    productionSecondsLive: 900, // 15 phút (vịt: 20 phút)
    feedFallbackCoins: 0,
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
    collectTool: 'collect_milk',
    collectToolLabelVi: 'Xô Vắt Sữa',
    collectToolEmoji: '🪣',
    productItemId: 'prod_milk',
    productLabelVi: 'Sữa Bò',
    buildCost: 1000,
    unlockLevel: 2,
    capacity: 4,
    maxCapacity: 6,
    width: 256,
    height: 160,
    groundColor: '#bfe08a',
    borderColor: '#7ea852',
    defaultX: 1920,
    defaultY: 304,
    productionSecondsDemo: 45,
    productionSecondsLive: 1800, // 30 phút
    feedFallbackCoins: 0,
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
    collectTool: 'collect_wool',
    collectToolLabelVi: 'Kéo Cắt Len',
    collectToolEmoji: '✂️',
    productItemId: 'prod_wool',
    productLabelVi: 'Len Cừu',
    buildCost: 1400,
    unlockLevel: 3,
    capacity: 4,
    maxCapacity: 6,
    width: 256,
    height: 160,
    groundColor: '#d2e5b2',
    borderColor: '#86a96a',
    defaultX: 1440,
    defaultY: 576,
    productionSecondsDemo: 50,
    productionSecondsLive: 2400, // 40 phút (dê: 45 phút)
    feedFallbackCoins: 0,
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
    collectTool: 'collect_pork',
    collectToolLabelVi: 'Khay Thu Hoạch',
    collectToolEmoji: '🧺',
    productItemId: 'prod_pork',
    productLabelVi: 'Thịt Heo',
    buildCost: 1800,
    unlockLevel: 4,
    capacity: 4,
    maxCapacity: 6,
    width: 256,
    height: 160,
    groundColor: '#d8be98',
    borderColor: '#9c7852',
    defaultX: 1920,
    defaultY: 576,
    productionSecondsDemo: 60,
    productionSecondsLive: 3300, // 55 phút
    feedFallbackCoins: 0,
  },
];

export function getPenForSpecies(species: AnimalSpecies): AnimalPenDef {
  return ANIMAL_PEN_CATALOG.find((p) => p.species.includes(species)) ?? ANIMAL_PEN_CATALOG[0]!;
}

export function getPenById(penId: string): AnimalPenDef | undefined {
  return ANIMAL_PEN_CATALOG.find((p) => p.id === penId);
}

/**
 * Matches SQL `_xp_needed_for_level(p_level integer)` & `src/lib/serverTime.ts`:
 *   Lv 1 -> 100, Lv 2 -> 225, Lv 3 -> 400, scaling smoothly.
 */
export function xpNeededForLevel(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return 100 * lv + 25 * (lv - 1) * (lv - 1);
}

export type ProgressionTier = 'early' | 'mid' | 'late';

export function getProgressionTier(level: number): ProgressionTier {
  if (level <= 3) return 'early';
  if (level <= 7) return 'mid';
  return 'late';
}

// ------------------------------------------------------------
// LIMITED-USE FISHING ROD & BATH SPONGE CONSTANTS
// ------------------------------------------------------------
export const FISHING_ROD_ITEM_ID = 'tool_fishing_rod';
export const FISHING_ROD_COST = 60;
export const FISHING_ROD_USES_PER_BUY = 5;
export const FISHING_ROD_MAX_USES = 20;

export const BATH_SPONGE_ITEM_ID = 'tool_bath_sponge';
export const BATH_SPONGE_COST = 120;
export const BATH_SPONGE_USES_PER_BUY = 5;
export const BATH_SPONGE_MAX_USES = 20;

// ------------------------------------------------------------
// PET CARE ALERT THRESHOLDS (with anti-spam recovery hysteresis)
// ------------------------------------------------------------
export const PET_PLAY_MIN_ENERGY = 10;

export const PET_ALERT_THRESHOLDS = {
  hunger: 25,
  hygiene: 25,
  energy: 20,
  recoveryBuffer: 10, // must recover above threshold + 10 to re-arm alert
} as const;

export function getAffordability(
  coins: number,
  cost: number
): { canAfford: boolean; missing: number } {
  const safeCoins = Math.max(0, Math.floor(Number.isFinite(coins) ? coins : 0));
  const safeCost = Math.max(0, Math.ceil(Number.isFinite(cost) ? cost : 0));
  const missing = Math.max(0, safeCost - safeCoins);
  return { canAfford: missing === 0, missing };
}

// ------------------------------------------------------------
// SILO & BARN STORAGE
// ------------------------------------------------------------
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

export function getItemStorageType(category: string | undefined): 'silo' | 'barn' | null {
  if (category === 'seed' || category === 'crop') return 'silo';
  if (category === 'animal_product' || category === 'crafted' || category === 'pet_food' || category === 'fertilizer') {
    return 'barn';
  }
  return null;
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
    const st = getItemStorageType(catMap.get(itemId));
    if (st === 'silo') siloUsed += qty;
    else if (st === 'barn') barnUsed += qty;
  }
  return {
    siloUsed,
    siloCapacity: getSiloCapacity(siloLevel),
    barnUsed,
    barnCapacity: getBarnCapacity(barnLevel),
  };
}

// ------------------------------------------------------------
// REBALANCED CROP ECONOMY (v0.7 Live Mode: 2m .. 120m)
// Harvest returns strictly 1 replacement seed (zero seed-duplication loop,
// zero soft-lock at 0 coins). Raw crop selling yields modest margins;
// artisan factory processing & multi-item NPC orders drive strong progression.
// ------------------------------------------------------------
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
  { id: 'wheat', tier: 'early', unlockLevel: 1, seedPrice: 8, cropSellPrice: 6, growthSecondsLive: 120, growthSecondsDemo: 15, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 6 },
  { id: 'corn', tier: 'early', unlockLevel: 1, seedPrice: 12, cropSellPrice: 10, growthSecondsLive: 300, growthSecondsDemo: 20, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 9 },
  { id: 'carrot', tier: 'early', unlockLevel: 1, seedPrice: 15, cropSellPrice: 12, growthSecondsLive: 480, growthSecondsDemo: 25, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 12 },
  { id: 'radish', tier: 'early', unlockLevel: 2, seedPrice: 18, cropSellPrice: 15, growthSecondsLive: 600, growthSecondsDemo: 28, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 14 },
  { id: 'soybean', tier: 'early', unlockLevel: 2, seedPrice: 20, cropSellPrice: 17, growthSecondsLive: 720, growthSecondsDemo: 30, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 16 },
  { id: 'strawberry', tier: 'early', unlockLevel: 2, seedPrice: 26, cropSellPrice: 22, growthSecondsLive: 1200, growthSecondsDemo: 35, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 20 },
  { id: 'sugarcane', tier: 'mid', unlockLevel: 3, seedPrice: 32, cropSellPrice: 27, growthSecondsLive: 1800, growthSecondsDemo: 40, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 25 },
  { id: 'tomato', tier: 'mid', unlockLevel: 4, seedPrice: 38, cropSellPrice: 33, growthSecondsLive: 2400, growthSecondsDemo: 45, yieldMin: 2, yieldMax: 3, seedReturnMin: 1, seedReturnMax: 1, xpReward: 30 },
  { id: 'sunflower', tier: 'mid', unlockLevel: 5, seedPrice: 48, cropSellPrice: 44, growthSecondsLive: 3600, growthSecondsDemo: 55, yieldMin: 2, yieldMax: 2, seedReturnMin: 1, seedReturnMax: 1, xpReward: 38 },
  { id: 'tulip', tier: 'late', unlockLevel: 6, seedPrice: 60, cropSellPrice: 56, growthSecondsLive: 5400, growthSecondsDemo: 65, yieldMin: 2, yieldMax: 2, seedReturnMin: 1, seedReturnMax: 1, xpReward: 48 },
  { id: 'pumpkin', tier: 'late', unlockLevel: 8, seedPrice: 75, cropSellPrice: 72, growthSecondsLive: 7200, growthSecondsDemo: 75, yieldMin: 2, yieldMax: 2, seedReturnMin: 1, seedReturnMax: 1, xpReward: 62 },
];

export const FACTORY_ECONOMY: Record<FactoryId, { buildCost: number; unlockLevel: number; tier: ProgressionTier; slotUpgradeBase: number }> = {
  feed_mill: { buildCost: 0, unlockLevel: 1, tier: 'early', slotUpgradeBase: 1000 },
  bakery: { buildCost: 1000, unlockLevel: 2, tier: 'early', slotUpgradeBase: 1000 },
  dairy: { buildCost: 1500, unlockLevel: 3, tier: 'mid', slotUpgradeBase: 1000 },
  jam: { buildCost: 2000, unlockLevel: 4, tier: 'mid', slotUpgradeBase: 1000 },
};

export const ANIMAL_ECONOMY: Record<
  AnimalSpecies,
  {
    cost: number;
    unlockLevel: number;
    sellPrice: number;
    productionSecondsLive: number;
    productionSecondsDemo: number;
    feedItemId: 'feed_poultry' | 'feed_cattle';
    productItemId: string;
    tier: ProgressionTier;
  }
> = {
  chicken: { cost: 140, unlockLevel: 1, sellPrice: 26, productionSecondsLive: 900, productionSecondsDemo: 25, feedItemId: 'feed_poultry', productItemId: 'prod_egg', tier: 'early' }, // 15 phút
  duck: { cost: 220, unlockLevel: 2, sellPrice: 36, productionSecondsLive: 1200, productionSecondsDemo: 30, feedItemId: 'feed_poultry', productItemId: 'prod_duck_egg', tier: 'early' }, // 20 phút
  cow: { cost: 390, unlockLevel: 2, sellPrice: 54, productionSecondsLive: 1800, productionSecondsDemo: 45, feedItemId: 'feed_cattle', productItemId: 'prod_milk', tier: 'early' }, // 30 phút
  sheep: { cost: 480, unlockLevel: 3, sellPrice: 66, productionSecondsLive: 2400, productionSecondsDemo: 50, feedItemId: 'feed_cattle', productItemId: 'prod_wool', tier: 'mid' }, // 40 phút
  goat: { cost: 520, unlockLevel: 4, sellPrice: 70, productionSecondsLive: 2700, productionSecondsDemo: 55, feedItemId: 'feed_cattle', productItemId: 'prod_goat_milk', tier: 'mid' }, // 45 phút
  pig: { cost: 600, unlockLevel: 4, sellPrice: 86, productionSecondsLive: 3300, productionSecondsDemo: 60, feedItemId: 'feed_cattle', productItemId: 'prod_pork', tier: 'mid' }, // 55 phút
};

/**
 * Computes progressive plot unlock cost.
 */
export function getPlotUnlockCost(plotIndex: number): number {
  if (plotIndex < 4) return 0;
  return 80 + Math.max(0, plotIndex - 3) * 65;
}

/**
 * Computes progressive upgrade cost for Silo/Barn storage (1,000 - 2,000+ xu).
 */
export function getStorageUpgradeCost(currentLevel: number): number {
  return 1000 + Math.max(0, currentLevel - 1) * 500;
}

/**
 * Computes progressive upgrade cost for shared buildings (house, pet_room, barn, etc.).
 */
export function getBuildingUpgradeCost(currentLevel: number): number {
  return 1000 * Math.max(1, Math.floor(currentLevel));
}

/**
 * Computes progressive factory queue slot upgrade cost (slot 2->3: 1000, 3->4: 1500, 4->5: 2000).
 */
export function getFactorySlotUpgradeCost(currentSlots: number): number {
  return 1000 + Math.max(0, Math.floor(currentSlots) - 2) * 500;
}

/**
 * v0.7.3 — Hay Day-inspired truck order pricing:
 * Trades coins for XP & Hearts! Simple 2-item orders pay ~78% of raw sell value;
 * complex 5-item + crafted orders pay up to ~106% (+small capped level bonus).
 * Forces a real choice: sell directly (100% coins, 0 XP) vs deliver orders (XP + Hearts + mission).
 */
export function computeOrderReward(
  rawValue: number,
  level: number,
  hasCraftedItem: boolean,
  conditionCount = 2
): { coins: number; xp: number; hearts: number } {
  const countMult = conditionCount >= 5 ? 0.98 : conditionCount === 4 ? 0.92 : conditionCount === 3 ? 0.85 : 0.78;
  const craftMult = hasCraftedItem ? 0.08 : 0;
  const levelBonus = 1 + Math.min(0.12, Math.max(0, level - 1) * 0.015);
  return {
    coins: Math.max(20, Math.round(rawValue * (countMult + craftMult) * levelBonus)),
    xp: Math.max(20, Math.round(rawValue * (0.28 + conditionCount * 0.05) * levelBonus)),
    hearts: conditionCount >= 4 || hasCraftedItem ? 5 : conditionCount === 3 ? 4 : 3,
  };
}

const NPC_CUSTOMERS = [
  'Tiệm Trà Hoa Sen',
  'Quán Cà Phê Mây',
  'Bếp Nhà Bông',
  'Sạp Nông Sản Xanh',
  'Tiệm Bánh Mật Ong',
  'Chợ Sáng Ven Đồi',
  'Quán Ăn Bình Minh',
  'Cửa Hàng Cổ Tích',
];

const ORDERABLE_CATEGORIES = new Set(['crop', 'animal_product', 'crafted']);

/**
 * Generates a balanced, level-appropriate multi-condition NPC order:
 *   - Early (Lv 1-3): 2 unique items
 *   - Mid (Lv 4-7): 2-4 unique items
 *   - Late (Lv 8+): 3-5 unique items
 * Guarantees zero duplicate item_id, only unlocked catalog items, no feed/flour filler.
 */
export function generateBalancedOrder(
  level: number,
  itemsCatalog: Pick<ItemCatalog, 'id' | 'category' | 'sell_price' | 'unlock_level'>[],
  rng: () => number = Math.random,
  idSeed = Date.now()
): OrderItem {
  const lv = Math.max(1, Math.floor(level));
  const tier = getProgressionTier(lv);
  const eligible = itemsCatalog.filter(
    (it) =>
      ORDERABLE_CATEGORIES.has(it.category) &&
      it.unlock_level <= lv &&
      it.sell_price > 0 &&
      !it.id.startsWith('feed_') &&
      !it.id.startsWith('ing_')
  );

  // Fallback safeguard if catalog subset is tiny
  const pool = eligible.length > 0 ? [...eligible] : itemsCatalog.filter((it) => it.category === 'crop' && it.sell_price > 0);
  const targetCount =
    tier === 'early'
      ? Math.min(2, pool.length)
      : tier === 'mid'
        ? Math.min(2 + Math.floor(rng() * 3), pool.length) // 2..4
        : Math.min(3 + Math.floor(rng() * 3), pool.length); // 3..5

  // Shuffle deterministically with rng
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [pool[i], pool[j]] = [pool[j]!, pool[i]!];
  }

  // Prefer mixing categories so mid/late orders combine crops + animal goods + crafted items
  const picked: typeof pool = [];
  const usedIds = new Set<string>();
  const preferredCats = ['crop', 'animal_product', 'crafted'];
  for (const cat of preferredCats) {
    if (picked.length >= targetCount) break;
    const candidate = pool.find((p) => p.category === cat && !usedIds.has(p.id));
    if (candidate) {
      picked.push(candidate);
      usedIds.add(candidate.id);
    }
  }
  for (const candidate of pool) {
    if (picked.length >= targetCount) break;
    if (!usedIds.has(candidate.id)) {
      picked.push(candidate);
      usedIds.add(candidate.id);
    }
  }

  const requirements = picked.map((it) => {
    let minQty = 4;
    let maxQty = 6;
    if (it.category === 'crop') {
      minQty = tier === 'early' ? 4 : tier === 'mid' ? 6 : 8;
      maxQty = tier === 'early' ? 6 : tier === 'mid' ? 9 : 12;
    } else if (it.category === 'animal_product') {
      minQty = tier === 'early' ? 2 : tier === 'mid' ? 3 : 4;
      maxQty = tier === 'early' ? 4 : tier === 'mid' ? 5 : 6;
    } else {
      minQty = tier === 'late' ? 2 : 1;
      maxQty = tier === 'early' ? 1 : tier === 'mid' ? 2 : 3;
    }
    const qty = minQty + Math.floor(rng() * (maxQty - minQty + 1));
    return { item_id: it.id, qty };
  });

  const itemMap = new Map(picked.map((p) => [p.id, p]));
  const rawValue = requirements.reduce((sum, r) => sum + (itemMap.get(r.item_id)?.sell_price ?? 10) * r.qty, 0);
  const hasCrafted = picked.some((p) => p.category === 'crafted');
  const reward = computeOrderReward(rawValue, lv, hasCrafted, requirements.length);
  const customerName = NPC_CUSTOMERS[Math.floor(rng() * NPC_CUSTOMERS.length)] ?? NPC_CUSTOMERS[0]!;

  return {
    id: `demo-order-${idSeed}-${Math.floor(rng() * 10000)}`,
    couple_id: 'demo-couple-local',
    customer_name: customerName,
    requirements,
    reward_coins: reward.coins,
    reward_xp: reward.xp,
    reward_hearts: reward.hearts,
    status: 'open',
    expires_at: new Date(Date.now() + 86_400_000).toISOString(),
  };
}

/**
 * Economy sanity helper used by unit tests to verify seed sustainability & crafting profit.
 */
export function getCropEconomy(cropId: string): CropEconomyRow | undefined {
  return CROP_ECONOMY.find((c) => c.id === cropId);
}

/**
 * Simulates 24 hours of realistic play (assuming active sessions, capped cycles/day)
 * for Early, Mid, and Late tiers to validate there is no runaway coin inflation or soft-lock.
 */
export function simulate24HourEconomy(tier: ProgressionTier): {
  rawCropRevenue: number;
  animalRevenue: number;
  orderRevenue: number;
  totalRevenue: number;
  estimatedFeedCost: number;
  netCoins: number;
} {
  const secDay = 86_400;
  // Assume realistic active player checks in up to ~6 cycles/day (not robotic 24/7)
  const plots = tier === 'early' ? 4 : tier === 'mid' ? 8 : 12;
  const cropId = tier === 'early' ? 'wheat' : tier === 'mid' ? 'sugarcane' : 'pumpkin';
  const crop = getCropEconomy(cropId)!;
  const maxTheoreticalCycles = Math.floor(secDay / crop.growthSecondsLive);
  const realisticCycles = Math.min(maxTheoreticalCycles, tier === 'early' ? 10 : tier === 'mid' ? 8 : 6);
  const avgYield = (crop.yieldMin + crop.yieldMax) / 2;
  const rawCropRevenue = Math.round(plots * realisticCycles * avgYield * crop.cropSellPrice);

  // Animals (poultry + cattle)
  const animalCount = tier === 'early' ? 1 : tier === 'mid' ? 3 : 5;
  const avgAnimal = tier === 'early' ? ANIMAL_ECONOMY.chicken : tier === 'mid' ? ANIMAL_ECONOMY.cow : ANIMAL_ECONOMY.pig;
  const animalCycles = Math.min(Math.floor(secDay / avgAnimal.productionSecondsLive), tier === 'early' ? 6 : tier === 'mid' ? 5 : 4);
  const animalRevenue = Math.round(animalCount * animalCycles * avgAnimal.sellPrice);
  const estimatedFeedCost = Math.round(animalCount * animalCycles * (tier === 'early' ? 6 : 12)); // self-milled wheat/carrot cost

  // Tighter v0.7.3 model: truck orders trade coins for XP/Hearts (78%-106% of raw value),
  // so only late-game complex crafted orders add a modest bonus over direct sales.
  const orderBonusRate = tier === 'early' ? 0 : tier === 'mid' ? 0.04 : 0.1;
  const orderRevenue = Math.round((rawCropRevenue + animalRevenue) * orderBonusRate);

  const totalRevenue = rawCropRevenue + animalRevenue + orderRevenue;
  return {
    rawCropRevenue,
    animalRevenue,
    orderRevenue,
    totalRevenue,
    estimatedFeedCost,
    netCoins: totalRevenue - estimatedFeedCost,
  };
}
