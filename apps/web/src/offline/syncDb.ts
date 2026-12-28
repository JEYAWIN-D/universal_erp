import Dexie, { type Table } from 'dexie';
import { apiFetch } from '../lib/api.js';

export interface OfflineQueueItem {
  id?: number;
  clientTxId: string;
  endpoint: string;
  method: 'POST' | 'PATCH' | 'PUT';
  bodyJson: string;
  deviceTime: string;
  status: 'PENDING' | 'FAILED';
  errorMessage?: string;
}

class UniversalErpOfflineDb extends Dexie {
  syncQueue!: Table<OfflineQueueItem, number>;

  constructor() {
    super('universal_erp_offline_db');
    this.version(1).stores({
      syncQueue: '++id, clientTxId, status, deviceTime',
    });
  }
}

export const offlineDb = new UniversalErpOfflineDb();

export async function enqueueOfflineAction(
  endpoint: string,
  method: 'POST' | 'PATCH' | 'PUT',
  payload: unknown,
) {
  const clientTxId =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  await offlineDb.syncQueue.add({
    clientTxId,
    endpoint,
    method,
    bodyJson: JSON.stringify(payload),
    deviceTime: new Date().toISOString(),
    status: 'PENDING',
  });
  return clientTxId;
}

export async function getPendingSyncCount(): Promise<number> {
  return offlineDb.syncQueue.where('status').anyOf(['PENDING', 'FAILED']).count();
}

export async function flushOfflineQueue(token: string): Promise<{ synced: number; failed: number }> {
  const items = await offlineDb.syncQueue.where('status').anyOf(['PENDING', 'FAILED']).toArray();
  let synced = 0;
  let failed = 0;

  for (const item of items) {
    try {
      await apiFetch(item.endpoint, {
        method: item.method,
        token,
        headers: { 'Idempotency-Key': item.clientTxId },
        body: item.bodyJson,
      });
      if (item.id !== undefined) {
        await offlineDb.syncQueue.delete(item.id);
      }
      synced++;
    } catch (err) {
      failed++;
      if (item.id !== undefined) {
        await offlineDb.syncQueue.update(item.id, {
          status: 'FAILED',
          errorMessage: err instanceof Error ? err.message : 'Sync failed',
        });
      }
    }
  }
  return { synced, failed };
}
