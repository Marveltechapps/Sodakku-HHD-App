/**
 * API Configuration
 * Base URL and API endpoints configuration
 * 
 * To override the API URL, set EXPO_PUBLIC_API_URL environment variable
 * Example: EXPO_PUBLIC_API_URL=http://YOUR_IP:5001/api/v1/hhd
 */

// For React Native/Expo development, use your machine's IP address
// For Android emulator: use 10.0.2.2 instead of localhost
// For iOS simulator: use localhost
// For physical device: use your computer's IP address

import { Platform } from 'react-native';
import Constants from 'expo-constants';

const LOCAL_HOST_PATTERN = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|::1)$/i;

const isLocalHostname = (hostname: string): boolean => LOCAL_HOST_PATTERN.test(hostname.trim());

const extractHostFromCandidate = (candidate: unknown): string | null => {
  if (typeof candidate !== 'string' || !candidate.trim()) return null;

  try {
    return new URL(candidate.trim()).hostname;
  } catch {
    const withoutScheme = candidate.trim().replace(/^[a-z]+:\/\//i, '');
    const hostPort = withoutScheme.split('/')[0];
    const host = hostPort.split(':')[0];
    return host || null;
  }
};

const getExpoDevHost = (): string | null => {
  const candidates = [
    Constants.expoConfig?.hostUri,
    Constants.manifest2?.extra?.expoClient?.hostUri,
    Constants.manifest2?.extra?.expoGo?.debuggerHost,
    Constants.manifest?.debuggerHost,
  ];

  for (const candidate of candidates) {
    const host = extractHostFromCandidate(candidate);
    if (host && !isLocalHostname(host)) {
      return host;
    }
  }

  return null;
};

/** Matches selorg-dashboard-backend-v1.1 default PORT in .env */
const DEFAULT_DEV_BACKEND_PORT = '3333';
const LOCAL_DEV_HHD_API = `http://localhost:${DEFAULT_DEV_BACKEND_PORT}/api/v1/hhd`;

function shouldUseLocalBackendInDev(envUrl: string | undefined): boolean {
  if (typeof __DEV__ === 'undefined' || !__DEV__ || !envUrl) return false;
  if (process.env.EXPO_PUBLIC_USE_PRODUCTION_API === 'true') return false;
  try {
    return new URL(envUrl.trim()).hostname === 'api.selorg.com';
  } catch {
    return false;
  }
}

const normalizeDevApiUrl = (rawUrl: string): string => {
  const trimmedUrl = rawUrl.trim();

  try {
    const url = new URL(trimmedUrl);
    if (!__DEV__ || !isLocalHostname(url.hostname)) {
      return trimmedUrl;
    }

    const replacementHost = getExpoDevHost() ?? (Platform.OS === 'android' ? '10.0.2.2' : null);
    if (replacementHost) {
      url.hostname = replacementHost;
    }

    return url.toString().replace(/\/$/, '');
  } catch {
    return trimmedUrl.replace(/\/$/, '');
  }
};

const getBaseURL = () => {
  // Priority 1: Environment variable (highest priority)
  // Set EXPO_PUBLIC_API_URL in .env file
  // Example: EXPO_PUBLIC_API_URL=http://192.168.1.49:5001/api/v1/hhd
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_API_URL) {
    const rawUrl = process.env.EXPO_PUBLIC_API_URL;
    if (shouldUseLocalBackendInDev(rawUrl)) {
      console.warn(
        '[API Config] Dev mode: api.selorg.com returns 502 when Node is down — using local backend:',
        LOCAL_DEV_HHD_API,
        '(set EXPO_PUBLIC_USE_PRODUCTION_API=true to call production)'
      );
      return normalizeDevApiUrl(LOCAL_DEV_HHD_API);
    }
    const normalizedUrl = normalizeDevApiUrl(rawUrl);

    if (normalizedUrl !== rawUrl.trim()) {
      console.log('[API Config] ✅ Normalized localhost env URL for device/emulator:', {
        raw: rawUrl,
        normalized: normalizedUrl,
      });
    } else {
      console.log('[API Config] ✅ Using environment variable (EXPO_PUBLIC_API_URL):', normalizedUrl);
    }

    return normalizedUrl;
  }
  
  // Priority 2: app.json extra config (for physical devices)
  // Configured in app.json → expo.extra.apiUrl
  try {
    // Try multiple ways to access the config
    const apiUrl = Constants.expoConfig?.extra?.apiUrl || 
                   Constants.manifest?.extra?.apiUrl ||
                   Constants.manifest2?.extra?.expoConfig?.extra?.apiUrl;
    
    if (apiUrl && typeof apiUrl === 'string') {
      if (shouldUseLocalBackendInDev(apiUrl)) {
        console.warn(
          '[API Config] Dev mode: app.json apiUrl points at production; using local backend:',
          LOCAL_DEV_HHD_API
        );
        return normalizeDevApiUrl(LOCAL_DEV_HHD_API);
      }
      const trimmedApiUrl = normalizeDevApiUrl(apiUrl);
      const isPlaceholder =
        trimmedApiUrl === '' || /YOUR_(IP|LAN_IP|LOCAL_IP)/i.test(trimmedApiUrl);

      if (!isPlaceholder) {
        console.log('[API Config] ✅ Using app.json config (extra.apiUrl):', trimmedApiUrl);
        console.log('[API Config] Full Constants:', {
          expoConfig: Constants.expoConfig?.extra,
          manifest: Constants.manifest?.extra,
        });
        return trimmedApiUrl;
      }

      console.log('[API Config] ⚠️ app.json apiUrl not found, empty, or placeholder');
      console.log('[API Config] Full Constants:', {
        expoConfig: Constants.expoConfig?.extra,
        manifest: Constants.manifest?.extra,
      });
    } else {
      console.log('[API Config] ⚠️ app.json apiUrl not found');
      console.log('[API Config] Constants.expoConfig?.extra:', Constants.expoConfig?.extra);
    }
  } catch (e) {
    console.warn('[API Config] Could not read Expo Constants:', e);
  }

  // Development
  if (__DEV__) {
    const platform = Platform.OS;
    
    console.log('[API Config] Platform detected:', platform);
    
    // Check for web platform first
    if (platform === 'web') {
      const url = LOCAL_DEV_HHD_API;
      console.log('[API Config] Web platform - Using:', url);
      return url;
    }
    
    // Android - check if we have app.json config, otherwise use emulator URL
    if (platform === 'android') {
      // For physical devices, app.json should have been checked above
      // If we reach here, either app.json is missing or we're in emulator
      // Default to emulator URL but warn about physical device
      const url = `http://10.0.2.2:${DEFAULT_DEV_BACKEND_PORT}/api/v1/hhd`;
      console.log('[API Config] Android platform detected');
      console.log('[API Config] ⚠️  Using emulator URL:', url);
      console.log('[API Config] ⚠️  If on PHYSICAL DEVICE and this fails:');
      console.log(`[API Config]   1. Check app.json has: "extra": { "apiUrl": "http://YOUR_IP:${DEFAULT_DEV_BACKEND_PORT}/api/v1/hhd" }`);
      console.log('[API Config]   2. Restart Expo: npm start');
      console.log('[API Config]   3. Reload app on device');
      return url;
    }
    
    // iOS simulator - use localhost
    if (platform === 'ios') {
      const url = LOCAL_DEV_HHD_API;
      console.log('[API Config] iOS platform - Using:', url);
      return url;
    }
    
    // Default fallback (shouldn't reach here, but just in case)
    const url = LOCAL_DEV_HHD_API;
    console.log('[API Config] Unknown platform, defaulting to:', url);
    return url;
  }
  
  // Production - replace with your production backend URL
  return 'https://your-production-api.com/api';
};

