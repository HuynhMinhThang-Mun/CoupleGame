import type { Pet } from '@/types/game';

/**
 * Server UTC clock synchronization helper.
 * Prevents clients from cheating crop timers or pet decay by changing device time.
 * Always displays estimates computed from `Date.now() + serverOffsetMs`,
 * while final validation happens strictly inside PostgreSQL RPCs.
 */
let serverOffsetMs = 0;

/**
 * Parses a timestamp returned by PostgreSQL/Supabase strictly as UTC.
 *
 * CRITICAL BUG FIX:
 * PostgreSQL's `timezone('utc', now())` returns `timestamp WITHOUT time zone`,
 * which JSON serializes as `"2026-12-27T12:20:32.123456"` (NO trailing `Z` or `+00:00`).
 * JavaScript's `Date.parse()` treats timezone-naive ISO strings as **local time** (UTC+7 in Vietnam!),
 * causing a catastrophic **-7 hour** `serverOffsetMs` swing whenever an RPC returns
 * `timezone('utc', now())` vs `v_now timestamptz` (`+00:00`) — flipping the Day/Night world
 * rapidly between Night (19:20) and Day (12:20)!
 */
export function parseServerUtcMs(iso: string | null | undefined): number {
  if (!iso || typeof iso !== 'string') return NaN;
  const trimmed = iso.trim();
  if (!trimmed) return NaN;
  // Date-only string YYYY-MM-DD -> midnight UTC
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return Date.parse(`${trimmed}T00:00:00Z`);
  }
  const normalized = trimmed.includes('T') ? trimmed : trimmed.replace(' ', 'T');
  const hasTimezone = /(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(normalized);
  return Date.parse(hasTimezone ? normalized : `${normalized}Z`);
}

export function syncServerTime(serverTimeIso: string | null | undefined): void {
  const serverMs = parseServerUtcMs(serverTimeIso);
  if (Number.isFinite(serverMs)) {
    serverOffsetMs = serverMs - Date.now();
  }
}

export function resetServerTimeOffset(): void {
  serverOffsetMs = 0;
}

export function getServerOffsetMs(): number {
  return serverOffsetMs;
}

export function getServerNowMs(): number {
  return Date.now() + serverOffsetMs;
}

export function getRemainingSeconds(targetIso: string | null | undefined, nowMs = getServerNowMs()): number {
  const targetMs = parseServerUtcMs(targetIso);
  if (!Number.isFinite(targetMs)) return 0;
  return Math.max(0, Math.ceil((targetMs - nowMs) / 1000));
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  if (s === 0) return 'Sẵn sàng!';
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return m > 0 ? `${h} giờ ${m} phút` : `${h} giờ`;
  if (m > 0) return sec > 0 ? `${m} phút ${sec} giây` : `${m} phút`;
  return `${sec} giây`;
}

/**
 * Pure mirror of PostgreSQL `_sync_pet_stats_row` for instant display without polling.
 * Server remains the sole source of truth on every action & bootstrap.
 */
export function computeDisplayPetStats(pet: Pet, nowMs = getServerNowMs()): {
  hunger: number;
  happiness: number;
  hygiene: number;
  energy: number;
  isSleeping: boolean;
} {
  const syncMs = parseServerUtcMs(pet.last_stat_sync_at);
  if (!Number.isFinite(syncMs)) {
    return {
      hunger: Number(pet.hunger),
      happiness: Number(pet.happiness),
      hygiene: Number(pet.hygiene),
      energy: Number(pet.energy),
      isSleeping: pet.is_sleeping,
    };
  }

  const hours = Math.max(0, (nowMs - syncMs) / 3_600_000);
  let hunger = Number(pet.hunger);
  let happiness = Number(pet.happiness);
  let hygiene = Number(pet.hygiene);
  let energy = Number(pet.energy);
  let isSleeping = pet.is_sleeping;

  if (isSleeping) {
    hunger = Math.max(0, hunger - hours * 1.6);
    happiness = Math.max(0, happiness - hours * 0.5);
    hygiene = Math.max(0, hygiene - hours * 1.0);
    energy = Math.min(100, energy + hours * 14.0);
    if (energy >= 100) isSleeping = false;
  } else {
    hunger = Math.max(0, hunger - hours * 3.2);
    happiness = Math.max(0, happiness - hours * 2.4);
    hygiene = Math.max(0, hygiene - hours * 2.0);
    energy = Math.max(0, energy - hours * 2.6);
  }

  return {
    hunger: Math.round(hunger),
    happiness: Math.round(happiness),
    hygiene: Math.round(hygiene),
    energy: Math.round(energy),
    isSleeping,
  };
}

export function daysSinceDate(isoDate: string | null | undefined, nowMs = getServerNowMs()): number {
  if (!isoDate) return 1;
  const parsed = parseServerUtcMs(isoDate);
  if (!Number.isFinite(parsed)) return 1;
  return Math.max(1, Math.floor((nowMs - parsed) / 86_400_000) + 1);
}

export function getServerUtcDateString(nowMs = getServerNowMs()): string {
  return new Date(nowMs).toISOString().slice(0, 10);
}

export function getLocalDateString(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function xpNeededForLevel(level: number): number {
  return 100 * level + 25 * (level - 1) * (level - 1);
}
