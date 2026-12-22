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
  await resetLocalCache();
  useGameStore.setState({
    user: null,
    couple: null,
    offlineQueue: [],
    _channel: null,
  });
});

describe('Remediation v0.5.1 — Persistence & Shared-Device Offline Queue', () => {
  it('hydrates saved furniture coordinates and clamps out-of-bounds values', () => {
    const saved = resolveFurniturePosition({ pos_x: 420, pos_y: 380, flipped: true }, 320, 410);
    expect(saved).toEqual({ x: 420, y: 380, flipped: true, hydrated: true });

    const outOfBounds = resolveFurniturePosition({ pos_x: 9999, pos_y: -50, flipped: false }, 320, 410);
    expect(outOfBounds).toEqual({
      x: HOUSE_FURNITURE_BOUNDS.maxX,
      y: HOUSE_FURNITURE_BOUNDS.minY,
      flipped: false,
      hydrated: true,
    });
  });

  it('falls back safely when legacy decorations have null/NaN coordinates', () => {
    expect(resolveFurniturePosition(undefined, 320, 410)).toEqual({
      x: 320,
      y: 410,
      flipped: false,
      hydrated: false,
    });
    expect(resolveFurniturePosition({ pos_x: null, pos_y: Number.NaN }, 320, 410)).toEqual({
      x: 320,
      y: 410,
      flipped: false,
      hydrated: false,
    });
  });

  it('hydrates pet coordinates strictly for matching scene and clamps safely', () => {
    const inHouse = resolvePetSpawnPosition(
      { world_scene: 'house', world_x: 600, world_y: 450, facing: 'left' },
      'house',
      480,
      560
    );
    expect(inHouse).toEqual({ x: 600, y: 450, facing: 'left', hydrated: true });

    // Pet saved in yard should use fallback when entering house
    const mismatchScene = resolvePetSpawnPosition(
      { world_scene: 'yard', world_x: 1500, world_y: 900, facing: 'up' },
      'house',
      480,
      560
    );
    expect(mismatchScene).toEqual({ x: 480, y: 560, facing: 'up', hydrated: false });

    const clampedYard = resolvePetSpawnPosition(
      { world_scene: 'yard', world_x: -999, world_y: 5000, facing: 'down' },
      'yard',
      585,
      560
    );
    expect(clampedYard).toEqual({
      x: YARD_PET_BOUNDS.minX,
      y: YARD_PET_BOUNDS.maxY,
      facing: 'down',
      hydrated: true,
    });

    const clampedHouse = resolvePetSpawnPosition(
      { world_scene: 'house', world_x: 5000, world_y: -10, facing: 'right' },
      'house',
      480,
      560
    );
    expect(clampedHouse).toEqual({
      x: HOUSE_PET_BOUNDS.maxX,
      y: HOUSE_PET_BOUNDS.minY,
      facing: 'right',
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

    // Cached snapshot & last_couple_id cleared so next user sees no stale private data
    expect(await loadSnapshotCache('couple-a')).toBeNull();
    expect(await getMeta('last_couple_id')).toBeNull();

    // Unsynced offline queue mutation MUST still be preserved!
    const remaining = await getOfflineQueue();
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.id).toBe('mut-user-a-1');
    expect(remaining[0]?.ownerUserId).toBe('user-a');
  });

  it('counts pending offline mutations strictly per user on shared devices', async () => {
    await enqueueOfflineMutation({
      id: 'mut-a',
      rpcName: 'plant_crop',
      args: {},
      labelVi: 'Gieo hạt A',
      createdAt: 1,
      retries: 0,
      ownerUserId: 'user-a',
    });
    await enqueueOfflineMutation({
      id: 'mut-b',
      rpcName: 'plant_crop',
      args: {},
      labelVi: 'Gieo hạt B',
      createdAt: 2,
      retries: 0,
      ownerUserId: 'user-b',
    });

    useGameStore.setState({ offlineQueue: await getOfflineQueue(), user: { id: 'user-a' } as never });
    expect(useGameStore.getState().getPendingOfflineCount()).toBe(1);

    await clearOfflineQueueForUser('user-a');
    const afterClearA = await getOfflineQueue();
    expect(afterClearA.map((m) => m.id)).toEqual(['mut-b']);

    await clearSnapshotsAndMeta();
    expect(await getOfflineQueue()).toHaveLength(1);
  });

  it('keeps client fishing catalog weights & rewards aligned with migration 0010 SQL table', () => {
    const mig0010 = fs.readFileSync(
      path.resolve('supabase/migrations/20261223000010_independent_review_remediation.sql'),
      'utf8'
    );
    const totalWeightX10 = FISH_CATALOG.reduce((sum, f) => sum + Math.round(f.weight * 10), 0);
    expect(totalWeightX10).toBe(1013);
    expect(mig0010).toContain('public._csprng_unit() * 1013.0');

    for (const fish of FISH_CATALOG) {
      expect(mig0010).toContain(`v_fish_id := '${fish.id}';`);
      expect(mig0010).toContain(`v_base_coins := ${fish.sellPrice};`);
      expect(mig0010).toContain(`v_base_xp := ${fish.xpReward};`);
      expect(mig0010).toContain(`v_min_cm := ${fish.minCm};`);
      expect(mig0010).toContain(`v_max_cm := ${fish.maxCm};`);
    }
  });

  it('ensures migration 0010 is additive/non-destructive and contains all required security controls', () => {
    const mig0010 = fs.readFileSync(
      path.resolve('supabase/migrations/20261223000010_independent_review_remediation.sql'),
      'utf8'
    );
    expect(mig0010).toContain('_lock_decoration_slot');
    expect(mig0010).toContain('_lock_idempotency');
    expect(mig0010).toContain('pg_advisory_xact_lock');
    expect(mig0010).toContain('new.id is distinct from old.id');
    expect(mig0010).toContain('create table if not exists public.fishing_sessions');
    expect(mig0010).toContain('create table if not exists public.minigame_challenges');
    expect(mig0010).toContain('from public, anon, authenticated');
    expect(mig0010).not.toMatch(/\b(drop table|truncate|delete from|drop column)\b/i);

    // Ensure client no longer calls deprecated client-authoritative RPCs
    const storeCode = fs.readFileSync(path.resolve('src/stores/useGameStore.ts'), 'utf8');
    expect(storeCode).not.toContain("'record_fish_catch'");
    expect(storeCode).not.toContain("'submit_minigame_score'");
    expect(storeCode).toContain("'start_fishing_session'");
    expect(storeCode).toContain("'reel_fishing_session'");
    expect(storeCode).toContain("'start_minigame_session'");
    expect(storeCode).toContain("'flip_memory_pair'");

    // Keep vi import referenced clean if needed
    expect(typeof vi.fn).toBe('function');
  });
});
