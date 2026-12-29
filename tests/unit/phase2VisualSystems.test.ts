import { describe, it, expect } from 'vitest';
import {
  computePeekOcclusionAlpha,
  DEPTH_LAYERS,
  depthForFootY,
  depthForShadow,
  isInCameraView,
} from '@/game/world/DepthSystem';
import { WindSystem, WIND_SENSITIVITY } from '@/game/world/WindSystem';
import { computeDiurnalShadowFactor, SUN_LIGHT_DIR } from '@/game/world/ShadowSystem';

describe('Phase 2 Pure 2D Visual Systems', () => {
  it('maintains semantic depth ordering (shadow < contact AO < footY < canopy)', () => {
    const footY = 480;
    expect(depthForShadow(footY, false)).toBeLessThan(depthForShadow(footY, true));
    expect(depthForShadow(footY, true)).toBeLessThan(depthForFootY(footY));
    expect(depthForFootY(footY)).toBeLessThan(depthForFootY(footY, DEPTH_LAYERS.CANOPY_BIAS));
    expect(DEPTH_LAYERS.TERRAIN).toBeLessThan(DEPTH_LAYERS.PEN_GROUND);
    expect(DEPTH_LAYERS.PEN_GROUND).toBeLessThan(DEPTH_LAYERS.CLOUD_SHADOWS);
    expect(DEPTH_LAYERS.CLOUD_SHADOWS).toBeLessThan(DEPTH_LAYERS.TWILIGHT_OVERLAY);
  });

  it('computes peek-through occlusion alpha only when an actor is behind the canopy bounds', () => {
    const anchorX = 300;
    const anchorY = 400;
    // Actor directly in front -> full opacity
    expect(computePeekOcclusionAlpha([{ x: 300, y: 420 }], anchorX, anchorY, 80, 180, 0.56)).toBe(1);
    // Actor far to the side -> full opacity
    expect(computePeekOcclusionAlpha([{ x: 460, y: 310 }], anchorX, anchorY, 80, 180, 0.56)).toBe(1);
    // Actor tucked behind canopy -> translucent peek!
    expect(computePeekOcclusionAlpha([{ x: 310, y: 320 }], anchorX, anchorY, 80, 180, 0.56)).toBe(0.56);
    // Actor too far above tree -> full opacity
    expect(computePeekOcclusionAlpha([{ x: 300, y: 120 }], anchorX, anchorY, 80, 180, 0.56)).toBe(1);
  });

  it('culls offscreen coordinates correctly with camera worldView margin', () => {
    const view = { x: 100, y: 100, width: 640, height: 360 };
    expect(isInCameraView(view, 400, 250, 100)).toBe(true);
    expect(isInCameraView(view, 40, 250, 100)).toBe(true); // within margin
    expect(isInCameraView(view, -100, 250, 100)).toBe(false); // outside margin
    expect(isInCameraView(view, 400, 900, 100)).toBe(false);
  });

  it('produces spatially-varying breeze waves and respects HIGH / MEDIUM / LOW particle budgets', () => {
    const wind = new WindSystem();
    wind.setTier('high');
    wind.update(16);
    wind.update(45);
    const highSwayA = wind.getSwayAngle(200, 200, WIND_SENSITIVITY.TREE_OAK);
    const highSwayB = wind.getSwayAngle(950, 600, WIND_SENSITIVITY.TREE_OAK);
    expect(Math.abs(highSwayA - highSwayB)).toBeGreaterThan(0.01);
    expect(wind.getParticleBudget()).toBe(28);
    expect(wind.shouldAnimateAmbient()).toBe(true);

    wind.setTier('medium');
    wind.update(16);
    expect(wind.getParticleBudget()).toBe(14);
    expect(wind.shouldAnimateAmbient()).toBe(true);

    wind.setTier('low');
    wind.update(16);
    expect(wind.getSwayAngle(200, 200, WIND_SENSITIVITY.TREE_OAK)).toBe(0);
    expect(wind.getParticleBudget()).toBe(4);
    expect(wind.shouldAnimateAmbient()).toBe(false);
  });

  it('modulates shadow alpha smoothly from bright day to deep night with NW->SE light direction', () => {
    expect(SUN_LIGHT_DIR.x).toBeGreaterThan(0);
    expect(SUN_LIGHT_DIR.y).toBeGreaterThan(0);
    const day = computeDiurnalShadowFactor(0.0);
    const sunset = computeDiurnalShadowFactor(0.2);
    const night = computeDiurnalShadowFactor(0.4);
    expect(day).toBe(1);
    expect(sunset).toBeLessThan(day);
    expect(night).toBeLessThan(sunset);
    expect(night).toBeGreaterThanOrEqual(0.35);
  });
});
