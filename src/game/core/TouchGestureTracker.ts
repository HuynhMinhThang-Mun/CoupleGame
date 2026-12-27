/**
 * Reliable multi-touch gesture tracker for Phaser 4 mobile & desktop canvases.
 *
 * Solves real-device bugs where Phaser's fixed `pointer1.isDown && pointer2.isDown`
 * turns a normal 1-finger camera pan into a wild pinch-zoom:
 *   1. Stuck ghost pointers after `touchcancel`, `pointercancel`, `blur`, or modal open.
 *   2. A finger resting on a HUD button accidentally pairing with a canvas drag finger.
 *   3. Abrupt camera jumps when lifting one finger out of a 2-finger pinch.
 *   4. Accidental tiny-jitter zoom spikes when fingers are too close together (< 16px).
 */
export interface TrackedPoint {
  x: number;
  y: number;
}

export class TouchGestureTracker {
  private active = new Map<number, TrackedPoint>();
  private lastPinchDist: number | null = null;

  onDown(id: number, x: number, y: number, isOverHud: boolean): void {
    if (isOverHud) {
      this.active.delete(id);
      return;
    }
    this.active.set(id, { x, y });
    if (this.active.size === 2) {
      this.lastPinchDist = this.computePinchDistance();
    } else if (this.active.size < 2) {
      this.lastPinchDist = null;
    }
  }

  onMove(id: number, x: number, y: number): boolean {
    const existing = this.active.get(id);
    if (!existing) return false;
    existing.x = x;
    existing.y = y;
    return true;
  }

  /**
   * Removes an ended/cancelled pointer.
   * Returns the single remaining pointer (if transitioning 2 -> 1) so the caller can
   * smoothly re-anchor pan coordinates without a camera jump.
   */
  onUpOrCancel(id: number): TrackedPoint | null {
    const hadTwo = this.active.size === 2;
    this.active.delete(id);
    if (this.active.size < 2) {
      this.lastPinchDist = null;
    }
    if (hadTwo && this.active.size === 1) {
      const remaining = this.active.values().next().value as TrackedPoint | undefined;
      return remaining ? { x: remaining.x, y: remaining.y } : null;
    }
    return null;
  }

  has(id: number): boolean {
    return this.active.has(id);
  }

  getCount(): number {
    return this.active.size;
  }

  isPinching(): boolean {
    return this.active.size === 2;
  }

  /**
   * Returns zoom multiplier ratio during an active 2-finger pinch on the canvas,
   * or `null` if fewer than 2 valid canvas fingers are active or distance is too small.
   */
  consumePinchRatio(): number | null {
    if (this.active.size !== 2) {
      this.lastPinchDist = null;
      return null;
    }
    const dist = this.computePinchDistance();
    if (dist === null || dist < 16) {
      return null;
    }
    if (this.lastPinchDist === null || this.lastPinchDist < 16) {
      this.lastPinchDist = dist;
      return null;
    }
    const rawRatio = dist / this.lastPinchDist;
    this.lastPinchDist = dist;
    // Reject single-frame jump spikes (>25% per move event) from OS touch coalescing glitches
    if (!Number.isFinite(rawRatio) || rawRatio <= 0.75 || rawRatio >= 1.25) {
      return null;
    }
    return rawRatio;
  }

  clear(): void {
    this.active.clear();
    this.lastPinchDist = null;
  }

  private computePinchDistance(): number | null {
    if (this.active.size !== 2) return null;
    const vals = [...this.active.values()];
    const a = vals[0]!;
    const b = vals[1]!;
    return Math.hypot(a.x - b.x, a.y - b.y);
  }
}
