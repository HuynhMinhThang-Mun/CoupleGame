import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { TouchGestureTracker } from '@/game/core/TouchGestureTracker';

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

describe('TouchGestureTracker (mobile pan vs pinch-zoom regression)', () => {
  it('never zooms when dragging with a single finger on the canvas', () => {
    const t = new TouchGestureTracker();
    t.onDown(1, 100, 200, false);
    expect(t.isPinching()).toBe(false);
    expect(t.consumePinchRatio()).toBeNull();

    for (let x = 110; x <= 300; x += 20) {
      expect(t.onMove(1, x, 220)).toBe(true);
      expect(t.isPinching()).toBe(false);
      expect(t.consumePinchRatio()).toBeNull();
    }
  });

  it('ignores a second finger resting on HUD so 1-finger canvas drag does NOT zoom', () => {
    const t = new TouchGestureTracker();
    t.onDown(1, 20, 780, true); // touching HUD button
    t.onDown(2, 180, 320, false); // dragging canvas with other thumb
    expect(t.getCount()).toBe(1);
    expect(t.isPinching()).toBe(false);
    expect(t.onMove(2, 260, 360)).toBe(true);
    expect(t.consumePinchRatio()).toBeNull();
  });

  it('zooms smoothly ONLY when two real canvas fingers pinch, and re-anchors cleanly on 2 -> 1 release', () => {
    const t = new TouchGestureTracker();
    t.onDown(1, 100, 300, false);
    t.onDown(2, 200, 300, false); // dist = 100
    expect(t.isPinching()).toBe(true);

    t.onMove(2, 210, 300); // dist = 110 -> ratio 1.10
    const ratio = t.consumePinchRatio();
    expect(ratio).toBeCloseTo(1.1, 4);

    // Release finger 2 -> returns remaining finger 1 for smooth pan re-anchor
    const remaining = t.onUpOrCancel(2);
    expect(remaining).toEqual({ x: 100, y: 300 });
    expect(t.isPinching()).toBe(false);
    expect(t.consumePinchRatio()).toBeNull();
  });

  it('rejects single-frame glitch zoom spikes and clears stuck touches on cancel/blur', () => {
    const t = new TouchGestureTracker();
    t.onDown(1, 100, 300, false);
    t.onDown(2, 200, 300, false); // dist = 100
    t.onMove(2, 500, 300); // huge OS glitch jump dist = 400 (ratio 4.0)
    expect(t.consumePinchRatio()).toBeNull();

    t.clear();
    expect(t.getCount()).toBe(0);
    expect(t.isPinching()).toBe(false);
  });

  it('is wired into GameEngine (initial touchAction=none), YardScene, and HouseScene without raw pointer1/pointer2 checks', () => {
    const engine = read('src/game/core/GameEngine.ts');
    const createFn = engine.slice(engine.indexOf('export function createTogetherGardenGame'), engine.indexOf('export function pauseTogetherGardenGame'));
    expect(createFn).toContain("canvas.style.touchAction = 'none';");

    const yard = read('src/game/scenes/YardScene.ts');
    const house = read('src/game/scenes/HouseScene.ts');
    for (const src of [yard, house]) {
      expect(src).toContain('new TouchGestureTracker()');
      expect(src).not.toContain('this.input.pointer1.isDown && this.input.pointer2.isDown');
      expect(src).toContain('POINTER_UP_OUTSIDE');
      expect(src).toContain("'pointercancel'");
      expect(src).toContain("'touchcancel'");
    }
  });
});
