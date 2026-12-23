import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  ANIMAL_ECONOMY,
  ANIMAL_PEN_CATALOG,
  BATH_SPONGE_COST,
  BATH_SPONGE_MAX_USES,
  BATH_SPONGE_USES_PER_BUY,
  CROP_ECONOMY,
  FACTORY_ECONOMY,
  FISHING_ROD_COST,
  FISHING_ROD_MAX_USES,
  FISHING_ROD_USES_PER_BUY,
  PET_ALERT_THRESHOLDS,
  computeOrderReward,
  computeStorageSummary,
  generateBalancedOrder,
  getBarnCapacity,
  getBuildingUpgradeCost,
  getFactorySlotUpgradeCost,
  getPenForSpecies,
  getPlotUnlockCost,
  getProgressionTier,
  getSiloCapacity,
  getStorageUpgradeCost,
  simulate24HourEconomy,
  xpNeededForLevel,
} from '@/game/core/economyConfig';
import { DEMO_ITEMS } from '@/game/core/demoWorld';
import { FACTORY_CATALOG } from '@/game/core/catalogV3';

describe('v0.7 — Economy, Times, Fishing Rod, Orders & Storage Verification', () => {
  it('enforces requested Live Mode crop growth times (2m .. 120m) & no seed-duplication loop', () => {
    const expectedSeconds: Record<string, number> = {
      wheat: 120,
      corn: 300,
      carrot: 480,
      radish: 600,
      soybean: 720,
      strawberry: 1200,
      sugarcane: 1800,
      tomato: 2400,
      sunflower: 3600,
      tulip: 5400,
      pumpkin: 7200,
    };
    for (const crop of CROP_ECONOMY) {
      expect(crop.growthSecondsLive).toBe(expectedSeconds[crop.id]);
      expect(crop.growthSecondsLive).toBeGreaterThan(crop.growthSecondsDemo);
      // Strictly 1 seed back: no duplication loop, no soft-lock at 0 coins!
      expect(crop.seedReturnMin).toBe(1);
      expect(crop.seedReturnMax).toBe(1);
      expect(crop.yieldMin).toBeGreaterThanOrEqual(2);
      expect(crop.cropSellPrice * crop.yieldMin).toBeGreaterThan(crop.seedPrice);
      expect(crop.xpReward).toBeGreaterThan(0);
    }
  });

  it('enforces requested Live Mode animal production times (15m .. 55m)', () => {
    expect(ANIMAL_ECONOMY.chicken.productionSecondsLive).toBe(900);
    expect(ANIMAL_ECONOMY.duck.productionSecondsLive).toBe(1200);
    expect(ANIMAL_ECONOMY.cow.productionSecondsLive).toBe(1800);
    expect(ANIMAL_ECONOMY.sheep.productionSecondsLive).toBe(2400);
    expect(ANIMAL_ECONOMY.goat.productionSecondsLive).toBe(2700);
    expect(ANIMAL_ECONOMY.pig.productionSecondsLive).toBe(3300);
  });

  it('simulates 24h Early / Mid / Late gameplay without runaway inflation or soft-lock', () => {
    const early = simulate24HourEconomy('early');
    const mid = simulate24HourEconomy('mid');
    const late = simulate24HourEconomy('late');

    expect(early.netCoins).toBeGreaterThan(0);
    expect(mid.netCoins).toBeGreaterThan(early.netCoins);
    expect(late.netCoins).toBeGreaterThan(mid.netCoins);

    // Early players cannot afford all mid/late factories from 2 wheat harvests
    const totalFactories =
      FACTORY_ECONOMY.bakery.buildCost +
      FACTORY_ECONOMY.dairy.buildCost +
      FACTORY_ECONOMY.jam.buildCost;
    const twoWheatHarvests = 2 * 4 * (CROP_ECONOMY[0]!.cropSellPrice * 2);
    expect(twoWheatHarvests).toBeLessThan(totalFactories);
    expect(getProgressionTier(2)).toBe('early');
    expect(getProgressionTier(5)).toBe('mid');
    expect(getProgressionTier(9)).toBe('late');
    expect(xpNeededForLevel(8)).toBeGreaterThan(xpNeededForLevel(4));
  });

  it('generates level-scaled multi-condition NPC orders without duplicate or locked items', () => {
    const fullCatalog = [
      ...DEMO_ITEMS,
      { id: 'crop_pumpkin', category: 'crop', sell_price: 72, unlock_level: 8 },
      { id: 'craft_cake', category: 'crafted', sell_price: 110, unlock_level: 4 },
      { id: 'craft_cheese', category: 'crafted', sell_price: 88, unlock_level: 5 },
      { id: 'craft_bread', category: 'crafted', sell_price: 48, unlock_level: 2 },
    ];

    const earlyOrder = generateBalancedOrder(2, fullCatalog, () => 0.5, 1);
    expect(earlyOrder.requirements.length).toBe(2);
    expect(new Set(earlyOrder.requirements.map((r) => r.item_id)).size).toBe(earlyOrder.requirements.length);

    const midOrder = generateBalancedOrder(5, fullCatalog, () => 0.5, 2);
    expect(midOrder.requirements.length).toBeGreaterThanOrEqual(2);
    expect(midOrder.requirements.length).toBeLessThanOrEqual(4);
    expect(new Set(midOrder.requirements.map((r) => r.item_id)).size).toBe(midOrder.requirements.length);

    const lateOrder = generateBalancedOrder(9, fullCatalog, () => 0.9, 3);
    expect(lateOrder.requirements.length).toBeGreaterThanOrEqual(3);
    expect(lateOrder.requirements.length).toBeLessThanOrEqual(5);
    expect(new Set(lateOrder.requirements.map((r) => r.item_id)).size).toBe(lateOrder.requirements.length);

    // Every requested item must be unlocked and in catalog
    const itemMap = new Map(fullCatalog.map((i) => [i.id, i]));
    for (const req of earlyOrder.requirements) {
      expect(itemMap.get(req.item_id)?.unlock_level ?? 99).toBeLessThanOrEqual(2);
    }

    // Complexity & crafted items reward modestly more, while simple orders underpay raw value (Hay Day trade-off)
    const r2 = computeOrderReward(100, 2, false, 2);
    const r5 = computeOrderReward(100, 8, true, 5);
    expect(r2.coins).toBeLessThan(100);
    expect(r5.coins).toBeGreaterThan(r2.coins);
    expect(r5.coins).toBeLessThanOrEqual(120);
    expect(r5.hearts).toBeGreaterThan(r2.hearts);
  });

  it('assigns every farm animal species to its dedicated pen and reusable collect tool', () => {
    expect(ANIMAL_PEN_CATALOG.map((p) => p.id)).toEqual([
      'chicken_coop',
      'cow_pasture',
      'sheep_pasture',
      'pig_pasture',
    ]);
    expect(getPenForSpecies('chicken').collectTool).toBe('collect_egg');
    expect(getPenForSpecies('cow').collectTool).toBe('collect_milk');
    expect(getPenForSpecies('sheep').collectTool).toBe('collect_wool');
    expect(getPenForSpecies('pig').collectTool).toBe('collect_pork');
    expect(ANIMAL_ECONOMY.pig.productItemId).toBe('prod_pork');
  });

  it('validates Silo/Barn storage separation, fishing rod limits, and alert thresholds', () => {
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

    expect(FISHING_ROD_COST).toBe(60);
    expect(FISHING_ROD_USES_PER_BUY).toBe(5);
    expect(FISHING_ROD_MAX_USES).toBe(20);
    expect(PET_ALERT_THRESHOLDS.hunger).toBe(25);
    expect(PET_ALERT_THRESHOLDS.hygiene).toBe(25);
    expect(PET_ALERT_THRESHOLDS.energy).toBe(20);
  });

  it('verifies migration 0012 contains server-side guards for rod, storage, alerts & orders', () => {
    const sqlPath = path.join(process.cwd(), 'supabase/migrations/20261224000012_v07_gameplay_refinement.sql');
    const sql = fs.readFileSync(sqlPath, 'utf8');
    expect(sql).toMatch(/NO_FISHING_ROD/);
    expect(sql).toMatch(/buy_fishing_rod/);
    expect(sql).toMatch(/fishing_rod_uses/);
    expect(sql).toMatch(/BARN_FULL_STORAGE/);
    expect(sql).toMatch(/SILO_FULL/);
    expect(sql).toMatch(/upgrade_storage/);
    expect(sql).toMatch(/sync_pet_care_alerts/);
    expect(sql).toMatch(/_generate_balanced_order/);
    expect(sql).not.toMatch(/\bdrop\s+table\b/i);
    expect(sql).not.toMatch(/\btruncate\b/i);
  });

  it('verifies v0.7.1 hardcore upgrades (1000-2000 xu), zero-feed block, bath sponge & tougher missions', () => {
    expect(getStorageUpgradeCost(1)).toBe(1000);
    expect(getStorageUpgradeCost(2)).toBe(1500);
    expect(getStorageUpgradeCost(3)).toBe(2000);
    expect(getBuildingUpgradeCost(1)).toBe(1000);
    expect(getBuildingUpgradeCost(2)).toBe(2000);
    expect(getFactorySlotUpgradeCost(2)).toBe(1000);
    expect(getFactorySlotUpgradeCost(4)).toBe(2000);
    expect(FACTORY_ECONOMY.bakery.buildCost).toBe(1000);
    expect(FACTORY_ECONOMY.dairy.buildCost).toBe(1500);
    expect(FACTORY_ECONOMY.jam.buildCost).toBe(2000);
    expect(BATH_SPONGE_COST).toBe(120);
    expect(BATH_SPONGE_USES_PER_BUY).toBe(5);
    expect(BATH_SPONGE_MAX_USES).toBe(20);
    for (const pen of ANIMAL_PEN_CATALOG) {
      expect(pen.feedFallbackCoins).toBe(0);
    }

    const sql13Path = path.join(
      process.cwd(),
      'supabase/migrations/20261224000013_v071_hardcore_economy_and_bath_sponge.sql'
    );
    const sql13 = fs.readFileSync(sql13Path, 'utf8');
    expect(sql13).toMatch(/INSUFFICIENT_FEED/);
    expect(sql13).toMatch(/CRAFT_ONLY_FEED/);
    expect(sql13).toMatch(/NO_BATH_SPONGE/);
    expect(sql13).toMatch(/buy_bath_sponge/);
    expect(sql13).toMatch(/mill_pig_premium_feed/);
    expect(sql13).toMatch(/weekly_harvest.*60/);
    expect(sql13).not.toMatch(/\bdrop\s+table\b/i);
    expect(sql13).not.toMatch(/\btruncate\b/i);
  });

  it('verifies v0.7.3 factory recipes take 20m..2h30m, heavy inputs (>5 / >10), tighter orders & stay synced with migration 0017', () => {
    const sql17 = fs.readFileSync(
      path.join(process.cwd(), 'supabase/migrations/20261224000017_v073_hardcore_orders_and_inputs.sql'),
      'utf8'
    );
    let recipesOverTen = 0;
    for (const factory of FACTORY_CATALOG) {
      for (const rec of factory.recipes) {
        expect(rec.durationSec).toBeGreaterThanOrEqual(1200); // >= 20 minutes
        const totalInputs = rec.ingredients.reduce((sum, i) => sum + i.qty, 0);
        expect(totalInputs, `${rec.id} should require > 5 total inputs`).toBeGreaterThan(5);
        if (totalInputs > 10) recipesOverTen++;
        expect(sql17).toContain(`when '${rec.id}' then`);
        expect(sql17).toContain(`v_duration_sec := ${rec.durationSec};`);
        expect(sql17).toContain(`v_coin_bonus := ${rec.coinBonus};`);
      }
    }
    expect(recipesOverTen).toBeGreaterThanOrEqual(9);
    expect(sql17).toContain('0.78');
    expect(sql17).toContain('0.98');
    expect(sql17).not.toMatch(/\bdrop\s+table\b/i);
    expect(sql17).not.toMatch(/\btruncate\b/i);
  });
});
