import { describe, expect, it } from 'vitest';
import {
  PLACEMENT_GRID_SIZE,
  createStarterWorldBuildings,
  findNearestValidPlacement,
  getRotatedFootprint,
  normalizeRotation,
  snapToGrid,
  validateBuildingPlacement,
} from '@/game/core/placementGrid';
import { FARM_PLOT_COORDS, YARD_HEIGHT, YARD_POND, YARD_WIDTH } from '@/game/core/worldConfig';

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

  it('allows placement in expanded 2560x1760 east/south zones and rejects true out-of-bounds', () => {
    const starters = createStarterWorldBuildings();
    expect(YARD_WIDTH).toBe(2560);
    expect(YARD_HEIGHT).toBe(1760);

    // East meadow zone (previously failed against old 1952 bound!)
    expect(
      validateBuildingPlacement({
        x: 2368,
        y: 1024,
        footprintW: 128,
        footprintH: 96,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(true);

    // Far east edge right on margin boundary fails (2496 + 64 = 2560 > 2512)
    expect(
      validateBuildingPlacement({
        x: 2496,
        y: 1024,
        footprintW: 128,
        footprintH: 96,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // Bench near fountain is excluded so decor cannot spawn on top of it
    expect(
      validateBuildingPlacement({
        x: 912,
        y: 742,
        footprintW: 88,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(false);

    // findNearestValidPlacement escapes pond / bench cleanly
    const escaped = findNearestValidPlacement({
      startX: 912,
      startY: 742,
      footprintW: 88,
      footprintH: 64,
      rotation: 0,
      placedBuildings: starters,
    });
    expect(escaped.valid).toBe(true);
    expect(
      validateBuildingPlacement({
        x: escaped.x,
        y: escaped.y,
        footprintW: 88,
        footprintH: 64,
        rotation: 0,
        placedBuildings: starters,
      }).valid
    ).toBe(true);
  });
});
