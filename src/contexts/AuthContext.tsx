/**
 * Auth Context
 * Provides authentication state and methods throughout the app
 */

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { authService, User } from '../services/auth.service';

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (mobile: string, otp: string) => Promise<void>;
  sendOTP: (mobile: string) => Promise<{ otp?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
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
  const [isLoading, setIsLoading] = useState(true);

  const mapUser = (userData: Partial<User> & { _id?: string }): User => ({
    id: userData.id || userData._id || '',
    mobile: userData.mobile || '',
    name: userData.name,
    role: userData.role || '',
  });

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

        const cachedUser = await authService.getStoredUser();
        if (cachedUser && isMounted) {
          setUser(cachedUser);
        }

        try {
          const userData = await authService.getMe();
          if (isMounted) {
            setUser(mapUser(userData));
          }
        } catch (error: any) {
          if (error?.status === 401) {
            await authService.clearSession();
            if (isMounted) {
              setUser(null);
            }
            return;
          }

          if (!cachedUser) {
            console.error('[AuthContext] Failed to restore session without cached user:', error);
            if (isMounted) {
              setUser(null);
            }
            return;
          }

          console.warn('[AuthContext] Using cached session until backend is reachable again.');
        }
      } catch (error) {
        await authService.clearSession();
        if (isMounted) {
          setUser(null);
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
  const sendOTP = async (mobile: string): Promise<{ otp?: string }> => {
    try {
      const response = await authService.sendOTP(mobile);
      return { otp: response.otp }; // OTP only returned in development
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
      setUser(mapUser(response.user));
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
    } catch (error) {
      // Continue even if logout fails
      setUser(null);
    }
  };

  /**
   * Refresh user data
   */
  const refreshUser = async (): Promise<void> => {
    try {
      const userData = await authService.getMe();
      setUser(mapUser(userData));
    } catch (error: any) {
      if (error?.status === 401) {
        await authService.clearSession();
        setUser(null);
        return;
      }

      const cachedUser = await authService.getStoredUser();
      if (cachedUser) {
        setUser(cachedUser);
      }
    }
  };

  const value: AuthContextType = {
    user,
    isAuthenticated: !!user,
    isLoading,
    login,
    sendOTP,
    logout,
    refreshUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
