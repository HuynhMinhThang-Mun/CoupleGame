import { describe, expect, it } from 'vitest';
import {
  ANIMAL_ECONOMY,
  ANIMAL_PEN_CATALOG,
  CROP_ECONOMY,
  FACTORY_ECONOMY,
  computeOrderReward,
  computeStorageSummary,
  getBarnCapacity,
  getPenForSpecies,
  getPlotUnlockCost,
  getProgressionTier,
  getSiloCapacity,
  getStorageUpgradeCost,
  xpNeededForLevel,
} from '@/game/core/economyConfig';

describe('P3 — Economy & Progression Simulation (Early / Mid / Late)', () => {
  it('guarantees sustainable crop loops (never soft-locks via seed return)', () => {
    for (const crop of CROP_ECONOMY) {
      expect(crop.seedReturnMin).toBeGreaterThanOrEqual(1);
      expect(crop.yieldMin).toBeGreaterThanOrEqual(2);
      // Even without seed return, selling 1 harvest exceeds seed cost
      expect(crop.cropSellPrice * crop.yieldMin).toBeGreaterThan(crop.seedPrice);
      expect(crop.growthSecondsLive).toBeGreaterThan(crop.growthSecondsDemo);
      expect(crop.xpReward).toBeGreaterThan(0);
    }
  });

  it('orders Early, Mid, and Late tiers with rising prices & growth times', () => {
    const earlyWheat = CROP_ECONOMY.find((c) => c.id === 'wheat')!;
    const midSugar = CROP_ECONOMY.find((c) => c.id === 'sugarcane')!;
    const latePumpkin = CROP_ECONOMY.find((c) => c.id === 'pumpkin')!;

    expect(earlyWheat.tier).toBe('early');
    expect(midSugar.tier).toBe('mid');
    expect(latePumpkin.tier).toBe('late');

    expect(midSugar.seedPrice).toBeGreaterThan(earlyWheat.seedPrice);
    expect(latePumpkin.seedPrice).toBeGreaterThan(midSugar.seedPrice);
    expect(midSugar.growthSecondsLive).toBeGreaterThan(earlyWheat.growthSecondsLive);
    expect(latePumpkin.growthSecondsLive).toBeGreaterThan(midSugar.growthSecondsLive);
    expect(xpNeededForLevel(8)).toBeGreaterThan(xpNeededForLevel(4));
    expect(xpNeededForLevel(4)).toBeGreaterThan(xpNeededForLevel(1));
  });

  it('simulates multi-cycle play proving players cannot buy everything after 1-2 harvests', () => {
    const totalMidLateBuildCost =
      FACTORY_ECONOMY.bakery.buildCost +
      FACTORY_ECONOMY.dairy.buildCost +
      FACTORY_ECONOMY.jam.buildCost;

    // 2 early harvests of 4 wheat plots (yield 2..3 each)
    const twoWheatHarvestsCoins = 2 * 4 * (CROP_ECONOMY[0]!.cropSellPrice * 2);
    expect(twoWheatHarvestsCoins).toBeLessThan(totalMidLateBuildCost);
    expect(getProgressionTier(2)).toBe('early');
    expect(getProgressionTier(5)).toBe('mid');
    expect(getProgressionTier(9)).toBe('late');

    // Truck orders reward meaningfully more than raw selling
    const rawOrderValue = 100;
    const rawOrder = computeOrderReward(rawOrderValue, 2, false);
    const craftedOrder = computeOrderReward(rawOrderValue, 5, true);
    expect(rawOrder.coins).toBeGreaterThan(rawOrderValue * 1.25);
    expect(craftedOrder.coins).toBeGreaterThan(rawOrder.coins);
    expect(craftedOrder.hearts).toBeGreaterThan(rawOrder.hearts);
  });

  it('assigns every farm animal species to its dedicated separate pen habitat', () => {
    expect(ANIMAL_PEN_CATALOG.map((p) => p.id)).toEqual([
      'chicken_coop',
      'cow_pasture',
      'sheep_pasture',
      'pig_pasture',
    ]);
    expect(getPenForSpecies('chicken').id).toBe('chicken_coop');
    expect(getPenForSpecies('duck').id).toBe('chicken_coop');
    expect(getPenForSpecies('cow').id).toBe('cow_pasture');
    expect(getPenForSpecies('sheep').id).toBe('sheep_pasture');
    expect(getPenForSpecies('goat').id).toBe('sheep_pasture');
    expect(getPenForSpecies('pig').id).toBe('pig_pasture');
    expect(ANIMAL_ECONOMY.pig.productItemId).toBe('prod_pork');
  });

  it('computes Silo/Barn storage usage and upgrade costs accurately', () => {
    const summary = computeStorageSummary(
      { seed_wheat: 10, crop_wheat: 12, prod_egg: 5, craft_bread: 3, deco_sofa_cloud: 2 },
      [
        { id: 'seed_wheat', category: 'seed' },
        { id: 'crop_wheat', category: 'crop' },
        { id: 'prod_egg', category: 'animal_product' },
        { id: 'craft_bread', category: 'crafted' },
        { id: 'deco_sofa_cloud', category: 'furniture' },
      ],
      1,
      1
    );
    expect(summary.siloUsed).toBe(22);
    expect(summary.siloCapacity).toBe(getSiloCapacity(1));
    expect(summary.barnUsed).toBe(8);
    expect(summary.barnCapacity).toBe(getBarnCapacity(1));
    expect(getSiloCapacity(2)).toBeGreaterThan(getSiloCapacity(1));
    expect(getBarnCapacity(2)).toBeGreaterThan(getBarnCapacity(1));
    expect(getPlotUnlockCost(8)).toBeGreaterThan(getPlotUnlockCost(4));
    expect(getStorageUpgradeCost(3)).toBeGreaterThan(getStorageUpgradeCost(1));
  });
});
