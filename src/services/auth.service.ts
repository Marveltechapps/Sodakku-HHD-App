/**
 * Authentication Service
 * Handles OTP-based authentication
 */

import { apiService } from './api.service';
import { API_ENDPOINTS } from '../config/api';
import { storage } from '../utils/storage';

const USER_STORAGE_KEY = '@hhd_app_user';
const PICKER_PROFILE_STORAGE_KEY = '@hhd_app_picker_profile';

export interface HhdDarkStoreLocation {
  id: string;
  name: string;
  type?: string;
  address?: string;
  city?: string | null;
  state?: string | null;
}

export interface HhdAssignedDevice {
  assigned: boolean;
  deviceId: string | null;
  serial?: string | null;
  status?: string | null;
  statusLabel?: string;
  assignedAt?: string | null;
  hhdActive?: boolean;
  hsdDeviceOnline?: boolean;
  inUseOnHhd?: boolean;
}

export interface HhdPickerDetails {
  id: string;
  name: string | null;
  phone: string | null;
  email?: string | null;
  employeeId?: string | null;
  photoUri?: string | null;
  status?: string | null;
  locationType?: string | null;
  currentLocationId?: string | null;
  locationName?: string | null;
  darkStoreLocation?: HhdDarkStoreLocation | null;
  role?: string | null;
  department?: string | null;
  shiftType?: string | null;
  joiningDate?: string | null;
  joinedAt?: string | null;
}

export interface HhdPickerProfile {
  linked: boolean;
  ambiguous?: boolean;
  profileComplete?: boolean;
  message?: string | null;
  picker: HhdPickerDetails | null;
  device: HhdAssignedDevice;
  loginStatus: {
    isLoggedIn: boolean;
    hhdActive?: boolean;
    lastLoginAt?: string | null;
    lastSeenAt?: string | null;
  };
}

export interface SendOTPRequest {
  mobile: string;
}

export interface SendOTPResponse {
  mobile: string;
  otp?: string; // Only in development
  /** True when a PickerUser exists for this phone (profile can auto-populate after verify). */
  pickerRegistered?: boolean;
}

export interface VerifyOTPRequest {
  mobile: string;
  otp: string;
}

export interface User {
  id: string;
  mobile: string;
  name?: string;
  email?: string;
  warehouse?: string;
  department?: string;
  role: string;
  pickerId?: string | null;
  employeeId?: string | null;
  photoUri?: string | null;
}

export interface VerifyOTPResponse {
  token: string;
  user: User;
  pickerProfile?: HhdPickerProfile;
}

export interface GetMeResponse extends User {
  isActive: boolean;
  deviceId?: string;
  lastLogin?: string;
  createdAt: string;
  updatedAt: string;
  pickerProfile?: HhdPickerProfile;
  pickerId?: string | null;
  employeeId?: string | null;
  photoUri?: string | null;
  darkStoreLocation?: HhdDarkStoreLocation | null;
  assignedDevice?: HhdAssignedDevice;
  loginStatus?: HhdPickerProfile['loginStatus'];
  pickerStatus?: string | null;
}

export interface UserProfileResponse extends GetMeResponse {
  _id?: string;
  pickerProfile?: HhdPickerProfile;
}

class AuthService {
  private mapUser(user: Partial<User> & { _id?: string }): User {
    return {
      id: user.id || user._id || '',
      mobile: user.mobile || '',
      name: user.name,
      email: user.email,
      warehouse: user.warehouse,
      department: user.department,
      role: user.role || '',
      pickerId: user.pickerId ?? null,
      employeeId: user.employeeId ?? null,
      photoUri: user.photoUri ?? null,
    };
  }

  private async storeUser(user: User): Promise<void> {
    await storage.setItem(USER_STORAGE_KEY, JSON.stringify(user));
  }

  private async storePickerProfile(profile: HhdPickerProfile | null | undefined): Promise<void> {
    if (!profile) {
      await storage.removeItem(PICKER_PROFILE_STORAGE_KEY);
      return;
    }
    await storage.setItem(PICKER_PROFILE_STORAGE_KEY, JSON.stringify(profile));
  }

  async getStoredPickerProfile(): Promise<HhdPickerProfile | null> {
    try {
      const raw = await storage.getItem(PICKER_PROFILE_STORAGE_KEY);
      if (!raw) return null;
      return JSON.parse(raw) as HhdPickerProfile;
    } catch {
      await storage.removeItem(PICKER_PROFILE_STORAGE_KEY);
      return null;
    }
  }

  async clearSession(): Promise<void> {
    await Promise.all([
      apiService.removeToken(),
      storage.removeItem(USER_STORAGE_KEY),
      storage.removeItem(PICKER_PROFILE_STORAGE_KEY),
    ]);
  }

  async getStoredUser(): Promise<User | null> {
    try {
      const storedUser = await storage.getItem(USER_STORAGE_KEY);
      if (!storedUser) {
        return null;
      }

      return this.mapUser(JSON.parse(storedUser));
    } catch (error) {
      console.error('[Auth Service] Failed to read stored user:', error);
      await storage.removeItem(USER_STORAGE_KEY);
      return null;
    }
  }

