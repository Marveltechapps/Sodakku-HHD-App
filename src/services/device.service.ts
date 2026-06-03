/**
 * Device Service
 * Fetches current HHD device info from backend (assigned to picker via PickerUser -> PickerDevice).
 */

import { apiService } from './api.service';
import { API_ENDPOINTS } from '../config/api';

export interface CurrentDeviceResponse {
  deviceId: string | null;
  serial?: string | null;
  deviceAssigned: boolean;
}

export async function getCurrentDevice(): Promise<CurrentDeviceResponse> {
  const response = await apiService.get<{ deviceId: string | null; serial?: string | null; deviceAssigned: boolean }>(
    API_ENDPOINTS.DEVICES.CURRENT
  );

  if (!response.success || !response.data) {
    return { deviceId: null, deviceAssigned: false };
  }

  const data = response.data as any;
  return {
    deviceId: data.deviceId ?? null,
    serial: data.serial ?? null,
    deviceAssigned: data.deviceAssigned === true,
  };
}
