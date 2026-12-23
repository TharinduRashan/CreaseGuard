import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  BowlingSession,
  CheckIn,
  OfflineQueueItem,
  PlayerPassport,
  SyncStatus,
} from '@/types/domain';

interface CreaseGuardDB extends DBSchema {
  offline_queue: {
    key: string;
    value: OfflineQueueItem;
    indexes: { 'by-status': SyncStatus };
  };
  cached_passports: {
    key: string;
    value: PlayerPassport;
  };
  cached_sessions: {
    key: string;
    value: BowlingSession;
  };
  cached_check_ins: {
    key: string;
    value: CheckIn;
  };
}

let dbPromise: Promise<IDBPDatabase<CreaseGuardDB>> | null = null;

function getDb(): Promise<IDBPDatabase<CreaseGuardDB>> {
  if (!dbPromise) {
    dbPromise = openDB<CreaseGuardDB>('creaseguard-offline-v1', 2, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('offline_queue')) {
          const queueStore = db.createObjectStore('offline_queue', { keyPath: 'id' });
          queueStore.createIndex('by-status', 'status');
        }
        if (!db.objectStoreNames.contains('cached_passports')) {
          db.createObjectStore('cached_passports', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cached_sessions')) {
          db.createObjectStore('cached_sessions', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('cached_check_ins')) {
          db.createObjectStore('cached_check_ins', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function enqueueOfflineMutation(item: OfflineQueueItem): Promise<void> {
  const db = await getDb();
  // Prevent duplicate clientMutationId in queue
  const existing = await db.getAll('offline_queue');
  if (existing.some((q) => q.clientMutationId === item.clientMutationId)) {
    return;
  }
  await db.put('offline_queue', item);
}

export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  const db = await getDb();
  return db.getAll('offline_queue');
}

export async function updateOfflineQueueItem(
  id: string,
  patch: Partial<OfflineQueueItem>
): Promise<void> {
  const db = await getDb();
  const current = await db.get('offline_queue', id);
  if (!current) return;
  await db.put('offline_queue', {
    ...current,
    ...patch,
    updatedAt: new Date().toISOString(),
  });
}

export async function removeSyncedOlderItems(keepCount = 25): Promise<void> {
  const db = await getDb();
  const all = await db.getAll('offline_queue');
  const synced = all
    .filter((i) => i.status === 'synchronized')
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const item of synced.slice(keepCount)) {
    await db.delete('offline_queue', item.id);
  }
}

export async function cachePassportsLocally(passports: PlayerPassport[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('cached_passports', 'readwrite');
  for (const p of passports) {
    await tx.store.put(p);
  }
  await tx.done;
}

export async function getCachedPassports(): Promise<PlayerPassport[]> {
  const db = await getDb();
  return db.getAll('cached_passports');
}

export async function cacheSessionsLocally(sessions: BowlingSession[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('cached_sessions', 'readwrite');
  for (const s of sessions) {
    await tx.store.put(s);
  }
  await tx.done;
}

export async function getCachedSessions(): Promise<BowlingSession[]> {
  const db = await getDb();
  return db.getAll('cached_sessions');
}

export async function cacheCheckInsLocally(checkIns: CheckIn[]): Promise<void> {
  const db = await getDb();
  const tx = db.transaction('cached_check_ins', 'readwrite');
  for (const c of checkIns) {
    await tx.store.put(c);
  }
  await tx.done;
}

export async function getCachedCheckIns(): Promise<CheckIn[]> {
  const db = await getDb();
  return db.getAll('cached_check_ins');
}
