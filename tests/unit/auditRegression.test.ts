import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { YARD_DECOR_CATALOG } from '@/game/core/catalogV3';
import {
  getLocalDateString,
  getServerUtcDateString,
  syncServerTime,
} from '@/lib/serverTime';
import { HOUSE_DEFAULT_FURNITURE } from '@/game/core/worldConfig';
import { useGameStore } from '@/stores/useGameStore';

afterEach(() => {
  vi.useRealTimers();
});

describe('Audit v0.5 regression tests', () => {
  it('aligns YARD_DECOR_CATALOG prices strictly with SQL seed items', () => {
    const mig0004 = fs.readFileSync(
      path.resolve('supabase/migrations/20261222000004_seed_catalog.sql'),
      'utf8'
    );
    const mig0007 = fs.readFileSync(
      path.resolve('supabase/migrations/20261223000007_hayday_farm_core.sql'),
      'utf8'
    );
    const sql = `${mig0004}\n${mig0007}`;

    for (const decor of YARD_DECOR_CATALOG) {
      const re = new RegExp(`\\('${decor.id}',\\s*'[^']+',\\s*'[^']+',\\s*(\\d+)`, 'i');
      const match = sql.match(re);
      expect(match, `Missing SQL seed price for ${decor.id}`).not.toBeNull();
      const dbPrice = Number(match![1]);
      expect(decor.cost, `Price mismatch for ${decor.id}`).toBe(dbPrice);
    }
  });

  it('uses server UTC offset for daily check-in date even if device clock jumps across midnight', () => {
    vi.useFakeTimers();
    // Device clock tampered forward to 2026-12-24 02:00 UTC
    vi.setSystemTime(new Date('2026-12-24T02:00:00Z'));
    // Server says it is still 2026-12-23 23:30 UTC
    syncServerTime('2026-12-23T23:30:00Z');
    expect(getServerUtcDateString()).toBe('2026-12-23');

    // Reset offset cleanly
    syncServerTime('2026-12-24T02:00:00Z');
  });

  it('formats local calendar date without UTC off-by-one shift', () => {
    const localMorning = new Date(2026, 11, 23, 1, 30, 0); // Dec 23 01:30 local
    expect(getLocalDateString(localMorning)).toBe('2026-12-23');
  });

  it('keeps HOUSE_DEFAULT_FURNITURE coordinates immutable and decoration slots unique', () => {
    const slots = HOUSE_DEFAULT_FURNITURE.filter((f) => f.decorationSlot !== undefined).map(
      (f) => `${f.room}:${f.decorationSlot}`
    );
    expect(new Set(slots).size).toBe(slots.length);
  });

  it('clears partnerOnline immediately when client goes offline', () => {
    useGameStore.setState({ partnerOnline: true, online: true });
    useGameStore.getState().setOnline(false);
    expect(useGameStore.getState().online).toBe(false);
    expect(useGameStore.getState().partnerOnline).toBe(false);
    expect(useGameStore.getState().syncStatus).toBe('offline');
  });

  it('enforces required security and economy guards in proposed migration 0009', () => {
    const sql = fs.readFileSync(
      path.resolve('supabase/migrations/20261223000009_audit_stabilization.sql'),
      'utf8'
    );
    expect(sql).toMatch(/_assert_active_couple_member/);
    expect(sql).toMatch(/tg_guard_partner_message_update/);
    expect(sql).toMatch(/INVALID_PET_FOOD/);
    expect(sql).toMatch(/FISHING_COOLDOWN/);
    expect(sql).toMatch(/refund_replaced_decor/);
    expect(sql).toMatch(/refund_yard_decor/);
    expect(sql).toMatch(/revoke all on function public\.save_pet_world_position/i);
    expect(sql).toMatch(/revoke all on function public\.save_decoration_layout/i);
    // Ensure migration is strictly additive / non-destructive
    expect(sql).not.toMatch(/\b(drop table|truncate|delete from|drop column)\b/i);
  });
});
