import { describe, expect, it } from 'vitest';
import { HOUSE_DB_ITEM_MAP, HOUSE_DEFAULT_FURNITURE } from '@/game/core/worldConfig';
import {
  resolveFurniturePosition,
  resolveInitialWorldScene,
  resolvePetSpawnPosition,
} from '@/game/core/worldPersistence';
import { createDefaultDemoWorld } from '@/game/core/demoWorld';

describe('P0 — Furniture & Pet Persistence Overhaul', () => {
  it('maps ALL 9 movable HouseScene furniture items to unique DB slots and item IDs', () => {
    const movable = HOUSE_DEFAULT_FURNITURE.filter((f) => f.category !== 'door');
    expect(movable.length).toBe(9);

    const usedSlots = new Set<string>();
    for (const def of movable) {
      const dbId = HOUSE_DB_ITEM_MAP[def.id];
      expect(dbId, `Missing DB mapping for ${def.id}`).toBeTruthy();
      expect(def.decorationSlot, `Missing slot for ${def.id}`).toBeDefined();
      expect(def.room, `Missing room for ${def.id}`).toBeDefined();
      const slotKey = `${def.room}:${def.decorationSlot}`;
      expect(usedSlots.has(slotKey), `Duplicate slot ${slotKey}`).toBe(false);
      usedSlots.add(slotKey);
    }
  });

  it('hydrates furniture rotation, flip, and clamped coordinates safely', () => {
    const res = resolveFurniturePosition(
      { pos_x: 480, pos_y: 390, flipped: true, rotation: 270 },
      320,
      410
    );
    expect(res).toEqual({ x: 480, y: 390, flipped: true, rotation: 270, hydrated: true });

    const norm = resolveFurniturePosition(
      { pos_x: 480, pos_y: 390, flipped: false, rotation: 450 },
      320,
      410
    );
    expect(norm.rotation).toBe(90);
  });

  it('restores exact pet scene, position, facing, and action on reload', () => {
    const houseSpawn = resolvePetSpawnPosition(
      {
        world_scene: 'house',
        world_x: 612,
        world_y: 428,
        facing: 'left',
        current_action: 'sleep',
        is_sleeping: false,
      },
      'house',
      480,
      560
    );
    expect(houseSpawn).toEqual({
      x: 612,
      y: 428,
      facing: 'left',
      action: 'sleep',
      hydrated: true,
    });

    expect(resolveInitialWorldScene([{ world_scene: 'house' }])).toBe('house');
    expect(resolveInitialWorldScene([{ world_scene: 'yard' }])).toBe('yard');
    expect(resolveInitialWorldScene([])).toBe('yard');
  });

  it('initializes DemoWorld with 4 separate animal pens, pig pasture, and animal feed stock', () => {
    const demo = createDefaultDemoWorld();
    expect(demo.worldBuildings.filter((b) => b.category === 'pen')).toHaveLength(4);
    expect(demo.worldBuildings.filter((b) => b.category === 'factory')).toHaveLength(4);
    expect(demo.farmAnimals.some((a) => a.species === 'pig')).toBe(true);
    expect(demo.inventories.feed_poultry).toBeGreaterThanOrEqual(1);
    expect(demo.inventories.feed_cattle).toBeGreaterThanOrEqual(1);
  });
});
