import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearOfflineQueueForUser,
  clearSnapshotsAndMeta,
  enqueueOfflineMutation,
  getMeta,
  getOfflineQueue,
  loadSnapshotCache,
  resetLocalCache,
  saveSnapshotCache,
  setMeta,
} from '@/lib/db';
import {
  HOUSE_FURNITURE_BOUNDS,
  HOUSE_PET_BOUNDS,
  YARD_PET_BOUNDS,
  resolveFurniturePosition,
  resolvePetSpawnPosition,
} from '@/game/core/worldPersistence';
import { FISH_CATALOG } from '@/game/core/catalogV3';
import * as supabaseMod from '@/lib/supabase';
import { useGameStore } from '@/stores/useGameStore';
import type { BootstrapPayload } from '@/types/game';

const samplePayload: BootstrapPayload = {
  server_time: '2026-12-23T00:00:00Z',
  couple: {
    id: 'couple-a',
    name: 'Vườn Nhỏ',
    love_start_date: '2025-01-01',
    coins: 250,
    hearts: 20,
    level: 1,
    xp: 0,
    streak_count: 1,
    last_streak_date: null,
    house_theme: 'warm_meadow',
    created_by: 'user-a',
    created_at: '2026-12-22T00:00:00Z',
    updated_at: '2026-12-22T00:00:00Z',
  },
  members: [],
  pets: [],
  farm: {
    id: 'f1',
    couple_id: 'couple-a',
    name: 'Farm',
    level: 1,
    unlocked_plots: 4,
    barn_capacity: 4,
    total_harvests: 0,
  },
  farm_plots: [],
  farm_animals: [],
  inventories: [],
  orders: [],
  buildings: [],
  decorations: [],
  missions: [],
  achievements: [],
  moods: [],
  messages: [],
  diaries: [],
  question_answers: [],
  notifications: [],
  catalog: { items: [], crops: [], recipes: [], questions: [] },
};

beforeEach(async () => {
  vi.restoreAllMocks();
  await resetLocalCache();
  useGameStore.setState({
    user: null,
    couple: null,
    inventories: {},
    decorations: [],
    offlineQueue: [],
    toasts: [],
    pendingKeys: {},
    online: true,
    demoMode: false,
    _channel: null,
  });
});