  /**
   * Send OTP to mobile number
   */
  async sendOTP(mobile: string): Promise<SendOTPResponse> {
    try {
      console.log('[Auth Service] Sending OTP request for mobile:', mobile);
      const startTime = Date.now();
      
      const response = await apiService.post<SendOTPResponse>(
        API_ENDPOINTS.AUTH.SEND_OTP,
        { mobile },
        false // No auth required
      );

      const duration = Date.now() - startTime;
      console.log('[Auth Service] Send OTP Response received in', duration, 'ms:', response);

      if (!response.success) {
        throw new Error(response.message || 'Failed to send OTP');
      }

      const otpData = response.data;
      if (!otpData) {
        console.log(
          '[Auth Service] OTP accepted without inline OTP payload. Continuing with mobile only.'
        );
      } else {
        console.log('[Auth Service] OTP Data extracted:', otpData);
      }

      const result: SendOTPResponse = {
        mobile: otpData?.mobile || mobile,
        otp: otpData?.otp, // OTP only in development mode or for test numbers
        pickerRegistered: otpData?.pickerRegistered,
      };

      console.log('[Auth Service] Returning OTP response:', result);
      return result;
    } catch (error: any) {
      console.error('[Auth Service] Send OTP Error:', error);
      
      // Provide more helpful error messages for local dev
      if (error.status === 0) {
        if (error.message?.includes('timeout')) {
          throw new Error(
            'Request timed out. The backend may be unreachable.\n\n' +
            'Quick checks:\n' +
            '1. Is the backend running? (cd HHD-APP-Backend && npm run dev)\n' +
            '2. Is the API URL in app.json correct for your network?\n' +
            '3. Are your device and backend on the same Wi‑Fi?'
          );
        } else if (error.message?.includes('Cannot connect')) {
          throw new Error(
            'Cannot connect to the backend. Ensure:\n' +
            '1. Backend is running (npm run dev)\n' +
            '2. API URL in app.json matches your backend machine IP\n' +
            '3. Both devices are on the same network'
          );
        }
      } else if (error.status === 500 && (error.message?.includes('SMS') || error.message?.includes('OTP'))) {
        throw new Error(
          'Failed to send OTP. If you are developing locally, please enable OTP Dev Mode in the backend config.\n\n' +
          '1. Open Backend/src/config.json\n' +
          '2. Set "otpDevMode": true\n' +
          '3. Restart the backend'
        );
      }
      
      throw error;
    }
  }

  /**
   * Verify OTP and login
   */
  async verifyOTP(mobile: string, otp: string): Promise<VerifyOTPResponse> {
    // Ensure OTP is a clean string (remove any whitespace, ensure it's a string)
    const cleanOtp = String(otp).trim();
    const cleanMobile = String(mobile).trim();
    
    console.log('[Auth Service] Verifying OTP:', {
      mobile: cleanMobile,
      otp: cleanOtp,
      otpLength: cleanOtp.length,
      otpType: typeof cleanOtp,
    });
    
    const response = await apiService.post<VerifyOTPResponse>(
      API_ENDPOINTS.AUTH.VERIFY_OTP,
      { mobile: cleanMobile, otp: cleanOtp },
      false // No auth required
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Invalid OTP');
    }

    // Store token and linked picker profile from login
    await apiService.setToken(response.data.token);
    await this.storeUser(this.mapUser(response.data.user));
    if (response.data.pickerProfile) {
      await this.storePickerProfile(response.data.pickerProfile);
    } else {
      await this.storePickerProfile(null);
    }

    return response.data;
  }

  /**
   * Get current user
   */
  async getMe(): Promise<GetMeResponse> {
    const response = await apiService.get<GetMeResponse>(API_ENDPOINTS.AUTH.ME);

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to get user');
    }

    const mapped = this.mapUser(response.data);
    await this.storeUser(mapped);
    if (response.data.pickerProfile) {
      await this.storePickerProfile(response.data.pickerProfile);
    }
    return response.data;
  }

  /**
   * Logout
   */
  async logout(): Promise<void> {
    try {
      await apiService.post(API_ENDPOINTS.AUTH.LOGOUT);
    } catch (error) {
      // Continue even if logout fails
      console.error('Logout error:', error);
    } finally {
      // Always clear local session state
      await this.clearSession();
    }
  }

  /**
   * Get user profile (full profile data)
   */
  async getProfile(): Promise<UserProfileResponse> {
    const response = await apiService.get<UserProfileResponse>(
      `${API_ENDPOINTS.USERS.PROFILE}?sync=1&_t=${Date.now()}`
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to get user profile');
    }

    await this.storeUser(this.mapUser(response.data));
    if (response.data.pickerProfile) {
      await this.storePickerProfile(response.data.pickerProfile);
    }
    return response.data;
  }

  /**
   * Update user profile
   */
  async updateProfile(data: Partial<UserProfileResponse>): Promise<UserProfileResponse> {
    const response = await apiService.put<UserProfileResponse>(
      API_ENDPOINTS.USERS.PROFILE,
      data
    );

    if (!response.success || !response.data) {
      throw new Error(response.message || 'Failed to update profile');
    }

    await this.storeUser(this.mapUser(response.data));
    return response.data;
  }

  /**
   * Check if user is authenticated
   */
  async isAuthenticated(): Promise<boolean> {
    const token = await apiService.getToken();
    return !!token;
  }

  /**
   * Send heartbeat to keep linked PickerUser lastSeenAt updated.
   * This makes the picker appear AVAILABLE for auto-assign when new orders are placed.
   * Call periodically (e.g. every 30s) when on OrderReceivedScreen or HomeScreen.
   */
  async postHeartbeat(): Promise<void> {
    try {
      await apiService.post(API_ENDPOINTS.USERS.HEARTBEAT, {});
    } catch (err) {
      // Non-blocking; heartbeat failures are expected when offline
      if (__DEV__) {
        console.warn('[Auth Service] Heartbeat failed (non-blocking):', (err as Error)?.message);
      }
    }
  }
}

export const authService = new AuthService();
