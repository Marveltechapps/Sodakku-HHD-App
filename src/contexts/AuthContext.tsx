/**
 * Auth Context
 * Provides authentication state and methods throughout the app
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService, User, HhdPickerProfile } from '../services/auth.service';
import { useHeartbeat } from '../hooks/useHeartbeat';

interface AuthContextType {
  user: User | null;
  pickerProfile: HhdPickerProfile | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (mobile: string, otp: string) => Promise<void>;
  sendOTP: (mobile: string) => Promise<{ otp?: string; pickerRegistered?: boolean }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshPickerProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [pickerProfile, setPickerProfile] = useState<HhdPickerProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const isAuthenticated = !!user;

  // Keep linked picker lastSeenAt / HHD lastLogin fresh while logged in (all screens).
  useHeartbeat(isAuthenticated && !isLoading);

  const mapUser = (
    userData: Partial<User> & { _id?: string },
    pickerProfile?: HhdPickerProfile | null
  ): User => {
    const picker = pickerProfile?.picker;
    return {
      id: userData.id || userData._id || '',
      mobile: userData.mobile || picker?.phone || '',
      name: userData.name || picker?.name,
      email: userData.email || picker?.email,
      warehouse:
        userData.warehouse ||
        picker?.locationName ||
        picker?.darkStoreLocation?.name,
      department: userData.department || picker?.department,
      role: userData.role || picker?.role || '',
      pickerId: userData.pickerId ?? picker?.id ?? null,
      employeeId: userData.employeeId ?? picker?.employeeId ?? null,
      photoUri: userData.photoUri ?? picker?.photoUri ?? null,
    };
  };

  /**
   * Check if user is already authenticated on mount
   */
  useEffect(() => {
    let isMounted = true;

    const checkAuth = async () => {
      try {
        const hasToken = await authService.isAuthenticated();
        if (!hasToken) {
          return;
        }

        const [cachedUser, cachedPickerProfile] = await Promise.all([
          authService.getStoredUser(),
          authService.getStoredPickerProfile(),
        ]);
        if (cachedUser && isMounted) {
          setUser(cachedUser);
        }
        if (cachedPickerProfile && isMounted) {
          setPickerProfile(cachedPickerProfile);
        }

        try {
          const userData = await authService.getMe();
          const resolvedPickerProfile =
            userData.pickerProfile ?? cachedPickerProfile ?? null;
          if (isMounted) {
            setPickerProfile(resolvedPickerProfile);
            setUser(mapUser(userData, resolvedPickerProfile));
          }
        } catch (error: any) {
          if (error?.status === 401) {
            await authService.clearSession();
            if (isMounted) {
              setUser(null);
              setPickerProfile(null);
            }
            return;
          }

          if (!cachedUser) {
            console.error('[AuthContext] Failed to restore session without cached user:', error);
            if (isMounted) {
              setUser(null);
              setPickerProfile(null);
            }
            return;
          }

          console.warn('[AuthContext] Using cached session until backend is reachable again.');
        }
      } catch (error) {
        await authService.clearSession();
        if (isMounted) {
          setUser(null);
          setPickerProfile(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    checkAuth();

    return () => {
      isMounted = false;
    };
  }, []);

  /**
   * Send OTP
   */
  const sendOTP = async (mobile: string): Promise<{ otp?: string; pickerRegistered?: boolean }> => {
    try {
      const response = await authService.sendOTP(mobile);
      return {
        otp: response.otp,
        pickerRegistered: response.pickerRegistered,
      };
    } catch (error: any) {
      throw new Error(error.message || 'Failed to send OTP');
    }
  };

  /**
   * Login (verify OTP)
   */
  const login = async (mobile: string, otp: string): Promise<void> => {
    try {
      const response = await authService.verifyOTP(mobile, otp);
      const loginPickerProfile = response.pickerProfile ?? null;
      setPickerProfile(loginPickerProfile);
      setUser(mapUser(response.user, loginPickerProfile));
      try {
        const profile = await authService.getProfile();
        const refreshedPickerProfile =
          profile.pickerProfile ?? loginPickerProfile ?? null;
        setPickerProfile(refreshedPickerProfile);
        setUser(mapUser(profile, refreshedPickerProfile));
      } catch (profileErr) {
        console.warn('[AuthContext] Post-login profile refresh failed:', profileErr);
      }
    } catch (error: any) {
      throw new Error(error.message || 'Invalid OTP');
    }
  };

  /**
   * Logout
   */
  const logout = async (): Promise<void> => {
    try {
      await authService.logout();
      setUser(null);
      setPickerProfile(null);
    } catch (error) {
      // Continue even if logout fails
      setUser(null);
      setPickerProfile(null);
    }
  };

  /**
   * Refresh user data
   */
  const refreshUser = async (): Promise<void> => {
    try {
      const userData = await authService.getMe();
      const resolvedPickerProfile = userData.pickerProfile ?? null;
      setPickerProfile(resolvedPickerProfile);
      setUser(mapUser(userData, resolvedPickerProfile));
    } catch (error: any) {
      if (error?.status === 401) {
        await authService.clearSession();
        setUser(null);
        setPickerProfile(null);
        return;
      }

      const cachedUser = await authService.getStoredUser();
      if (cachedUser) {
        setUser(cachedUser);
      }
      const cachedPicker = await authService.getStoredPickerProfile();
      if (cachedPicker) {
        setPickerProfile(cachedPicker);
      }
    }
  };

  const refreshPickerProfile = async (): Promise<void> => {
    try {
      const profile = await authService.getProfile();
      const resolvedPickerProfile = profile.pickerProfile ?? null;
      setPickerProfile(resolvedPickerProfile);
      setUser(mapUser(profile, resolvedPickerProfile));
    } catch (error: any) {
      if (error?.status === 401) {
        await authService.clearSession();
        setUser(null);
        setPickerProfile(null);
        return;
      }
      const cachedPicker = await authService.getStoredPickerProfile();
      if (cachedPicker) {
        setPickerProfile(cachedPicker);
      }
      throw error;
    }
  };

  const value: AuthContextType = {
    user,
    pickerProfile,
    isAuthenticated,
    isLoading,
    login,
    sendOTP,
    logout,
    refreshUser,
    refreshPickerProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