describe('Remediation v0.5.1 — Persistence, Queue Isolation & RPC Behavior', () => {
  it('hydrates saved furniture coordinates and clamps out-of-bounds values', () => {
    const saved = resolveFurniturePosition({ pos_x: 420, pos_y: 380, flipped: true }, 320, 410);
    expect(saved).toEqual({ x: 420, y: 380, flipped: true, rotation: 0, hydrated: true });

    const outOfBounds = resolveFurniturePosition({ pos_x: 9999, pos_y: -50, flipped: false }, 320, 410);
    expect(outOfBounds).toEqual({
      x: HOUSE_FURNITURE_BOUNDS.maxX,
      y: HOUSE_FURNITURE_BOUNDS.minY,
      flipped: false,
      rotation: 0,
      hydrated: true,
    });
  });

  it('falls back safely when legacy decorations have null/NaN coordinates', () => {
    expect(resolveFurniturePosition(undefined, 320, 410)).toEqual({
      x: 320,
      y: 410,
      flipped: false,
      rotation: 0,
      hydrated: false,
    });
    expect(resolveFurniturePosition({ pos_x: null, pos_y: Number.NaN }, 320, 410)).toEqual({
      x: 320,
      y: 410,
      flipped: false,
      rotation: 0,
      hydrated: false,
    });
  });

  it('hydrates pet coordinates strictly for matching scene and clamps safely', () => {
    expect(
      resolvePetSpawnPosition(
        { world_scene: 'house', world_x: 600, world_y: 450, facing: 'left' },
        'house',
        480,
        560
      )
    ).toEqual({ x: 600, y: 450, facing: 'left', action: 'idle', hydrated: true });

    expect(
      resolvePetSpawnPosition(
        { world_scene: 'yard', world_x: 1500, world_y: 900, facing: 'up' },
        'house',
        480,
        560
      )
    ).toEqual({ x: 480, y: 560, facing: 'up', action: 'idle', hydrated: false });

    expect(
      resolvePetSpawnPosition(
        { world_scene: 'yard', world_x: -999, world_y: 5000, facing: 'down' },
        'yard',
        585,
        560
      )
    ).toEqual({
      x: YARD_PET_BOUNDS.minX,
      y: YARD_PET_BOUNDS.maxY,
      facing: 'down',
      action: 'idle',
      hydrated: true,
    });

    expect(
      resolvePetSpawnPosition(
        { world_scene: 'house', world_x: 5000, world_y: -10, facing: 'right' },
        'house',
        480,
        560
      )
    ).toEqual({
      x: HOUSE_PET_BOUNDS.maxX,
      y: HOUSE_PET_BOUNDS.minY,
      facing: 'right',
      action: 'idle',
      hydrated: true,
    });
  });

  it('preserves unsynced offlineQueue across signOut while clearing cached snapshots/meta', async () => {
    await saveSnapshotCache('couple-a', samplePayload);
    await setMeta('last_couple_id', 'couple-a');
    await enqueueOfflineMutation({
      id: 'mut-user-a-1',
      rpcName: 'harvest_plot',
      args: { p_plot_id: 'p1', p_idempotency_key: 'mut-user-a-1' },
      labelVi: 'Thu hoạch',
      createdAt: 1000,
      retries: 0,
      ownerUserId: 'user-a',
      coupleId: 'couple-a',
    });

    useGameStore.setState({
      user: { id: 'user-a' } as never,
      couple: samplePayload.couple,
      offlineQueue: await getOfflineQueue(),
    });

    await useGameStore.getState().signOut();

    expect(await loadSnapshotCache('couple-a')).toBeNull();
    expect(await getMeta('last_couple_id')).toBeNull();

    const remaining = await getOfflineQueue();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe('mut-user-a-1');
    expect(remaining[0]?.ownerUserId).toBe('user-a');
  });

  it('isolates offlineQueue flushing per authenticated user on shared devices', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({ data: {}, error: null });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: rpcSpy } as never);

    await enqueueOfflineMutation({
      id: 'mut-a',
      rpcName: 'plant_crop',
      args: { p_plot_id: 'p1', p_crop_id: 'wheat', p_idempotency_key: 'mut-a' },
      labelVi: 'Gieo hạt A',
      createdAt: 1,
      retries: 0,
      ownerUserId: 'user-a',
    });
    await enqueueOfflineMutation({
      id: 'mut-b',
      rpcName: 'plant_crop',
      args: { p_plot_id: 'p2', p_crop_id: 'corn', p_idempotency_key: 'mut-b' },
      labelVi: 'Gieo hạt B',
      createdAt: 2,
      retries: 0,
      ownerUserId: 'user-b',
    });

    useGameStore.setState({ offlineQueue: await getOfflineQueue(), user: { id: 'user-a' } as never });
    expect(useGameStore.getState().getPendingOfflineCount()).toBe(1);

    await useGameStore.getState().flushOfflineQueue();

    // Only user-a's mutation is flushed; user-b's stays safely untouched in IndexedDB
    expect(rpcSpy).toHaveBeenCalledTimes(1);
    expect(rpcSpy).toHaveBeenCalledWith('plant_crop', expect.objectContaining({ p_idempotency_key: 'mut-a' }));
    const remaining = await getOfflineQueue();
    expect(remaining.map((m) => m.id)).toEqual(['mut-b']);

    await clearOfflineQueueForUser('user-b');
    await clearSnapshotsAndMeta();
    expect(await getOfflineQueue()).toHaveLength(0);
  });

  it('reports missing RPC migration 0010 cleanly instead of faking fishing rewards', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.start_fishing_session' },
    });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: rpcSpy } as never);
    useGameStore.setState({ user: { id: 'user-a' } as never, couple: samplePayload.couple });

    const res = await useGameStore.getState().startFishingSession();
    expect(res.ok).toBe(false);
    expect(res.error).toContain('20261223000010_audit_security_fixes.sql');
    expect(useGameStore.getState().couple?.coins).toBe(250);
  });

  it('uses server-returned fish species, size, and coins in reelFishingSession', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({
      data: {
        ok: true,
        missed: false,
        fish_id: 'fish_koi_do',
        size_cm: 44.5,
        coins_earned: 65,
        xp_earned: 28,
        couple: { ...samplePayload.couple, coins: 315 },
        server_time: '2026-12-23T00:00:05Z',
      },
      error: null,
    });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: rpcSpy } as never);
    useGameStore.setState({ user: { id: 'user-a' } as never, couple: samplePayload.couple });

    const res = await useGameStore.getState().reelFishingSession('sess-123');
    expect(res.ok).toBe(true);
    expect(res.rolled?.fish.id).toBe('fish_koi_do');
    expect(res.rolled?.sizeCm).toBe(44.5);
    expect(res.rolled?.rewardCoins).toBe(65);
    expect(useGameStore.getState().couple?.coins).toBe(315);
  });

  it('applies both deducted and refunded inventory updates on decoration swap', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({
      data: {
        ok: true,
        decoration: {
          id: 'd1',
          couple_id: 'couple-a',
          item_id: 'deco_lamp_moon',
          room: 'living_room',
          slot_index: 0,
          placed_by: 'user-a',
          pos_x: 360,
          pos_y: 420,
          flipped: true,
        },
        item_id: 'deco_lamp_moon',
        item_qty: 0,
        refunded_item_id: 'deco_sofa_cloud',
        refunded_item_qty: 2,
      },
      error: null,
    });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: rpcSpy } as never);
    useGameStore.setState({
      user: { id: 'user-a' } as never,
      couple: samplePayload.couple,
      inventories: { deco_lamp_moon: 1, deco_sofa_cloud: 1 },
    });

    const res = await useGameStore
      .getState()
      .saveDecorationLayout('living_room', 'deco_lamp_moon', 0, 360, 420, true);

    expect(res.ok).toBe(true);
    expect(useGameStore.getState().inventories.deco_lamp_moon).toBeUndefined();
    expect(useGameStore.getState().inventories.deco_sofa_cloud).toBe(2);
    expect(useGameStore.getState().decorations[0]?.pos_x).toBe(360);
  });

  it('surfaces saveDecorationLayout errors instead of swallowing failures', async () => {
    const rpcSpy = vi.fn().mockResolvedValue({
      data: null,
      error: { code: 'P0001', message: 'INSUFFICIENT_ITEM: Chưa có vật phẩm này trong kho.' },
    });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: rpcSpy } as never);
    useGameStore.setState({ user: { id: 'user-a' } as never, couple: samplePayload.couple });

    const res = await useGameStore
      .getState()
      .saveDecorationLayout('living_room', 'deco_sofa_cloud', 0, 400, 400, false);

    expect(res.ok).toBe(false);
    expect(res.error).toContain('Chưa có vật phẩm này trong kho');
    expect(useGameStore.getState().toasts.some((t) => t.kind === 'error')).toBe(true);
  });

  it('returns server-verified coins/moves in flipMemoryPair and blocks fake client fallback on missing RPC', async () => {
    const missingRpc = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '42883', message: 'function public.start_minigame_session does not exist' },
    });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: missingRpc } as never);
    useGameStore.setState({ user: { id: 'user-a' } as never, couple: samplePayload.couple });

    const startErr = await useGameStore.getState().startMinigameSession('memory_match');
    expect(startErr.ok).toBe(false);
    expect(startErr.error).toContain('20261223000010_audit_security_fixes.sql');

    const okRpc = vi.fn().mockResolvedValue({
      data: {
        matched: true,
        first_icon: '🍓',
        second_icon: '🍓',
        moves_count: 8,
        matched_indices: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
        completed: true,
        score: 140,
        coins_awarded: 35,
        couple: { ...samplePayload.couple, coins: 285 },
        server_time: '2026-12-23T00:01:00Z',
      },
      error: null,
    });
    vi.spyOn(supabaseMod, 'getSupabase').mockReturnValue({ rpc: okRpc } as never);

    const flipRes = await useGameStore.getState().flipMemoryPair('mg-1', 10, 11);
    expect(flipRes.ok).toBe(true);
    expect(flipRes.completed).toBe(true);
    expect(flipRes.score).toBe(140);
    expect(flipRes.coinsAwarded).toBe(35);
    expect(useGameStore.getState().couple?.coins).toBe(285);
  });

  it('keeps client fishing catalog weights & rewards aligned with latest migration (0012)', () => {
    const mig0010 = fs.readFileSync(
      path.resolve('supabase/migrations/20261223000010_audit_security_fixes.sql'),
      'utf8'
    );
    const mig0012 = fs.readFileSync(
      path.resolve('supabase/migrations/20261224000012_v07_gameplay_refinement.sql'),
      'utf8'
    );
    const totalWeightX10 = FISH_CATALOG.reduce((sum, f) => sum + Math.round(f.weight * 10), 0);
    expect(totalWeightX10).toBe(1013);
    expect(mig0012).toContain('public._csprng_unit() * 1013.0');
    expect(mig0010).not.toMatch(/\b(drop table|truncate|delete from|drop column)\b/i);
    expect(mig0012).not.toMatch(/\b(drop table|truncate|delete from|drop column)\b/i);

    for (const fish of FISH_CATALOG) {
      expect(mig0012).toContain(`v_fish_id := '${fish.id}';`);
      expect(mig0012).toContain(`v_base_coins := ${fish.sellPrice};`);
      expect(mig0012).toContain(`v_base_xp := ${fish.xpReward};`);
    }
  });
});
