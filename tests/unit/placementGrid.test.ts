import { describe, expect, it } from 'vitest';
import {
  PLACEMENT_GRID_SIZE,
  createStarterWorldBuildings,
  getRotatedFootprint,
  normalizeRotation,
  snapToGrid,
  validateBuildingPlacement,
} from '@/game/core/placementGrid';

describe('P2 — Free Building Placement & Grid Collision', () => {
  it('snaps coordinates to 32px grid and normalizes rotations cleanly', () => {
    expect(snapToGrid(100)).toBe(96);
    expect(snapToGrid(114)).toBe(128);
    expect(snapToGrid(0)).toBe(0);
    expect(PLACEMENT_GRID_SIZE).toBe(32);

    expect(normalizeRotation(90)).toBe(90);
    expect(normalizeRotation(450)).toBe(90);
    expect(normalizeRotation(-90)).toBe(270);
    expect(getRotatedFootprint(128, 64, 90)).toEqual({ w: 64, h: 128 });
    expect(getRotatedFootprint(128, 64, 180)).toEqual({ w: 128, h: 64 });
  });

  it('has zero overlaps across all starter world buildings (4 pens, 4 factories, decor)', () => {
    const starters = createStarterWorldBuildings();
    for (const b of starters) {
      const check = validateBuildingPlacement({
        x: b.worldX,
        y: b.worldY,
        footprintW: b.footprintW,
        footprintH: b.footprintH,
        rotation: b.rotation,
        ignoreId: b.id,
        placedBuildings: starters,
      });
      expect(check.valid, `Starter building ${b.buildingKey} conflicted: ${check.reason}`).toBe(true);
    }
  });

  it('rejects out-of-bounds, pond overlap, crop grid overlap, and building overlap', () => {
    const starters = createStarterWorldBuildings();

    // Out of bounds
    expect(
      validateBuildingPlacement({
        x: 10,
        y: 10,
        footprintW: 128,
        footprintH: 96,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Inside pond
    expect(
      validateBuildingPlacement({
        x: 280,
        y: 860,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Inside 4x4 crop field
    expect(
      validateBuildingPlacement({
        x: 1380,
        y: 1080,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Directly on top of feed_mill
    expect(
      validateBuildingPlacement({
        x: 1216,
        y: 736,
        footprintW: 128,
        footprintH: 96,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Clear open meadow spot is valid!
    expect(
      validateBuildingPlacement({
        x: 416,
        y: 1184,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(true);
  });
});
