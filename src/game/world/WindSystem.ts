/**
 * Together Garden Phase 2 — Centralized Environmental Wind Controller
 *
 * Replaces dozens of uncoordinated per-object infinite tweens with ONE
 * zero-allocation travelling breeze field so trees, bushes, flowers, crops,
 * petals, oak leaves, and sunlit pollen sway harmoniously together.
 */
export type PerformanceTier = 'high' | 'medium' | 'low';

export interface WindSample {
  /** Normalized horizontal breeze direction (-1..1) */
  dirX: number;
  /** Gentle vertical ripple factor */
  dirY: number;
  /** Current global gust intensity (0.35..1.25) */
  strength: number;
  /** Horizontal drift px/sec for airborne petals & leaves */
  driftSpeedX: number;
}

export class WindSystem {
  private timeSec = 0;
  private tier: PerformanceTier = 'high';
  private sample: WindSample = {
    dirX: 0.85,
    dirY: 0.12,
    strength: 0.72,
    driftSpeedX: 28,
  };

  public setTier(tier: PerformanceTier): void {
    this.tier = tier;
  }

  public getTier(): PerformanceTier {
    return this.tier;
  }

  public update(deltaMs: number): void {
    if (this.tier === 'low') {
      this.sample.strength = 0;
      this.sample.driftSpeedX = 12;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, deltaMs / 1000));
    this.timeSec += dt;

    // Gentle NW->SE prevailing breeze with organic low-frequency gusts
    const gust =
      0.66 +
      Math.sin(this.timeSec * 0.42) * 0.24 +
      Math.sin(this.timeSec * 0.97 + 1.3) * 0.14;
    const clampedGust = Math.max(0.28, Math.min(1.22, gust));
    const scale = this.tier === 'medium' ? 0.65 : 1.0;

    this.sample.dirX = 0.82 + Math.sin(this.timeSec * 0.19) * 0.18;
    this.sample.dirY = 0.1 + Math.cos(this.timeSec * 0.27) * 0.06;
    this.sample.strength = clampedGust * scale;
    this.sample.driftSpeedX = (22 + clampedGust * 26) * this.sample.dirX;
  }

  public getSample(): Readonly<WindSample> {
    return this.sample;
  }

  /**
   * Computes smooth spatially-coherent sway angle (degrees) for a plant at (worldX, worldY).
   * Nearby plants ripple in waves rather than vibrating in lockstep!
   */
  public getSwayAngle(worldX: number, worldY: number, sensitivity: number, phaseOffset = 0): number {
    if (this.sample.strength <= 0.001) return 0;
    const spatialPhase = worldX * 0.0042 + worldY * 0.0024 + phaseOffset;
    const primary = Math.sin(this.timeSec * 1.38 - spatialPhase);
    const secondary = Math.sin(this.timeSec * 2.54 - spatialPhase * 1.35) * 0.28;
    return (primary + secondary) * this.sample.strength * sensitivity;
  }

  /**
   * Subtle crown breathing scale offset (pure 2D foliage depth feel).
   */
  public getCanopyScalePulse(worldX: number, worldY: number, amount = 0.014): number {
    if (this.sample.strength <= 0.001) return 1;
    const wave = Math.sin(this.timeSec * 1.15 - (worldX + worldY) * 0.003);
    return 1 + wave * amount * this.sample.strength;
  }

  public getParticleBudget(): number {
    if (this.tier === 'low') return 4;
    if (this.tier === 'medium') return 14;
    return 28;
  }

  public shouldAnimateAmbient(): boolean {
    return this.tier !== 'low';
  }
}

export const WIND_SENSITIVITY = {
  TREE_OAK: 1.45,
  TREE_SAKURA: 1.65,
  TREE_PINE: 0.78,
  TREE_FRUIT: 1.35,
  FLOWER_CLUSTER: 2.35,
  BUSH: 1.15,
  CROP_SPROUT: 1.65,
  CROP_GROWING: 2.1,
  CROP_MATURE: 2.7,
} as const;
