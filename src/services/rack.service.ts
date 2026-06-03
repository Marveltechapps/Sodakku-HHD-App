/**
 * Rack Service
 * Handles rack-related API calls.
 * When offline, queues rack scans for sync on reconnect.
 */

import { apiService } from './api.service';
import { API_ENDPOINTS } from '../config/api';
import { isOnline, addToQueue } from './offlineQueue.service';

export interface Rack {
  _id: string;
  rackCode: string;
  location: string;
  zone: string;
  isAvailable: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScanRackRequest {
  qrCode: string;
  orderId: string;
  riderId?: string;
  pickTime?: number; // in minutes
}

class RackService {
  /**
   * Scan rack QR.
   * When offline, queues for sync on reconnect.
   */
  async scanRack(data: ScanRackRequest): Promise<Rack> {
    const online = await isOnline();
    if (!online) {
      await addToQueue('rack_scan', data);
      return { _id: 'queued', rackCode: data.qrCode, location: data.qrCode, zone: '', isAvailable: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Rack;
    }
    try {
      const response = await apiService.post<Rack>(API_ENDPOINTS.RACKS.SCAN, data);
      if (!response.success || !response.data) {
        throw new Error(response.message || 'Failed to scan rack');
      }
      return response.data;
    } catch (err) {
      const onlineRetry = await isOnline();
      if (!onlineRetry) {
        await addToQueue('rack_scan', data);
        return { _id: 'queued', rackCode: data.qrCode, location: data.qrCode, zone: '', isAvailable: true, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Rack;
      }
      throw err;
    }
  }

  /**
   * Get rack by code
   */
  async getRack(rackCode: string): Promise<Rack> {
    const response = await apiService.get<Rack>(API_ENDPOINTS.RACKS.BY_CODE(rackCode));

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to get rack');
    }

    return response.data;
  }
}

export const rackService = new RackService();
