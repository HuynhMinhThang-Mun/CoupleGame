import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BUILDABLE_CATALOG,
  createStarterWorldBuildings,
  getYardStaticExclusions,
  validateBuildingPlacement,
} from '@/game/core/placementGrid';
import { YARD_OBJECTS } from '@/game/core/worldConfig';

const ROOT = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

describe('Full Game Audit & Gameplay Stabilization Regressions', () => {
  it('aligns BUILDABLE_CATALOG footprints with SQL migration 0013 buy_world_building and starter buildings', () => {
    const m13 = read('supabase/migrations/20261224000013_v071_hardcore_economy_and_bath_sponge.sql');
    const starters = createStarterWorldBuildings();

    for (const def of BUILDABLE_CATALOG) {
      const starter = starters.find((s) => s.buildingKey === def.buildingKey);
      if (starter && starter.category !== 'decor') {
        expect(def.footprintW, `Starter width mismatch for ${def.buildingKey}`).toBe(starter.footprintW);
        expect(def.footprintH, `Starter height mismatch for ${def.buildingKey}`).toBe(starter.footprintH);
      }

      if (def.cost > 0) {
        const re = new RegExp(`when '${def.buildingKey}'\\s+then v_cat := '[^']+';\\s+v_cost := (\\d+);\\s+v_unlock_lv := (\\d+);\\s+v_fw := (\\d+);\\s+v_fh := (\\d+);`);
        const match = m13.match(re);
        expect(match, `Missing SQL 0013 entry for ${def.buildingKey}`).not.toBeNull();
        expect(def.cost).toBe(Number(match![1]));
        expect(def.unlockLevel).toBe(Number(match![2]));
        expect(def.footprintW).toBe(Number(match![3]));
        expect(def.footprintH).toBe(Number(match![4]));
      }
    }
  });

  it('protects all critical static yard props in getYardStaticExclusions()', () => {
    const exclusions = getYardStaticExclusions();
    const ids = new Set(exclusions.map((e) => e.id));
    for (const requiredId of [
      'house_main',
      'mailbox_front',
      'well_garden',
      'picnic_table',
      'pond',
      'crop_grid',
      'order_board',
      'market_stall',
      'delivery_truck',
      'barn_storage',
      'farm_tool_station',
      'farm_storage',
      'pet_bath',
      'scratch_post',
      'pet_bed_yard',
      'food_bowl',
      'water_bowl',
      'pet_ball',
    ]) {
      expect(ids.has(requiredId), `Missing static exclusion for ${requiredId}`).toBe(true);
    }

    // Attempting to place a building directly on top of the Silo crate or food bowl must fail
    const silo = YARD_OBJECTS.find((o) => o.id === 'farm_storage')!;
    const bowl = YARD_OBJECTS.find((o) => o.id === 'food_bowl')!;
    expect(
      validateBuildingPlacement({
        x: silo.x,
        y: silo.y,
        footprintW: 128,
        footprintH: 96,
        rotation: 0,
        placedBuildings: [],
      }).valid
    ).toBe(false);
    expect(
      validateBuildingPlacement({
        x: bowl.x,
        y: bowl.y,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: [],
      }).valid
    ).toBe(false);
  });

  it('removes all raw second strings and fixes storage/bath/fishing/rotation bugs in YardScene', () => {
    const yard = read('src/game/scenes/YardScene.ts');
    expect(yard).not.toContain('${rem}s');
    expect(yard).toContain('formatCountdown(rem)');

    // Direct tap harvest guards Silo capacity BEFORE playing sound/animation
    const plotTapIdx = yard.indexOf('private onPlotTapped(');
    const plotTapBlock = yard.slice(plotTapIdx, plotTapIdx + 1350);
    expect(plotTapBlock).toContain('storage.siloUsed + 3 > storage.siloCapacity');
    expect(plotTapBlock.indexOf('storage.siloUsed + 3 > storage.siloCapacity')).toBeLessThan(
      plotTapBlock.indexOf('soundEngine.playHarvest()')
    );

    // Bath sequence resets animation on 0 uses and does not drift Y by +6px
    const bathIdx = yard.indexOf('private runBathSequence(');
    const bathBlock = yard.slice(bathIdx, bathIdx + 3600);
    expect(bathBlock).toContain("pet.playAnim(pet.isSleeping ? 'sleep' : 'idle', true)");
    expect(bathBlock).not.toContain('y: origY + 6');

    // Stale fishing session guard & waiting hold when RPC is slow
    const readyIdx = yard.indexOf("uiEvents.on('fishing:sessionReady'");
    expect(yard.slice(readyIdx, readyIdx + 320)).toContain('this.fishing.sessionId !== null');
    expect(yard).toContain('this.fishing.awaitingServerSession && !this.latestSnapshot?.isDemoMode');

    // Rotated pen repositions label/badge/careStation
    const posIdx = yard.indexOf('private positionBuildingVisual(');
    const posBlock = yard.slice(posIdx, posIdx + 850);
    expect(posBlock).toContain('getRotatedFootprint(item.footprintW, item.footprintH, item.rotation)');
    expect(posBlock).toContain('vis.careStation?.setPosition');

    // Dynamic camera pan for collect tools
    const eggIdx = yard.indexOf("} else if (tool === 'collect_egg') {");
    expect(yard.slice(eggIdx, eggIdx + 240)).toContain("this.getPenBounds('chicken_coop')");
  });

  it('prevents stuck walk animation and leaks in PetEntity', () => {
    const pet = read('src/game/pets/PetEntity.ts');
    expect(pet).toContain('const stateBefore = this.animState;');
    expect(pet).toContain("this.playAnim(this.isSleeping ? 'sleep' : 'idle', true);");
    expect(pet).toContain('override destroy(fromScene?: boolean): void');
    expect(pet).toContain('this.scene?.tweens?.killTweensOf(this.sprite)');
  });

  it('preserves rollback baseline, refreshes world objects, and forwards feed itemId in HouseScene', () => {
    const house = read('src/game/scenes/HouseScene.ts');
    expect(house).toContain('const rollbackBase = fv.pendingSave');
    expect(house).toContain("this.sendPetToFurn(pet, 'indoor_bowl', 'feed_quick', itemId);");
    const saveResIdx = house.indexOf('private applySaveResult(');
    expect(house.slice(saveResIdx, saveResIdx + 1000)).toContain('pet.setWorldObjects(updatedDefs)');
  });

  it('hardens GameWorldScreen wheel actions, demo alerts/harvest/food stats, and double-click guards', () => {
    const world = read('src/game/ui/GameWorldScreen.tsx');
    const shop = read('src/components/common/UnifiedFarmShop.tsx');
    expect(world).toContain("} else if (actionId === 'open_storage') {");
    expect(world).toContain("} else if (actionId === 'open_farm_station') {");
    expect(world).toContain('demoStateRef.current.pets');
    expect(world).toContain('if (getRemainingSeconds(p.ready_at) > 0)');
    expect(world).toContain("req.itemId === 'food_gourmet'");
    expect(world).toContain("pendingKeys[`upgrade_factory:${openFactoryDef.id}`]");
    expect(shop).toContain("pendingKeys[`buy_wb:${def.buildingKey}`]");
    expect(shop).toContain("pendingKeys[`yard_decor:${selectedDecorSlot}`]");
  });

  it('subscribes farms realtime, guards concurrent runRpc, and protects offline queue on JWT expiry', () => {
    const store = read('src/stores/useGameStore.ts');
    expect(store).toContain("table: 'farms'");
    expect(store).toContain('if (options.pendingKey && get().pendingKeys[options.pendingKey])');
    expect(store).toContain("String(error.code ?? '').toUpperCase() === 'PGRST301'");
    expect(store).toContain('/jwt expired/i');

    const app = read('src/App.tsx');
    expect(app).toContain("chState !== 'joined' && chState !== 'joining'");

    const couple = read('src/components/screens/CoupleScreen.tsx');
    expect(couple).toContain('clearFlipTimer()');

    const pets = read('src/components/screens/PetsScreen.tsx');
    expect(pets).toContain('savingStyle');

    const link = read('src/components/auth/CoupleLinkScreen.tsx');
    expect(link).toMatch(/disabled=\{genBusy\}[\s\S]{0,240}Đổi mã mới/);
  });
});
