/**
 * Bag Service
 * Handles bag-related API calls.
 * When offline, queues bag scans for sync on reconnect.
 */

import { apiService } from './api.service';
import { API_ENDPOINTS } from '../config/api';
import { isOnline, addToQueue } from './offlineQueue.service';

export interface Bag {
  _id: string;
  bagId: string;
  orderId: string;
  userId: string;
  status: string;
  size?: string; // Bag size extracted from QR code (e.g., "15L", "25L", "35L", "50L")
  photoUrl?: string;
  scannedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface ScanBagRequest {
  qrCode: string; // Full QR code string (e.g., "BAG-001-25L-XYZ123")
  orderId: string;
}

export interface UpdateBagRequest {
  status?: string;
  photoUrl?: string;
}

class BagService {
  /**
   * Scan bag.
   * When offline, queues for sync on reconnect.
   */
  async scanBag(data: ScanBagRequest): Promise<Bag> {
    const online = await isOnline();
    if (!online) {
      await addToQueue('bag_scan', data);
      return { _id: 'queued', bagId: data.qrCode, orderId: data.orderId, userId: '', status: 'queued', scannedAt: new Date().toISOString(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Bag;
    }
    try {
      const response = await apiService.post<Bag>(API_ENDPOINTS.BAGS.SCAN, data);
      if (!response.success || !response.data) {
        const error: any = new Error(response.message || 'Failed to scan bag');
        throw error;
      }
      return response.data;
    } catch (error: any) {
      const onlineRetry = await isOnline();
      if (!onlineRetry) {
        await addToQueue('bag_scan', data);
        return { _id: 'queued', bagId: data.qrCode, orderId: data.orderId, userId: '', status: 'queued', scannedAt: new Date().toISOString(), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Bag;
      }
      const apiError: any = new Error(error.message || 'Failed to scan bag');
      apiError.status = error.status;
      apiError.originalError = error.originalError || error;
      throw apiError;
    }
  }

  /**
   * Get bag by ID
   */
  async getBag(bagId: string): Promise<Bag> {
    const response = await apiService.get<Bag>(API_ENDPOINTS.BAGS.BY_ID(bagId));

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to get bag');
    }

    return response.data;
  }

  /**
   * Update bag
   */
  async updateBag(bagId: string, data: UpdateBagRequest): Promise<Bag> {
    const response = await apiService.put<Bag>(API_ENDPOINTS.BAGS.UPDATE(bagId), data);

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to update bag');
    }

    return response.data;
  }
}

export const bagService = new BagService();
