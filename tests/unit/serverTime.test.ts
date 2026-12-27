import { describe, expect, it, vi, afterEach } from 'vitest';
import {
  computeDisplayPetStats,
  daysSinceDate,
  formatCountdown,
  getRemainingSeconds,
  getServerNowMs,
  getServerOffsetMs,
  parseServerUtcMs,
  resetServerTimeOffset,
  syncServerTime,
  xpNeededForLevel,
} from '@/lib/serverTime';
import { computeWorldLighting } from '@/game/world/WorldTimeCycle';
import type { Pet } from '@/types/game';

const basePet: Pet = {
  id: 'pet-1',
  couple_id: 'couple-1',
  species: 'bunny',
  name: 'Bông Kem',
  color_variant: 'cream',
  active_accessory: null,
  unlocked_accessories: [],
  hunger: 80,
  happiness: 80,
  hygiene: 80,
  energy: 60,
  xp: 0,
  level: 1,
  is_sleeping: false,
  last_stat_sync_at: '2026-12-22T00:00:00Z',
  last_interacted_by: null,
  last_interacted_at: null,
};

afterEach(() => {
  resetServerTimeOffset();
  vi.useRealTimers();
});

describe('serverTime & anti-cheat clock offset', () => {
  it('computes server clock offset ignoring tampered local device clock', () => {
    vi.useFakeTimers();
    // Suppose user fast-forwards phone clock by +2 hours
    vi.setSystemTime(new Date('2026-12-22T12:00:00Z'));
    syncServerTime('2026-12-22T10:00:00Z');

    expect(getServerOffsetMs()).toBe(-2 * 3_600_000);
    expect(new Date(getServerNowMs()).toISOString()).toBe('2026-12-22T10:00:00.000Z');

    // Crop ready at 10:30 UTC must still have 1800s left even though phone thinks it is 12:00
    expect(getRemainingSeconds('2026-12-22T10:30:00Z')).toBe(1800);
  });

  it('formats countdowns cleanly in Vietnamese', () => {
    expect(formatCountdown(0)).toBe('Sẵn sàng!');
    expect(formatCountdown(45)).toBe('45 giây');
    expect(formatCountdown(135)).toBe('2 phút 15 giây');
    expect(formatCountdown(120)).toBe('2 phút');
    expect(formatCountdown(4500)).toBe('1 giờ 15 phút');
    expect(formatCountdown(9000)).toBe('2 giờ 30 phút');
    expect(formatCountdown(7200)).toBe('2 giờ');
  });

  it('computes pet stat decay identically to server SQL rules (awake)', () => {
    const tenHoursLater = Date.parse('2026-12-22T10:00:00Z');
    const stats = computeDisplayPetStats(basePet, tenHoursLater);
    expect(stats.hunger).toBe(48); // 80 - 3.2 * 10
    expect(stats.happiness).toBe(56); // 80 - 2.4 * 10
    expect(stats.hygiene).toBe(60); // 80 - 2.0 * 10
    expect(stats.energy).toBe(34); // 60 - 2.6 * 10
    expect(stats.isSleeping).toBe(false);
  });

  it('recovers energy while sleeping and auto-wakes at 100%', () => {
    const sleepingPet: Pet = { ...basePet, is_sleeping: true, energy: 60 };
    const fourHoursLater = Date.parse('2026-12-22T04:00:00Z');
    const stats = computeDisplayPetStats(sleepingPet, fourHoursLater);
    expect(stats.energy).toBe(100); // 60 + 14 * 4 = 116 -> clamped to 100
    expect(stats.isSleeping).toBe(false); // auto-wake!
    expect(stats.hunger).toBe(74); // 80 - 1.6 * 4 = 73.6 -> 74
  });

  it('parses timezone-naive PostgreSQL timezone(\'utc\', now()) strings strictly as UTC (no -7h day/night flip!)', () => {
    vi.useFakeTimers();
    // 19:20 Vietnam (UTC+7) == 12:20 UTC
    vi.setSystemTime(new Date('2026-12-27T12:20:00Z'));

    const withZ = parseServerUtcMs('2026-12-27T12:20:00.123456Z');
    const withoutZ = parseServerUtcMs('2026-12-27T12:20:00.123456');
    const spaceSeparated = parseServerUtcMs('2026-12-27 12:20:00.123456');
    const plusOffset = parseServerUtcMs('2026-12-27T12:20:00.123456+00:00');
    const vnOffset = parseServerUtcMs('2026-12-27T19:20:00.123456+07:00');

    expect(withoutZ).toBe(withZ);
    expect(spaceSeparated).toBe(withZ);
    expect(plusOffset).toBe(withZ);
    expect(vnOffset).toBe(withZ);

    // Alternating RPC responses (no-Z vs +00:00) MUST stay firmly on Night at 19:20 VN!
    syncServerTime('2026-12-27T12:20:00.123456');
    expect(Math.abs(getServerOffsetMs())).toBeLessThan(1000);
    expect(computeWorldLighting().phase).toBe('night');

    syncServerTime('2026-12-27T12:20:02.000000+00:00');
    expect(Math.abs(getServerOffsetMs())).toBeLessThan(3000);
    expect(computeWorldLighting().phase).toBe('night');
  });

  it('calculates days since love start date & XP curve', () => {
    expect(daysSinceDate('2026-12-20', Date.parse('2026-12-22T05:00:00Z'))).toBe(3);
    expect(xpNeededForLevel(1)).toBe(100);
    expect(xpNeededForLevel(2)).toBe(225);
  });
});
