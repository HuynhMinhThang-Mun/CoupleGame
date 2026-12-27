import type { WorldTimePhase } from '../core/types';
import { getServerNowMs } from '@/lib/serverTime';

/**
 * Deterministic Synchronized Day/Night World Cycle for Together Garden.
 *
 * - Computed purely from synchronized server UTC time (`getServerNowMs()`)
 *   so BOTH partners always experience the EXACT same morning/day/sunset/night
 *   without ANY database writes, polling, or drift!
 * - STRICTLY independent from UI Light/Dark Mode.
 * - STRICTLY independent from crop growth, factory timers, pet energy, or economy.
 * - Full cozy day cycle = 24 real-world minutes:
 *     0.00 – 0.18 (~4.3 min): MORNING  (soft peach-gold dawn)
 *     0.18 – 0.60 (~10.1 min): DAY     (bright natural daylight)
 *     0.60 – 0.78 (~4.3 min): SUNSET   (warm golden-amber dusk)
 *     0.78 – 1.00 (~5.3 min): NIGHT    (gentle cozy indigo night with warm lanterns & fireflies)
 */
export const WORLD_CYCLE_DURATION_MS = 24 * 60 * 1000;

export interface WorldLightingState {
  phase: WorldTimePhase;
  labelVi: string;
  emoji: string;
  /** 0..1 position inside the 24-minute cycle */
  progress: number;
  /** Ambient tint RGB hex for world overlay */
  ambientColor: number;
  /** Ambient overlay opacity (strictly capped so sprites never lose clarity!) */
  ambientAlpha: number;
  /** 0..1 warm lamp / window / lantern glow intensity */
  warmLightIntensity: number;
  /** 0..1 firefly & star visibility */
  nightLifeIntensity: number;
  /** 0..1 moonlight reflection intensity on lotus pond */
  moonReflectionAlpha: number;
  /** 0..1 sunlit cloud shadow visibility */
  sunCloudAlpha: number;
  /** House interior window beam color tint */
  windowColor: number;
  /** House interior window beam alpha */
  windowAlpha: number;
}

interface PhaseKeyframe {
  t: number;
  rgb: readonly [number, number, number];
  alpha: number;
  warm: number;
  nightLife: number;
  moon: number;
  cloud: number;
  winRgb: readonly [number, number, number];
  winAlpha: number;
}

const KEYFRAMES: ReadonlyArray<PhaseKeyframe> = [
  // Dawn transition (entering Morning)
  {
    t: 0.0,
    rgb: [68, 52, 92],
    alpha: 0.22,
    warm: 0.65,
    nightLife: 0.35,
    moon: 0.25,
    cloud: 0.03,
    winRgb: [255, 204, 152],
    winAlpha: 0.14,
  },
  // Peak Morning (soft peach-golden sunrise)
  {
    t: 0.09,
    rgb: [255, 212, 168],
    alpha: 0.14,
    warm: 0.26,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.09,
    winRgb: [255, 232, 186],
    winAlpha: 0.26,
  },
  // Entering Day
  {
    t: 0.18,
    rgb: [255, 248, 235],
    alpha: 0.0,
    warm: 0.0,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.14,
    winRgb: [255, 246, 216],
    winAlpha: 0.18,
  },
  // Peak Day
  {
    t: 0.56,
    rgb: [255, 246, 224],
    alpha: 0.0,
    warm: 0.0,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.14,
    winRgb: [255, 240, 200],
    winAlpha: 0.18,
  },
  // Early Sunset (warm golden hour)
  {
    t: 0.64,
    rgb: [248, 138, 68],
    alpha: 0.20,
    warm: 0.62,
    nightLife: 0.18,
    moon: 0.08,
    cloud: 0.07,
    winRgb: [255, 178, 96],
    winAlpha: 0.28,
  },
  // Deep Sunset (amber-rose dusk)
  {
    t: 0.74,
    rgb: [176, 78, 108],
    alpha: 0.27,
    warm: 0.92,
    nightLife: 0.55,
    moon: 0.28,
    cloud: 0.02,
    winRgb: [255, 138, 102],
    winAlpha: 0.22,
  },
  // Cozy Night (deep twilight indigo — sprites stay vivid & legible while lanterns glow warmly!)
  {
    t: 0.82,
    rgb: [18, 26, 68],
    alpha: 0.40,
    warm: 1.0,
    nightLife: 1.0,
    moon: 0.88,
    cloud: 0.0,
    winRgb: [152, 188, 248],
    winAlpha: 0.15,
  },
  // Late Night
  {
    t: 0.94,
    rgb: [18, 26, 68],
    alpha: 0.39,
    warm: 0.98,
    nightLife: 0.96,
    moon: 0.84,
    cloud: 0.0,
    winRgb: [152, 188, 248],
    winAlpha: 0.15,
  },
  // Wrap to t = 1.0 (matches t = 0.0 seamlessly!)
  {
    t: 1.0,
    rgb: [68, 52, 92],
    alpha: 0.22,
    warm: 0.65,
    nightLife: 0.35,
    moon: 0.25,
    cloud: 0.03,
    winRgb: [255, 204, 152],
    winAlpha: 0.14,
  },
];

