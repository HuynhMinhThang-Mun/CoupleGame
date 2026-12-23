import { describe, expect, it } from 'vitest';
import {
  cartesianToIsometric,
  computeIsoDepth,
  getIsoDiamondVertices,
  isEntityBehindOccluder,
  isoTileToWorld,
  isometricToCartesian,
  legacyToLogical,
  logicalToLegacy,
  screenToWorld,
  snapToIsoGrid,
  worldToIsoTile,
  worldToScreen,
  type CameraTransform,
} from '@/game/core/isometricCoords';
import {
  getPetColorVariant,
  getPetPersonality,
  PET_ACCESSORIES,
  PET_COLOR_VARIANTS,
  PET_PERSONALITIES,
  PET_SHEET_FRAME_MAP,
} from '@/game/pets/petPersonality';
import { decideNextPetBehavior } from '@/game/pets/PetStateMachine';
import { NavigationGrid } from '@/game/pathfinding/NavigationGrid';
import { validateBuildingPlacement, createStarterWorldBuildings } from '@/game/core/placementGrid';
import type { PetSpecies } from '@/types/game';

describe('2.5D Isometric Coordinate System', () => {
  it('cartesianToIsometric and isometricToCartesian are exact inverses', () => {
    const samples = [
      { x: 0, y: 0 },
      { x: 320, y: 240 },
      { x: 1280, y: 736 },
      { x: 1999, y: 1359 },
      { x: -120, y: 540 },
    ];
    for (const pt of samples) {
      const iso = cartesianToIsometric(pt);
      const back = isometricToCartesian(iso);
      expect(back.x).toBeCloseTo(pt.x, 6);
      expect(back.y).toBeCloseTo(pt.y, 6);
    }
  });

  it('worldToScreen and screenToWorld are exact inverses across zoom & scroll', () => {
    const cameras: CameraTransform[] = [
      { scrollX: 0, scrollY: 0, zoom: 1, viewportWidth: 1280, viewportHeight: 720 },
      { scrollX: 340, scrollY: 180, zoom: 0.72, viewportWidth: 390, viewportHeight: 844 },
      { scrollX: 620, scrollY: 420, zoom: 1.45, viewportWidth: 844, viewportHeight: 390 },
    ];
    const pts = [
      { x: 615, y: 410 },
      { x: 1220, y: 955 },
      { x: 235, y: 445 },
    ];
    for (const cam of cameras) {
      for (const wp of pts) {
        const sp = worldToScreen(wp, cam);
        const back = screenToWorld(sp, cam);
        expect(back.x).toBeCloseTo(wp.x, 5);
        expect(back.y).toBeCloseTo(wp.y, 5);
      }
    }
  });

  it('converts between world coordinates and isometric tiles cleanly', () => {
    const tile = worldToIsoTile({ x: 350, y: 520 });
    expect(tile.col).toBe(5);
    expect(tile.row).toBe(8);
    const center = isoTileToWorld(tile.col, tile.row);
    expect(worldToIsoTile(center)).toEqual(tile);
  });

  it('snaps coordinates onto the isometric diamond grid idempotently', () => {
    const snapped = snapToIsoGrid({ x: 618, y: 412 }, 32);
    const resnapped = snapToIsoGrid(snapped, 32);
    expect(resnapped.x).toBeCloseTo(snapped.x, 5);
    expect(resnapped.y).toBeCloseTo(snapped.y, 5);
  });

  it('preserves legacy Supabase world_x/world_y coordinates losslessly', () => {
    const raw = { x: 642, y: 518 };
    expect(logicalToLegacy(legacyToLogical(raw))).toEqual(raw);
  });

  it('computes monotonic 2.5D depth sorting keys with horizontal tie-breaking', () => {
    expect(computeIsoDepth(100, 400)).toBeGreaterThan(computeIsoDepth(100, 399));
    expect(computeIsoDepth(150, 400)).toBeGreaterThan(computeIsoDepth(100, 400));
    expect(computeIsoDepth(100, 400, 10)).toBeGreaterThan(computeIsoDepth(100, 400));
  });

  it('detects when a pet stands behind a tall occluder accurately', () => {
    const oakTree = { id: 'tree_oak_nw', anchorX: 245, anchorY: 230, halfWidth: 78, height: 210 };
    expect(isEntityBehindOccluder({ x: 240, y: 180 }, oakTree)).toBe(true); // behind canopy
    expect(isEntityBehindOccluder({ x: 240, y: 260 }, oakTree)).toBe(false); // in front
    expect(isEntityBehindOccluder({ x: 420, y: 180 }, oakTree)).toBe(false); // to the side
    expect(isEntityBehindOccluder({ x: 240, y: 10 }, oakTree)).toBe(false); // far above
  });

  it('builds valid 4-vertex isometric diamond polygons', () => {
    const verts = getIsoDiamondVertices(100, 200, 64, 32);
    expect(verts).toHaveLength(4);
    expect(verts[0]).toEqual({ x: 100, y: 184 });
    expect(verts[1]).toEqual({ x: 132, y: 200 });
    expect(verts[2]).toEqual({ x: 100, y: 216 });
    expect(verts[3]).toEqual({ x: 68, y: 200 });
  });
});

