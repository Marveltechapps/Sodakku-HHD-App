/**
 * WebSocket service for HHD app - real-time order updates.
 * Connects to backend Socket.IO at /hhd-socket.io.
 */

import { io, Socket } from 'socket.io-client';
import { WS_BASE_URL } from '../config/api';
import { storage } from '../utils/storage';

const TOKEN_KEY = '@hhd_app_token';

class WebSocketService {
  private socket: Socket | null = null;
  private listeners: Map<string, Set<(data: any) => void>> = new Map();

  connect() {
    if (this.socket?.connected) return;

    storage.getItem(TOKEN_KEY).then((token) => {
      if (!token) return;

      this.socket = io(WS_BASE_URL, {
        path: '/hhd-socket.io',
        auth: { token },
        transports: ['polling', 'websocket'],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 2000,
        timeout: 10000,
      });

      this.socket.on('connect', () => {
        if (__DEV__) {
          console.log('[HHD WebSocket] Connected');
        }
      });

      this.socket.on('disconnect', (reason) => {
        if (__DEV__) {
          console.log('[HHD WebSocket] Disconnected:', reason);
        }
      });

      this.socket.on('connect_error', (err) => {
        if (__DEV__) {
          console.warn('[HHD WebSocket] Connection error:', err.message);
        }
      });

      this.reattachListeners();
    });
  }

  private reattachListeners() {
    if (!this.socket) return;
    this.listeners.forEach((callbacks, event) => {
      callbacks.forEach((cb) => {
        this.socket!.on(event, cb);
      });
    });
  }

  disconnect() {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.listeners.clear();
  }

  on(event: string, callback: (data: any) => void) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
    if (this.socket) {
      this.socket.on(event, callback);
    }
  }

  off(event: string, callback?: (data: any) => void) {
    if (callback) {
      this.listeners.get(event)?.delete(callback);
      this.socket?.off(event, callback);
    } else {
      this.listeners.get(event)?.clear();
      this.socket?.off(event);
    }
  }

  isConnected(): boolean {
    return this.socket?.connected ?? false;
  }
}

export const websocketService = new WebSocketService();
