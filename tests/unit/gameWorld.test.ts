import { describe, expect, it } from 'vitest';
import { NavigationGrid } from '@/game/pathfinding/NavigationGrid';
import { decideNextPetBehavior } from '@/game/pets/PetStateMachine';
import { createDefaultDemoWorld } from '@/game/core/demoWorld';
import {
  FACTORY_CATALOG,
  FISH_CATALOG,
  YARD_DECOR_CATALOG,
  YARD_DECOR_SLOTS,
  buildFactoryRuntimeStates,
  rollRandomFish,
} from '@/game/core/catalogV3';
import {
  YARD_OBJECTS,
  DELIVERY_TRUCK_SPOT,
  FARM_PLOT_COORDS,
} from '@/game/core/worldConfig';
import { createStarterWorldBuildings } from '@/game/core/placementGrid';
import { ANIMAL_PEN_CATALOG } from '@/game/core/economyConfig';

describe('NavigationGrid (A* Pathfinding & Collision)', () => {
  it('routes around rectangular obstacles without cutting through walls', () => {
    const grid = new NavigationGrid(640, 480, 32);
    grid.rebuild([{ id: 'wall', x: 240, y: 120, w: 64, h: 240 }], 8, 1);

    const path = grid.findPath(120, 240, 480, 240);
    expect(path.length).toBeGreaterThan(0);

    // Every waypoint must be walkable
    for (const pt of path) {
      expect(grid.isPointBlocked(pt.x, pt.y)).toBe(false);
    }

    // Should end near destination
    const last = path[path.length - 1]!;
    expect(Math.hypot(last.x - 480, last.y - 240)).toBeLessThan(64);
  });

  it('respects elliptical obstacles like the garden pond', () => {
    const grid = new NavigationGrid(640, 640, 32);
    grid.rebuild([{ id: 'pond', x: 200, y: 200, w: 240, h: 180, kind: 'ellipse' }], 8, 1);

    expect(grid.isPointBlocked(320, 290)).toBe(true);
    const path = grid.findPath(120, 290, 520, 290);
    expect(path.length).toBeGreaterThan(0);
    for (const pt of path) {
      expect(grid.isPointBlocked(pt.x, pt.y)).toBe(false);
    }
  });

  it('finds nearest walkable point when goal is clicked inside an obstacle', () => {
    const grid = new NavigationGrid(640, 480, 32);
    grid.rebuild([{ id: 'house', x: 220, y: 160, w: 200, h: 160 }], 8, 1);

    const path = grid.findPath(100, 380, 320, 240);
    expect(path.length).toBeGreaterThan(0);
    const last = path[path.length - 1]!;
    expect(grid.isPointBlocked(last.x, last.y)).toBe(false);
  });
});

describe('PetStateMachine (Autonomous Cozy AI)', () => {
  it('stays idle when player is controlling or pet is moving', () => {
    const d = decideNextPetBehavior({
      hunger: 50,
      happiness: 50,
      hygiene: 50,
      energy: 50,
      isSleeping: false,
      isMoving: true,
      isPlayerControlled: true,
      currentState: 'idle',
      timeInStateMs: 9999,
    });
    expect(d.type).toBe('none');
  });

  it('seeks pet bed when energy is low', () => {
    const d = decideNextPetBehavior(
      {
        hunger: 80,
        happiness: 80,
        hygiene: 80,
        energy: 15,
        isSleeping: false,
        isMoving: false,
        isPlayerControlled: false,
        currentState: 'idle',
        timeInStateMs: 5000,
      },
      () => 0.1
    );
    expect(d.type).toBe('seek_object');
    if (d.type === 'seek_object') expect(d.objectId).toBe('pet_bed_yard');
  });

  it('seeks food bowl when hungry', () => {
    const d = decideNextPetBehavior(
      {
        hunger: 20,
        happiness: 80,
        hygiene: 80,
        energy: 80,
        isSleeping: false,
        isMoving: false,
        isPlayerControlled: false,
        currentState: 'idle',
        timeInStateMs: 5000,
      },
      () => 0.1
    );
    expect(d.type).toBe('seek_object');
    if (d.type === 'seek_object') expect(d.objectId).toBe('food_bowl');
  });
});

describe('DemoWorld Integrity', () => {
  it('spawns cat, dog, and bunny with 16 plots, factories, decor slots, and starter inventory', () => {
    const world = createDefaultDemoWorld();
    expect(world.pets.some((p) => p.species === 'cat')).toBe(true);
    expect(world.pets.some((p) => p.species === 'dog')).toBe(true);
    expect(world.pets.some((p) => p.species === 'bunny')).toBe(true);
    expect(world.farmPlots).toHaveLength(16);
    expect(world.farmAnimals.length).toBeGreaterThanOrEqual(3);
    expect(world.inventories.food_biscuit).toBeGreaterThan(0);
    expect(world.factories.some((f) => f.id === 'feed_mill' && f.isBuilt)).toBe(true);
    expect(world.yardDecor.length).toBeGreaterThanOrEqual(1);
  });
});

