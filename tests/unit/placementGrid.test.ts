import { describe, expect, it } from 'vitest';
import {
  PLACEMENT_GRID_SIZE,
  createStarterWorldBuildings,
  getRotatedFootprint,
  normalizeRotation,
  snapToGrid,
  validateBuildingPlacement,
} from '@/game/core/placementGrid';
import { FARM_PLOT_COORDS, YARD_POND } from '@/game/core/worldConfig';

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
        x: YARD_POND.x + YARD_POND.w * 0.5,
        y: YARD_POND.y + YARD_POND.h * 0.5,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Inside 4x4 crop field
    const midPlot = FARM_PLOT_COORDS[5]!;
    expect(
      validateBuildingPlacement({
        x: midPlot.x,
        y: midPlot.y,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Directly on top of feed_mill
    const feedMill = starters.find((b) => b.buildingKey === 'feed_mill')!;
    expect(
      validateBuildingPlacement({
        x: feedMill.worldX,
        y: feedMill.worldY,
        footprintW: 128,
        footprintH: 96,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Clear open meadow spot is valid!
    expect(
      validateBuildingPlacement({
        x: 320,
        y: 1280,
        footprintW: 96,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(true);
  });
});
