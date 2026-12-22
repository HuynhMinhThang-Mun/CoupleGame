import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearOfflineQueue,
  enqueueOfflineMutation,
  getMeta,
  getOfflineQueue,
  loadSnapshotCache,
  removeOfflineMutation,
  resetLocalCache,
  saveSnapshotCache,
  setMeta,
} from '@/lib/db';
import { createIdempotencyKey } from '@/lib/idempotency';
import type { BootstrapPayload } from '@/types/game';

const samplePayload: BootstrapPayload = {
  server_time: '2026-12-22T09:00:00Z',
  couple: {
    id: 'c1',
    name: 'Vườn Nhỏ',
    love_start_date: '2025-01-01',
    coins: 250,
    hearts: 20,
    level: 1,
    xp: 0,
    streak_count: 1,
    last_streak_date: null,
    house_theme: 'warm_meadow',
    created_by: 'u1',
    created_at: '2026-12-22T00:00:00Z',
    updated_at: '2026-12-22T00:00:00Z',
  },
  members: [],
  pets: [],
  farm: {
    id: 'f1',
    couple_id: 'c1',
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
});

describe('IndexedDB cache & offline mutation queue', () => {
  it('generates unique idempotency keys for anti-duplication', () => {
    const keys = new Set(Array.from({ length: 200 }, () => createIdempotencyKey('pet')));
    expect(keys.size).toBe(200);
  });

  it('persists and restores couple snapshot cache across reloads', async () => {
    await saveSnapshotCache('c1', samplePayload);
    const loaded = await loadSnapshotCache('c1');
    expect(loaded).not.toBeNull();
    expect(loaded?.payload.couple.name).toBe('Vườn Nhỏ');
    expect(loaded?.payload.couple.coins).toBe(250);
  });

  it('queues offline mutations in FIFO order and removes on sync', async () => {
    await enqueueOfflineMutation({
      id: 'k-1',
      rpcName: 'perform_pet_action',
      args: { p_pet_id: 'p1', p_action: 'feed', p_idempotency_key: 'k-1' },
      labelVi: 'Cho ăn',
      createdAt: 1000,
      retries: 0,
    });
    await enqueueOfflineMutation({
      id: 'k-2',
      rpcName: 'harvest_plot',
      args: { p_plot_id: 'pl1', p_idempotency_key: 'k-2' },
      labelVi: 'Thu hoạch',
      createdAt: 2000,
      retries: 0,
    });

    let q = await getOfflineQueue();
    expect(q.map((x) => x.id)).toEqual(['k-1', 'k-2']);

    await removeOfflineMutation('k-1');
    q = await getOfflineQueue();
    expect(q.map((x) => x.id)).toEqual(['k-2']);

    await clearOfflineQueue();
    expect(await getOfflineQueue()).toHaveLength(0);
  });

  it('persists last_couple_id meta safely', async () => {
    await setMeta('last_couple_id', 'c1');
    expect(await getMeta('last_couple_id')).toBe('c1');
  });
});
