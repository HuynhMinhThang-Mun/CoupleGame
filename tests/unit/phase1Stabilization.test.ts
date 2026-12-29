import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearLatestWorldSnapshot,
  getLatestWorldSnapshot,
  setLatestWorldSnapshot,
} from '@/game/core/eventBus';
import { buildFactoryRuntimeStates } from '@/game/core/catalogV3';
import { formatRelativeTimeVi } from '@/lib/notifications';
import { parseServerUtcMs } from '@/lib/serverTime';
import {
  enqueueOfflineMutation,
  getOfflineQueue,
  resetLocalCache,
  updateOfflineMutation,
} from '@/lib/db';
import { formatErrorVi } from '@/lib/supabase';
import type { WorldSnapshotForEngine } from '@/game/core/types';

const root = process.cwd();

describe('Phase 1 Foundation Stabilization regressions', () => {
  beforeEach(async () => {
    clearLatestWorldSnapshot();
    await resetLocalCache();
  });

  it('clears cached world snapshot on sign-out / couple reset', () => {
    const fakeSnap = {
      isDemoMode: false,
      userId: 'u1',
      displayName: 'User 1',
      avatarKey: 'bunny_peach',
      couple: null,
      pets: [],
      farmPlots: [],
      farmAnimals: [],
      inventories: {},
      decorations: [],
      items: [],
      crops: [],
      unreadMessages: 0,
      lowPerfMode: false,
      soundEnabled: true,
    } as unknown as WorldSnapshotForEngine;

    setLatestWorldSnapshot(fakeSnap);
    expect(getLatestWorldSnapshot()?.userId).toBe('u1');

    clearLatestWorldSnapshot();
    expect(getLatestWorldSnapshot()).toBeNull();
  });

  it('formatRelativeTimeVi parses naive PostgreSQL UTC timestamps without UTC+7 skew', () => {
    const nowMs = parseServerUtcMs('2026-12-29T12:00:00Z');
    // Naive timestamp (no Z or +00:00) representing 10 minutes earlier in UTC
    expect(formatRelativeTimeVi('2026-12-29T11:50:00', nowMs)).toBe('10 phút trước');
    // Explicit +00:00 timestamp representing 2 hours earlier
    expect(formatRelativeTimeVi('2026-12-29T10:00:00+00:00', nowMs)).toBe('2 giờ trước');
  });

  it('buildFactoryRuntimeStates sorts mixed naive and offset UTC timestamps accurately', () => {
    const states = buildFactoryRuntimeStates(
      [
        {
          factory_id: 'bakery',
          is_built: true,
          level: 1,
          slot_count: 2,
          total_produced: 0,
        },
      ],
      [
        {
          id: 'job-later',
          factory_id: 'bakery',
          recipe_id: 'bake_bread',
          output_item_id: 'craft_bread',
          output_qty: 1,
          coin_bonus: 10,
          xp_reward: 10,
          started_at: '2026-12-29T12:00:00+00:00',
          ready_at: '2026-12-29T12:30:00+00:00',
          status: 'queued',
        },
        {
          id: 'job-sooner-naive',
          factory_id: 'bakery',
          recipe_id: 'bake_biscuit',
          output_item_id: 'food_biscuit',
          output_qty: 2,
          coin_bonus: 10,
          xp_reward: 10,
          started_at: '2026-12-29T12:00:00',
          ready_at: '2026-12-29T12:10:00',
          status: 'queued',
        },
      ]
    );

    const bakery = states.find((f) => f.id === 'bakery');
    expect(bakery?.jobs.map((j) => j.id)).toEqual(['job-sooner-naive', 'job-later']);
  });

  it('preserves ownerUserId, coupleId, retries and lastError in IndexedDB offline queue', async () => {
    await enqueueOfflineMutation({
      id: 'mut-1',
      rpcName: 'harvest_plot',
      args: { p_plot_id: 'p1', p_idempotency_key: 'mut-1' },
      labelVi: 'Thu hoạch',
      createdAt: 1000,
      retries: 0,
      ownerUserId: 'user-a',
      coupleId: 'couple-a',
    });

    const [first] = await getOfflineQueue();
    expect(first?.ownerUserId).toBe('user-a');
    expect(first?.coupleId).toBe('couple-a');

    await updateOfflineMutation({
      ...first!,
      retries: 1,
      lastError: 'Kho Silo đã đầy',
    });

    const [updated] = await getOfflineQueue();
    expect(updated?.retries).toBe(1);
    expect(updated?.lastError).toBe('Kho Silo đã đầy');
  });

  it('formatErrorVi references migration range through 0023 for missing RPCs', () => {
    const msg = formatErrorVi({ code: 'PGRST202', message: 'Could not find the function public.foo' });
    expect(msg).toContain('0023');
  });

  it('Service Worker restricts runtime CacheFirst image caching to same-origin requests', () => {
    const swSrc = fs.readFileSync(path.join(root, 'src', 'sw.ts'), 'utf8');
    expect(swSrc).toContain('url.origin === self.location.origin');
  });

  it('useGameStore enforces presence channel guard, stale watchdog, snapshot reset, and couple isolation', () => {
    const storeSrc = fs.readFileSync(path.join(root, 'src', 'stores', 'useGameStore.ts'), 'utf8');
    expect(storeSrc).toContain('if (!curCh || !curU || !channelSubscribed || get().demoMode) return;');
    expect(storeSrc).toContain('PARTNER_STALE_TIMEOUT_MS');
    expect(storeSrc).toContain('lastKnownPresence = { ...DEFAULT_PRESENCE };');
    expect(storeSrc).toContain('clearLatestWorldSnapshot();');
    expect(storeSrc).toContain('mut.coupleId !== activeCoupleId');
    expect(storeSrc).toContain('parseServerUtcMs(b.created_at)');
    expect(storeSrc).toContain("parseServerUtcMs(String(res.data.bite_ready_at ?? ''))");
  });

  it('TopHeader surfaces explicit Sync Failed state', () => {
    const chromeSrc = fs.readFileSync(path.join(root, 'src', 'components', 'common', 'AppChrome.tsx'), 'utf8');
    expect(chromeSrc).toContain("syncStatus === 'error'");
    expect(chromeSrc).toContain('Lỗi đồng bộ');
  });

  it('hardens CSP script-src to self and extracts boot watchdog script', () => {
    const headers = fs.readFileSync(path.join(root, 'public', '_headers'), 'utf8');
    const scriptSrc = headers.match(/script-src\s+([^;]+);/i)?.[1] ?? '';
    expect(scriptSrc.trim()).toBe("'self'");
    expect(fs.existsSync(path.join(root, 'public', 'boot-watchdog.js'))).toBe(true);
    const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    expect(indexHtml).toContain('./boot-watchdog.js');
  });
});
