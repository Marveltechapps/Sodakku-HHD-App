/**
 * Offline Queue Service
 * Queues API operations when offline and flushes on reconnect.
 * Stores: scanned items, not-found, photos, bag/rack scans.
 */

import * as Network from 'expo-network';
import { storage } from '../utils/storage';

const QUEUE_KEY = '@hhd_offline_queue';

export type QueuedOpType =
  | 'scanned_item'
  | 'not_found'
  | 'photo'
  | 'bag_scan'
  | 'rack_scan';

export interface QueuedOp {
  id: string;
  type: QueuedOpType;
  payload: Record<string, any>;
  createdAt: string;
}

export type SyncStatusListener = (pending: number) => void;

let listeners: Set<SyncStatusListener> = new Set();

async function getQueue(): Promise<QueuedOp[]> {
  const raw = await storage.getItem(QUEUE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveQueue(queue: QueuedOp[]): Promise<void> {
  await storage.setItem(QUEUE_KEY, JSON.stringify(queue));
  listeners.forEach((cb) => cb(queue.length));
}

export async function isOnline(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state?.isConnected ?? false;
  } catch {
    return false;
  }
}

export function addToQueue(type: QueuedOpType, payload: Record<string, any>): Promise<void> {
  const op: QueuedOp = {
    id: `op_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    type,
    payload,
    createdAt: new Date().toISOString(),
  };
  return getQueue().then((queue) => {
    queue.push(op);
    return saveQueue(queue);
  });
}

export async function getPendingCount(): Promise<number> {
  const queue = await getQueue();
  return queue.length;
}

export function subscribeSyncStatus(cb: SyncStatusListener): () => void {
  listeners.add(cb);
  getPendingCount().then(cb);
  return () => {
    listeners.delete(cb);
  };
}

/**
 * Process the queue. Call this when network is back.
 * Returns the number of successfully flushed items and any errors.
 */
export async function flushQueue(
  executors: {
    scanned_item: (p: any) => Promise<void>;
    not_found: (p: any) => Promise<void>;
    photo: (p: any) => Promise<void>;
    bag_scan: (p: any) => Promise<void>;
    rack_scan: (p: any) => Promise<void>;
  }
): Promise<{ flushed: number; failed: number; errors: string[] }> {
  const queue = await getQueue();
  if (queue.length === 0) {
    return { flushed: 0, failed: 0, errors: [] };
  }

  const remaining: QueuedOp[] = [];
  let flushed = 0;
  const errors: string[] = [];

  for (const op of queue) {
    const executor = executors[op.type];
    if (!executor) {
      remaining.push(op);
      errors.push(`Unknown op type: ${op.type}`);
      continue;
    }
    try {
      await executor(op.payload);
      flushed++;
    } catch (e) {
      remaining.push(op);
      errors.push((e instanceof Error ? e.message : String(e)) || 'Unknown error');
    }
  }

  await saveQueue(remaining);
  return { flushed, failed: remaining.length, errors };
}
