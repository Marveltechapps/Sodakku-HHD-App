/**
 * useHeartbeat - periodically sends HHD heartbeat to update linked PickerUser.lastSeenAt
 * so the picker appears AVAILABLE for auto-assignment when new orders are placed.
 * Call this from OrderReceivedScreen and HomeScreen when the picker is ready for orders.
 */

import { useEffect, useRef } from 'react';
import { authService } from '../services/auth.service';

const HEARTBEAT_INTERVAL_MS = 30 * 1000; // 30 seconds

export function useHeartbeat(enabled: boolean) {
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (!enabled) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      return;
    }

    const sendHeartbeat = () => {
      void authService.postHeartbeat();
    };

    // Send immediately when enabled
    sendHeartbeat();

    intervalRef.current = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [enabled]);
}
