import type { WorldTimePhase } from '../core/types';
import { getServerNowMs } from '@/lib/serverTime';

/**
 * Real-Time Synchronized Day/Night World Cycle (Vietnam UTC+7 / Asia/Ho_Chi_Minh).
 *
 * - Computed purely from synchronized server UTC time (`getServerNowMs()`) + UTC+7 offset
 *   so BOTH partners always see the exact real-world morning/day/sunset/night in Vietnam
 *   without ANY database writes, polling, or device clock spoofing!
 * - STRICTLY independent from UI Light/Dark Mode.
 * - STRICTLY independent from crop growth, factory timers, pet energy, or economy.
 * - Real 24-hour Vietnam schedule:
 *     05:00 – 08:00 (0.208 – 0.333): MORNING  (soft peach-gold dawn)
 *     08:00 – 16:30 (0.333 – 0.688): DAY      (bright natural daylight)
 *     16:30 – 18:30 (0.688 – 0.771): SUNSET   (warm golden-amber dusk)
 *     18:30 – 05:00 (0.771 – 0.208): NIGHT    (cozy indigo night with warm lanterns & fireflies)
 */
export const WORLD_TIMEZONE_OFFSET_MS = 7 * 60 * 60 * 1000; // Vietnam UTC+7 (no DST)
export const WORLD_CYCLE_DURATION_MS = 24 * 60 * 60 * 1000; // Full 24h day

export interface WorldLightingState {
  phase: WorldTimePhase;
  labelVi: string;
  emoji: string;
  /** 0..1 position inside the 24-hour Vietnam day (0 = 00:00, 0.5 = 12:00, 0.79 = ~19:00) */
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
  t: number; // fraction of 24h Vietnam day (hour / 24)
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
  // 00:00 Midnight (cozy indigo night)
  {
    t: 0.0,
    rgb: [18, 26, 68],
    alpha: 0.40,
    warm: 1.0,
    nightLife: 1.0,
    moon: 0.88,
    cloud: 0.0,
    winRgb: [152, 188, 248],
    winAlpha: 0.15,
  },
  // 04:30 Late Night (right before dawn)
  {
    t: 4.5 / 24,
    rgb: [28, 34, 78],
    alpha: 0.36,
    warm: 0.92,
    nightLife: 0.85,
    moon: 0.7,
    cloud: 0.0,
    winRgb: [164, 194, 248],
    winAlpha: 0.14,
  },
  // 05:30 Early Dawn (entering Morning)
  {
    t: 5.5 / 24,
    rgb: [255, 200, 162],
    alpha: 0.16,
    warm: 0.42,
    nightLife: 0.18,
    moon: 0.1,
    cloud: 0.06,
    winRgb: [255, 224, 178],
    winAlpha: 0.24,
  },
  // 06:45 Golden Morning
  {
    t: 6.75 / 24,
    rgb: [255, 214, 172],
    alpha: 0.12,
    warm: 0.18,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.10,
    winRgb: [255, 234, 188],
    winAlpha: 0.26,
  },
  // 08:00 Bright Day begins
  {
    t: 8.0 / 24,
    rgb: [255, 248, 235],
    alpha: 0.0,
    warm: 0.0,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.14,
    winRgb: [255, 246, 216],
    winAlpha: 0.18,
  },
  // 14:30 Peak Midday (strictly clear daylight, zero lamp glow)
  {
    t: 14.5 / 24,
    rgb: [255, 248, 232],
    alpha: 0.0,
    warm: 0.0,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.14,
    winRgb: [255, 244, 212],
    winAlpha: 0.18,
  },
  // 16:15 Late Afternoon (still bright day)
  {
    t: 16.25 / 24,
    rgb: [255, 244, 218],
    alpha: 0.02,
    warm: 0.06,
    nightLife: 0.0,
    moon: 0.0,
    cloud: 0.13,
    winRgb: [255, 232, 186],
    winAlpha: 0.20,
  },
  // 17:15 Sunset Golden Hour
  {
    t: 17.25 / 24,
    rgb: [248, 138, 68],
    alpha: 0.20,
    warm: 0.65,
    nightLife: 0.20,
    moon: 0.08,
    cloud: 0.06,
    winRgb: [255, 178, 96],
    winAlpha: 0.28,
  },
  // 18:10 Deep Amber-Rose Dusk
  {
    t: 18.17 / 24,
    rgb: [168, 76, 112],
    alpha: 0.28,
    warm: 0.94,
    nightLife: 0.62,
    moon: 0.36,
    cloud: 0.02,
    winRgb: [255, 138, 102],
    winAlpha: 0.20,
  },
  // 18:45 Cozy Night (settled indigo — 19:00 Vietnam is unmistakably Night!)
  {
    t: 18.75 / 24,
    rgb: [18, 26, 68],
    alpha: 0.40,
    warm: 1.0,
    nightLife: 1.0,
    moon: 0.88,
    cloud: 0.0,
    winRgb: [152, 188, 248],
    winAlpha: 0.15,
  },
  // 24:00 Wrap seamlessly back to 00:00
  {
    t: 1.0,
    rgb: [18, 26, 68],
    alpha: 0.40,
    warm: 1.0,
    nightLife: 1.0,
    moon: 0.88,
    cloud: 0.0,
    winRgb: [152, 188, 248],
    winAlpha: 0.15,
  },
];

export const WORLD_PHASE_META: Record<WorldTimePhase, { labelVi: string; emoji: string }> = {
  morning: { labelVi: 'Buổi sáng', emoji: '🌅' },
  day: { labelVi: 'Ban ngày', emoji: '☀️' },
  sunset: { labelVi: 'Hoàng hôn', emoji: '🌇' },
  night: { labelVi: 'Ban đêm', emoji: '🌙' },
};

const PHASE_SAMPLE_PROGRESS: Record<WorldTimePhase, number> = {
  morning: 6.75 / 24,
  day: 12.0 / 24,
  sunset: 17.5 / 24,
  night: 20.0 / 24,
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
  const safe = Math.max(1, Math.min(3600, multiplier));
  devOriginRealMs = Date.now();
  devOriginWorldMs = getServerNowMs();
  devTimeScale = safe;
}

export function getPhaseFromProgress(progress: number): WorldTimePhase {
  const p = ((progress % 1) + 1) % 1;
  const hour = p * 24;
  if (hour >= 5 && hour < 8) return 'morning';
  if (hour >= 8 && hour < 16.5) return 'day';
  if (hour >= 16.5 && hour < 18.5) return 'sunset';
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
  const vietnamMs = effectiveMs + WORLD_TIMEZONE_OFFSET_MS;
  return (((vietnamMs % WORLD_CYCLE_DURATION_MS) + WORLD_CYCLE_DURATION_MS) % WORLD_CYCLE_DURATION_MS) /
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