describe('v0.3.0 Pet Actions, Fishing, Factories & Zero-Overlap Layout', () => {
  it('never interrupts active fishing or bathing animations in FSM', () => {
    const fishing = decideNextPetBehavior({
      hunger: 10,
      happiness: 10,
      hygiene: 10,
      energy: 10,
      isSleeping: false,
      isMoving: false,
      isPlayerControlled: false,
      currentState: 'fish',
      timeInStateMs: 99999,
    });
    expect(fishing.type).toBe('none');

    const bathing = decideNextPetBehavior({
      hunger: 10,
      happiness: 10,
      hygiene: 10,
      energy: 10,
      isSleeping: false,
      isMoving: false,
      isPlayerControlled: false,
      currentState: 'bathe',
      timeInStateMs: 1200,
    });
    expect(bathing.type).toBe('none');
  });

  it('rolls valid weighted fish catches from catalog', () => {
    expect(FISH_CATALOG.length).toBeGreaterThanOrEqual(8);
    const commonCatch = rollRandomFish(() => 0.05);
    expect(commonCatch.sizeCm).toBeGreaterThanOrEqual(commonCatch.fish.minCm);
    expect(commonCatch.rewardCoins).toBeGreaterThan(0);

    const legendCatch = rollRandomFish(() => 0.999);
    expect(legendCatch.fish.rarity).toBe('legendary');
    expect(legendCatch.rewardCoins).toBeGreaterThan(commonCatch.rewardCoins);
  });

  it('keeps factories and 4 separate animal pens separated cleanly with no overlap', () => {
    const starters = createStarterWorldBuildings();
    const pens = starters.filter((b) => b.category === 'pen');
    const facs = starters.filter((b) => b.category === 'factory');
    expect(pens).toHaveLength(4);
    expect(ANIMAL_PEN_CATALOG).toHaveLength(4);
    expect(facs).toHaveLength(4);

    for (let i = 0; i < FACTORY_CATALOG.length; i++) {
      if (i > 0) {
        const prev = FACTORY_CATALOG[i - 1]!;
        const curr = FACTORY_CATALOG[i]!;
        expect(Math.abs(curr.x - prev.x)).toBeGreaterThanOrEqual(180);
      }
    }
    expect(YARD_DECOR_CATALOG.length).toBeGreaterThanOrEqual(8);
    expect(YARD_DECOR_SLOTS.length).toBeGreaterThanOrEqual(8);

    // Every pen sits cleanly above the factory row!
    for (const pen of pens) {
      for (const fac of facs) {
        expect(pen.worldY + pen.footprintH * 0.5).toBeLessThanOrEqual(fac.worldY - fac.footprintH * 0.5);
      }
    }
  });
});

describe('v0.4.0 Hay Day Farm Core (Queue, Crops, Orders, Delivery Truck)', () => {
  it('includes corn, soybean, sugarcane crops and starter NPC orders in demo world', () => {
    const world = createDefaultDemoWorld();
    const cropIds = world.crops.map((c) => c.id);
    expect(cropIds).toContain('corn');
    expect(cropIds).toContain('soybean');
    expect(cropIds).toContain('sugarcane');
    expect(world.orders.length).toBeGreaterThanOrEqual(3);
    expect(world.factories.every((f) => f.slotCount >= 2 && Array.isArray(f.jobs))).toBe(true);
  });

  it('builds sorted multi-slot factory queue states from DB rows', () => {
    const states = buildFactoryRuntimeStates(
      [{ factory_id: 'bakery', is_built: true, level: 2, slot_count: 3, total_produced: 7 }],
      [
        {
          id: 'job-2',
          factory_id: 'bakery',
          recipe_id: 'bake_cake',
          output_item_id: 'craft_cake',
          output_qty: 1,
          coin_bonus: 88,
          xp_reward: 32,
          started_at: '2026-12-23T00:00:20Z',
          ready_at: '2026-12-23T00:00:45Z',
          status: 'queued',
        },
        {
          id: 'job-1',
          factory_id: 'bakery',
          recipe_id: 'bake_bread',
          output_item_id: 'craft_bread',
          output_qty: 1,
          coin_bonus: 42,
          xp_reward: 18,
          started_at: '2026-12-23T00:00:00Z',
          ready_at: '2026-12-23T00:00:18Z',
          status: 'queued',
        },
      ]
    );
    const bakery = states.find((f) => f.id === 'bakery')!;
    expect(bakery.isBuilt).toBe(true);
    expect(bakery.slotCount).toBe(3);
    expect(bakery.jobs).toHaveLength(2);
    expect(bakery.jobs[0]!.id).toBe('job-1');
    expect(bakery.activeRecipeId).toBe('bake_bread');
  });

  it('places order board and delivery truck cleanly without overlapping plots or decor slots', () => {
    const board = YARD_OBJECTS.find((o) => o.id === 'order_board');
    expect(board).toBeDefined();
    for (const slot of YARD_DECOR_SLOTS) {
      expect(Math.hypot(slot.x - board!.x, slot.y - board!.y)).toBeGreaterThanOrEqual(80);
      expect(Math.hypot(slot.x - DELIVERY_TRUCK_SPOT.x, slot.y - DELIVERY_TRUCK_SPOT.y)).toBeGreaterThanOrEqual(80);
    }
    for (const p of FARM_PLOT_COORDS) {
      expect(Math.hypot(p.x - board!.x, p.y - board!.y)).toBeGreaterThanOrEqual(120);
      expect(Math.hypot(p.x - DELIVERY_TRUCK_SPOT.x, p.y - DELIVERY_TRUCK_SPOT.y)).toBeGreaterThanOrEqual(120);
    }
  });
});