export const WORLD_PHASE_META: Record<WorldTimePhase, { labelVi: string; emoji: string }> = {
  morning: { labelVi: 'Buổi sáng', emoji: '🌅' },
  day: { labelVi: 'Ban ngày', emoji: '☀️' },
  sunset: { labelVi: 'Hoàng hôn', emoji: '🌇' },
  night: { labelVi: 'Ban đêm', emoji: '🌙' },
};

const PHASE_SAMPLE_PROGRESS: Record<WorldTimePhase, number> = {
  morning: 0.09,
  day: 0.38,
  sunset: 0.68,
  night: 0.87,
};

let overridePhase: WorldTimePhase | null = null;
let devTimeScale = 1;
let devOriginRealMs = 0;
let devOriginWorldMs = 0;

/**
 * Reads optional `?worldTime=morning|day|sunset|night` URL parameter for QA/inspection.
 * Never activates automatically in normal gameplay unless explicitly passed.
 */
export function readInitialWorldTimeOverride(): WorldTimePhase | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = new URLSearchParams(window.location.search).get('worldTime')?.toLowerCase();
    if (val === 'morning' || val === 'day' || val === 'sunset' || val === 'night') {
      return val;
    }
  } catch {
    return null;
  }
  return null;
}

export function setWorldTimeOverride(phase: WorldTimePhase | null): void {
  overridePhase = phase;
}

export function getWorldTimeOverride(): WorldTimePhase | null {
  return overridePhase;
}

/**
 * Development helper to speed up the cycle without affecting gameplay timers.
 */
export function setWorldTimeSpeedForDev(multiplier: number): void {
  const safe = Math.max(1, Math.min(240, multiplier));
  devOriginRealMs = Date.now();
  devOriginWorldMs = getServerNowMs();
  devTimeScale = safe;
}

export function getPhaseFromProgress(progress: number): WorldTimePhase {
  const p = ((progress % 1) + 1) % 1;
  if (p < 0.18) return 'morning';
  if (p < 0.60) return 'day';
  if (p < 0.78) return 'sunset';
  return 'night';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function rgbToHex(r: number, g: number, b: number): number {
  return ((Math.round(r) & 0xff) << 16) | ((Math.round(g) & 0xff) << 8) | (Math.round(b) & 0xff);
}

export function getWorldCycleProgress(nowMs = getServerNowMs()): number {
  if (overridePhase) return PHASE_SAMPLE_PROGRESS[overridePhase];
  const effectiveMs =
    devTimeScale > 1
      ? devOriginWorldMs + (Date.now() - devOriginRealMs) * devTimeScale
      : nowMs;
  return (((effectiveMs % WORLD_CYCLE_DURATION_MS) + WORLD_CYCLE_DURATION_MS) % WORLD_CYCLE_DURATION_MS) /
    WORLD_CYCLE_DURATION_MS;
}

export function computeWorldLighting(nowMs = getServerNowMs()): WorldLightingState {
  const progress = getWorldCycleProgress(nowMs);
  const phase = overridePhase ?? getPhaseFromProgress(progress);
  const meta = WORLD_PHASE_META[phase];

  let prev = KEYFRAMES[0]!;
  let next = KEYFRAMES[KEYFRAMES.length - 1]!;
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    const a = KEYFRAMES[i]!;
    const b = KEYFRAMES[i + 1]!;
    if (progress >= a.t && progress <= b.t) {
      prev = a;
      next = b;
      break;
    }
  }

  const span = Math.max(0.0001, next.t - prev.t);
  // Smoothstep easing for buttery sky/ambient transitions (zero abrupt jumps!)
  const rawT = Math.max(0, Math.min(1, (progress - prev.t) / span));
  const t = rawT * rawT * (3 - 2 * rawT);

  const r = lerp(prev.rgb[0], next.rgb[0], t);
  const g = lerp(prev.rgb[1], next.rgb[1], t);
  const b = lerp(prev.rgb[2], next.rgb[2], t);

  const wr = lerp(prev.winRgb[0], next.winRgb[0], t);
  const wg = lerp(prev.winRgb[1], next.winRgb[1], t);
  const wb = lerp(prev.winRgb[2], next.winRgb[2], t);

  return {
    phase,
    labelVi: meta.labelVi,
    emoji: meta.emoji,
    progress,
    ambientColor: rgbToHex(r, g, b),
    ambientAlpha: lerp(prev.alpha, next.alpha, t),
    warmLightIntensity: lerp(prev.warm, next.warm, t),
    nightLifeIntensity: lerp(prev.nightLife, next.nightLife, t),
    moonReflectionAlpha: lerp(prev.moon, next.moon, t),
    sunCloudAlpha: lerp(prev.cloud, next.cloud, t),
    windowColor: rgbToHex(wr, wg, wb),
    windowAlpha: lerp(prev.winAlpha, next.winAlpha, t),
  };
}
