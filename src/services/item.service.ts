/**
 * Item Service
 * Handles item-related API calls.
 * When offline, queues not-found operations for sync on reconnect.
 */

import { apiService } from './api.service';
import { API_ENDPOINTS } from '../config/api';
import { isOnline, addToQueue } from './offlineQueue.service';

export interface Item {
  _id: string;
  orderId: string;
  itemId: string;
  name: string;
  quantity: number;
  category?: string; // Fresh, Snacks, Grocery, Care
  status: string;
  scannedAt?: string;
  notFoundAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SubstituteSuggestion {
  code: string;
  name: string;
  category?: string;
  price?: number | null;
}

export interface ScanItemRequest {
  itemId: string;
  orderId: string;
}

export interface UpdateItemRequest {
  status?: string;
  scannedAt?: string;
}

class ItemService {
  /**
   * Get items by order ID
   */
  async getItemsByOrder(orderId: string): Promise<Item[]> {
    const response = await apiService.get<Item[]>(API_ENDPOINTS.ITEMS.BY_ORDER(orderId));

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to get items');
    }

    return Array.isArray(response.data) ? response.data : [];
  }

  /**
   * Scan item
   */
  async scanItem(data: ScanItemRequest): Promise<Item> {
    const response = await apiService.post<Item>(API_ENDPOINTS.ITEMS.SCAN, data);

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to scan item');
    }

    return response.data;
  }

  /**
   * Get substitute suggestions for an item
   */
  async getSubstitutes(sku: string, orderId?: string, limit?: number): Promise<SubstituteSuggestion[]> {
    const url = API_ENDPOINTS.ITEMS.SUBSTITUTES({ sku, orderId, limit: limit ?? 5 });
    const response = await apiService.get<SubstituteSuggestion[]>(url);

    if (!response.success || !response.data) {
      return [];
    }

    return Array.isArray(response.data) ? response.data : [];
  }

  /**
   * Mark item as not found (optionally with substitute SKU).
   * When offline, queues for sync on reconnect.
   */
  async markItemNotFound(
    itemId: string,
    options?: { notes?: string; substituteSku?: string }
  ): Promise<Item> {
    const payload = {
      notes: options?.notes,
      substituteSku: options?.substituteSku,
    };
    const online = await isOnline();
    if (!online) {
      await addToQueue('not_found', { itemId, payload });
      return { _id: itemId, itemId, orderId: '', name: '', quantity: 0, status: 'not_found', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Item;
    }
    try {
      const response = await apiService.put<Item>(API_ENDPOINTS.ITEMS.NOT_FOUND(itemId), payload);
      if (!response.success || !response.data) {
        throw new Error(response.message || 'Failed to mark item as not found');
      }
      return response.data;
    } catch (err) {
      const onlineRetry = await isOnline();
      if (!onlineRetry) {
        await addToQueue('not_found', { itemId, payload });
        return { _id: itemId, itemId, orderId: '', name: '', quantity: 0, status: 'not_found', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() } as Item;
      }
      throw err;
    }
  }

  /**
   * Update item
   */
  async updateItem(itemId: string, data: UpdateItemRequest): Promise<Item> {
    const response = await apiService.put<Item>(API_ENDPOINTS.ITEMS.UPDATE(itemId), data);

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to update item');
    }

    return response.data;
  }
}

export const itemService = new ItemService();