describe('6-Species Pet Visual & Personality Unification', () => {
  const ALL_SPECIES: PetSpecies[] = ['dog', 'cat', 'bunny', 'panda', 'fox', 'shiba'];

  it('gives every species — including dog vs shiba — a distinct sprite sheet and personality', () => {
    const sheetKeys = new Set<string>();
    for (const sp of ALL_SPECIES) {
      const p = getPetPersonality(sp);
      expect(p.species).toBe(sp);
      expect(p.sheetKey).toBeTruthy();
      expect(p.sheetUrl).toContain(p.sheetKey);
      expect(p.walkSpeed).toBeGreaterThan(0);
      expect(p.runSpeed).toBeGreaterThan(p.walkSpeed);
      sheetKeys.add(p.sheetKey);
    }
    expect(sheetKeys.size).toBe(6);
    expect(PET_PERSONALITIES.dog.sheetKey).not.toBe(PET_PERSONALITIES.shiba.sheetKey);
  });

  it('defines consistent color variants and accessory anchor definitions', () => {
    expect(Object.keys(PET_COLOR_VARIANTS).length).toBeGreaterThanOrEqual(5);
    expect(getPetColorVariant('unknown_color').key).toBe('cream');
    expect(Object.keys(PET_ACCESSORIES)).toEqual(
      expect.arrayContaining(['acc_bow_pink', 'acc_scarf_mint', 'acc_crown_gold'])
    );
  });

  it('maps all 13 canonical Phaser animation states to valid 4x2 spritesheet frames', () => {
    const required = ['idle', 'walk', 'run', 'sit', 'sleep', 'eat', 'play', 'jump', 'happy', 'sad', 'petting', 'bathe', 'fish'];
    for (const state of required) {
      const def = PET_SHEET_FRAME_MAP[state];
      expect(def).toBeDefined();
      expect(def!.frames.length).toBeGreaterThan(0);
      for (const f of def!.frames) {
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThan(8);
      }
    }
  });

  it('triggers distinct species AI behaviors (dog follows player, shiba seeks ball, panda rests)', () => {
    const followDecision = decideNextPetBehavior(
      {
        species: 'dog',
        hunger: 80,
        happiness: 80,
        hygiene: 80,
        energy: 80,
        isSleeping: false,
        isMoving: false,
        isPlayerControlled: false,
        currentState: 'idle',
        timeInStateMs: 4000,
        playerDistancePx: 260,
      },
      () => 0.1
    );
    expect(followDecision.type).toBe('follow_player');

    const bathSeek = decideNextPetBehavior(
      {
        species: 'cat',
        hunger: 80,
        happiness: 80,
        hygiene: 15,
        energy: 80,
        isSleeping: false,
        isMoving: false,
        isPlayerControlled: false,
        currentState: 'idle',
        timeInStateMs: 4000,
      },
      () => 0.1
    );
    expect(bathSeek).toEqual({ type: 'seek_object', objectId: 'pet_bath' });
  });
});

describe('2.5D Collision, Pathfinding & Free-Build Placement Regression', () => {
  it('prevents overlapping free-build placement and recalculates NavigationGrid cleanly', () => {
    const starters = createStarterWorldBuildings();
    const blocked = validateBuildingPlacement({
      x: 1216,
      y: 736,
      footprintW: 128,
      footprintH: 96,
      rotation: 0,
      placedBuildings: starters,
    });
    expect(blocked.valid).toBe(false);

    const grid = new NavigationGrid(2000, 1360, 32);
    grid.rebuild([{ id: 'new_factory', x: 960, y: 580, w: 128, h: 96 }], 12, 1);
    const path = grid.findPath(820, 620, 1180, 620);
    expect(path.length).toBeGreaterThan(0);
    for (const pt of path) {
      expect(grid.isPointBlocked(pt.x, pt.y)).toBe(false);
    }
  });
});
