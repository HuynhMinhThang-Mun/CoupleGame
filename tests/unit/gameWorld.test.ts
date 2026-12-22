import { describe, expect, it } from 'vitest';
import { NavigationGrid } from '@/game/pathfinding/NavigationGrid';
import { decideNextPetBehavior } from '@/game/pets/PetStateMachine';
import { createDefaultDemoWorld } from '@/game/core/demoWorld';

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
  it('spawns both cat and dog with 16 plots and starter inventory', () => {
    const world = createDefaultDemoWorld();
    expect(world.pets.some((p) => p.species === 'cat')).toBe(true);
    expect(world.pets.some((p) => p.species === 'dog')).toBe(true);
    expect(world.farmPlots).toHaveLength(16);
    expect(world.farmAnimals.length).toBeGreaterThanOrEqual(3);
    expect(world.inventories.food_biscuit).toBeGreaterThan(0);
  });
});
