/**
 * Offline Queue Context
 * Manages offline queue flush on reconnect and exposes pending count.
 */

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import * as Network from 'expo-network';
import {
  isOnline,
  flushQueue,
  subscribeSyncStatus,
  getPendingCount,
} from '../services/offlineQueue.service';
import { scannedItemService } from '../services/scannedItem.service';
import { photoService } from '../services/photo.service';
import { apiService } from '../services/api.service';
import { API_ENDPOINTS } from '../config/api';

interface OfflineQueueContextType {
  pendingCount: number;
  isSyncing: boolean;
  lastSyncError: string | null;
  refreshPendingCount: () => Promise<void>;
}

const OfflineQueueContext = createContext<OfflineQueueContextType | undefined>(undefined);

export const useOfflineQueue = () => {
  const ctx = useContext(OfflineQueueContext);
  if (!ctx) {
    throw new Error('useOfflineQueue must be used within OfflineQueueProvider');
  }
  return ctx;
};

export const OfflineQueueProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pendingCount, setPendingCount] = useState(0);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);

  const refreshPendingCount = useCallback(async () => {
    const count = await getPendingCount();
    setPendingCount(count);
  }, []);

  const doFlush = useCallback(async () => {
    const online = await isOnline();
    if (!online) return;

    const count = await getPendingCount();
    if (count === 0) return;

    setIsSyncing(true);
    setLastSyncError(null);

    try {
      const result = await flushQueue({
        scanned_item: async (p) => {
          await scannedItemService.createScannedItem(p);
        },
        not_found: async (p) => {
          const itemId = p.itemId || p.id;
          if (!itemId) return;
          await apiService.put(API_ENDPOINTS.ITEMS.NOT_FOUND(itemId), p.payload || {});
        },
        photo: async (p) => {
          await photoService.uploadPhoto(p);
        },
        bag_scan: async (p) => {
          await apiService.post(API_ENDPOINTS.BAGS.SCAN, p);
        },
        rack_scan: async (p) => {
          await apiService.post(API_ENDPOINTS.RACKS.SCAN, p);
        },
      });

      await refreshPendingCount();
      if (result.errors.length > 0 && result.failed > 0) {
        setLastSyncError(result.errors[0] || 'Some items failed to sync');
      }
    } catch (e) {
      setLastSyncError(e instanceof Error ? e.message : 'Sync failed');
    } finally {
      setIsSyncing(false);
    }
  }, [refreshPendingCount]);

  useEffect(() => {
    const unsub = subscribeSyncStatus(setPendingCount);
    return unsub;
  }, []);

  useEffect(() => {
    let mounted = true;
    let lastOnline = true;

    const checkAndFlush = async () => {
      if (!mounted) return;
      const online = await isOnline();
      if (online && !lastOnline) {
        lastOnline = true;
        await doFlush();
      } else if (!online) {
        lastOnline = false;
      }
    };

    const interval = setInterval(checkAndFlush, 5000);
    checkAndFlush();

    return () => {
      mounted = false;
      clearInterval(interval);
    };
  }, [doFlush]);

  const value: OfflineQueueContextType = {
    pendingCount,
    isSyncing,
    lastSyncError,
    refreshPendingCount,
  };

  return (
    <OfflineQueueContext.Provider value={value}>
      {children}
    </OfflineQueueContext.Provider>
  );
};