export const API_BASE_URL = getBaseURL();

/**
 * WebSocket server URL. Use EXPO_PUBLIC_WS_URL to override (e.g. wss://api.selorg.com).
 * Falls back to API_BASE_URL origin when not set.
 */
export const WS_BASE_URL = (() => {
  if (typeof process !== 'undefined' && process.env?.EXPO_PUBLIC_WS_URL) {
    return process.env.EXPO_PUBLIC_WS_URL.replace(/\/$/, '');
  }
  try {
    const url = new URL(API_BASE_URL);
    return url.origin;
  } catch {
    return `http://localhost:${DEFAULT_DEV_BACKEND_PORT}`;
  }
})();

export const API_ENDPOINTS = {
  // Auth
  AUTH: {
    SEND_OTP: '/auth/send-otp',
    VERIFY_OTP: '/auth/verify-otp',
    ME: '/auth/me',
    LOGOUT: '/auth/logout',
  },
  // Orders
  ORDERS: {
    BASE: '/orders',
    BY_ID: (id: string) => `/orders/${id}`,
    BY_STATUS: (status: string) => `/orders/status/${status}`,
    COMPLETED: '/orders/completed',
    ASSIGNORDERS_BY_STATUS: (status: string) => `/orders/assignorders/status/${status}`,
    UPDATE_STATUS: (id: string) => `/orders/${id}/status`,
    UPDATE_ASSIGNORDER_STATUS: (id: string) => `/orders/assignorders/${id}/status`,
  },
  // Bags
  BAGS: {
    SCAN: '/bags/scan',
    BY_ID: (id: string) => `/bags/${id}`,
    UPDATE: (id: string) => `/bags/${id}`,
  },
  // Items
  ITEMS: {
    BY_ORDER: (orderId: string) => `/items/order/${orderId}`,
    SCAN: '/items/scan',
    SUBSTITUTES: (params: { sku: string; orderId?: string; limit?: number }) => {
      const q = new URLSearchParams({ sku: params.sku });
      if (params.orderId) q.set('orderId', params.orderId);
      if (params.limit) q.set('limit', String(params.limit));
      return `/items/substitutes?${q.toString()}`;
    },
    NOT_FOUND: (id: string) => `/items/${id}/not-found`,
    UPDATE: (id: string) => `/items/${id}`,
  },
  // Racks
  RACKS: {
    SCAN: '/racks/scan',
    BY_CODE: (code: string) => `/racks/${code}`,
  },
  // Tasks
  TASKS: {
    BASE: '/tasks',
    BY_ID: (id: string) => `/tasks/${id}`,
    UPDATE: (id: string) => `/tasks/${id}`,
  },
  // Photos
  PHOTOS: {
    UPLOAD: '/photos',
    BY_ORDER_BAG: (orderId: string, bagId: string) => `/photos/order/${orderId}/bag/${bagId}`,
    VERIFY: (id: string) => `/photos/${id}/verify`,
  },
  // Users
  USERS: {
    PROFILE: '/users/profile',
    HEARTBEAT: '/users/heartbeat',
  },
  // Devices (HHD device assigned to picker)
  DEVICES: {
    CURRENT: '/devices/current',
  },
} as const;
