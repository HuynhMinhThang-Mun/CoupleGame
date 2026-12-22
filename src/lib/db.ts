import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { BootstrapPayload, OfflineMutation } from '@/types/game';

interface TogetherGardenDB extends DBSchema {
  snapshots: {
    key: string;
    value: {
      coupleId: string;
      payload: BootstrapPayload;
      cachedAt: number;
    };
  };
  queue: {
    key: string;
    value: OfflineMutation;
    indexes: { 'by-created': number };
  };
  meta: {
    key: string;
    value: { key: string; value: string; updatedAt: number };
  };
}

let dbPromise: Promise<IDBPDatabase<TogetherGardenDB>> | null = null;

function getDb(): Promise<IDBPDatabase<TogetherGardenDB>> | null {
  if (typeof indexedDB === 'undefined') return null;
  if (!dbPromise) {
    dbPromise = openDB<TogetherGardenDB>('together-garden-db', 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('snapshots')) {
          db.createObjectStore('snapshots', { keyPath: 'coupleId' });
        }
        if (!db.objectStoreNames.contains('queue')) {
          const store = db.createObjectStore('queue', { keyPath: 'id' });
          store.createIndex('by-created', 'createdAt');
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveSnapshotCache(coupleId: string, payload: BootstrapPayload): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await db.put('snapshots', { coupleId, payload, cachedAt: Date.now() });
}

export async function loadSnapshotCache(
  coupleId: string
): Promise<{ payload: BootstrapPayload; cachedAt: number } | null> {
  const dbp = getDb();
  if (!dbp) return null;
  const db = await dbp;
  const rec = await db.get('snapshots', coupleId);
  return rec ? { payload: rec.payload, cachedAt: rec.cachedAt } : null;
}

export async function enqueueOfflineMutation(mutation: OfflineMutation): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await db.put('queue', mutation);
}

export async function getOfflineQueue(): Promise<OfflineMutation[]> {
  const dbp = getDb();
  if (!dbp) return [];
  const db = await dbp;
  return db.getAllFromIndex('queue', 'by-created');
}

export async function removeOfflineMutation(id: string): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await db.delete('queue', id);
}

export async function updateOfflineMutation(mutation: OfflineMutation): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await db.put('queue', mutation);
}

export async function clearOfflineQueue(): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await db.clear('queue');
}

export async function setMeta(key: string, value: string): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await db.put('meta', { key, value, updatedAt: Date.now() });
}

export async function getMeta(key: string): Promise<string | null> {
  const dbp = getDb();
  if (!dbp) return null;
  const db = await dbp;
  const rec = await db.get('meta', key);
  return rec?.value ?? null;
}

export async function clearSnapshotsAndMeta(): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await Promise.all([db.clear('snapshots'), db.clear('meta')]);
}

export async function clearOfflineQueueForUser(userId: string): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  const all = await db.getAll('queue');
  const toDelete = all.filter((m) => !m.ownerUserId || m.ownerUserId === userId);
  await Promise.all(toDelete.map((m) => db.delete('queue', m.id)));
}

export async function resetLocalCache(): Promise<void> {
  const dbp = getDb();
  if (!dbp) return;
  const db = await dbp;
  await Promise.all([db.clear('snapshots'), db.clear('queue'), db.clear('meta')]);
}
