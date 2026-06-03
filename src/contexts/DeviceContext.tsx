/**
 * Device Context
 * Provides current HHD device ID from backend (assigned to picker).
 * Fetches when user is authenticated; falls back to display value when not assigned.
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { getCurrentDevice } from '../services/device.service';
import { useAuth } from './AuthContext';

const DEFAULT_DISPLAY = '—';

interface DeviceContextType {
  deviceId: string | null;
  deviceDisplay: string;
  deviceAssigned: boolean;
  isLoading: boolean;
  refresh: () => Promise<void>;
}

const DeviceContext = createContext<DeviceContextType | undefined>(undefined);

export const useDevice = () => {
  const context = useContext(DeviceContext);
  if (!context) {
    throw new Error('useDevice must be used within a DeviceProvider');
  }
  return context;
};

interface DeviceProviderProps {
  children: ReactNode;
}

export const DeviceProvider: React.FC<DeviceProviderProps> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [deviceAssigned, setDeviceAssigned] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  const fetchDevice = async () => {
    if (!isAuthenticated) {
      setDeviceId(null);
      setDeviceAssigned(false);
      return;
    }
    setIsLoading(true);
    try {
      const res = await getCurrentDevice();
      setDeviceId(res.deviceId ?? null);
      setDeviceAssigned(res.deviceAssigned);
    } catch {
      setDeviceId(null);
      setDeviceAssigned(false);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchDevice();
  }, [isAuthenticated]);

  const deviceDisplay = deviceAssigned && deviceId ? deviceId : DEFAULT_DISPLAY;

  const value: DeviceContextType = {
    deviceId,
    deviceDisplay,
    deviceAssigned,
    isLoading,
    refresh: fetchDevice,
  };

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
};
