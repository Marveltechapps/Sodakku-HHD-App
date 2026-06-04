import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Modal,
  TextInput,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Image,
} from 'react-native';
import Header from './Header';
import { useBatteryLevel } from '../hooks/useBatteryLevel';
import { useAuth } from '../contexts/AuthContext';
import { authService, UserProfileResponse, HhdPickerProfile } from '../services/auth.service';
import HomeIcon from './icons/HomeIcon';
import TasksIcon from './icons/TasksIcon';
import ProfileIcon from './icons/ProfileIcon';
import PhoneIcon from './icons/PhoneIcon';
import EmailIcon from './icons/EmailIcon';
import WarehouseIcon from './icons/WarehouseIcon';
import EditIcon from './icons/EditIcon';
import SignOutIcon from './icons/SignOutIcon';
import SignOutConfirmationModal from './SignOutConfirmationModal';
import CheckIcon from './icons/CheckIcon';
import {
  colors,
  typography,
  spacing,
  radius,
  shadows,
  layout,
  colorWithOpacity,
} from '../design-system/tokens';

interface ProfileScreenProps {
  onNavigate?: (screen: 'home' | 'tasks' | 'profile') => void;
  onSignOut?: () => void;
  /** True when this screen is the active route (refreshes picker profile from API). */
  screenActive?: boolean;
}

export default function ProfileScreen({
  onNavigate,
  onSignOut,
  screenActive = true,
}: ProfileScreenProps) {
  const batteryLevel = useBatteryLevel();
  const { user, pickerProfile: contextPickerProfile } = useAuth();
  const [currentTime, setCurrentTime] = useState('');
  const [showSignOutModal, setShowSignOutModal] = useState(false);
  const [profileData, setProfileData] = useState<UserProfileResponse | null>(null);
  const [pickerProfile, setPickerProfile] = useState<HhdPickerProfile | null>(contextPickerProfile);
  const [loading, setLoading] = useState(!contextPickerProfile?.linked);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarLoadFailed, setAvatarLoadFailed] = useState(false);

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editLoading, setEditLoading] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [editForm, setEditForm] = useState({
    mobile: '',
    email: '',
    warehouse: '',
  });

  const applyProfileToForm = useCallback((profile: UserProfileResponse) => {
    setEditForm({
      mobile: profile.mobile || profile.pickerProfile?.picker?.phone || '',
      email: profile.email || profile.pickerProfile?.picker?.email || '',
      warehouse:
        profile.warehouse ||
        profile.pickerProfile?.picker?.locationName ||
        profile.pickerProfile?.picker?.darkStoreLocation?.name ||
        '',
    });
  }, []);

  // Fetch user profile data (picker details resolved by phone on backend)
  const fetchProfile = useCallback(
    async (options?: { silent?: boolean }) => {
      const silent = options?.silent === true;
      const hasCachedPicker = !!(contextPickerProfile?.linked || pickerProfile?.linked);

      try {
        if (!silent) {
          setLoading(!hasCachedPicker);
        } else {
          setRefreshing(true);
        }
        setError(null);
        setAvatarLoadFailed(false);

        const profile = await authService.getProfile();
        setProfileData(profile);
        setPickerProfile(profile.pickerProfile ?? null);
        applyProfileToForm(profile);
      } catch (err: any) {
        console.error('[ProfileScreen] Error fetching profile:', err);
        const message =
          err?.message?.includes('connect') || err?.status === 0
            ? 'Unable to reach the server. Check your network and try again.'
            : err.message || 'Failed to load profile';
        if (!hasCachedPicker) {
          setError(message);
        }
        if (contextPickerProfile) {
          setPickerProfile(contextPickerProfile);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [applyProfileToForm, contextPickerProfile, pickerProfile?.linked]
  );

  useEffect(() => {
    if (contextPickerProfile) {
      setPickerProfile(contextPickerProfile);
      setLoading(false);
    }
  }, [contextPickerProfile]);

  useEffect(() => {
    if (user) {
      void fetchProfile({ silent: !!contextPickerProfile?.linked });
    }
  }, [user]);

  useEffect(() => {
    if (screenActive && user) {
      void fetchProfile({ silent: true });
    }
  }, [screenActive, user, fetchProfile]);

  const handleUpdateContact = async () => {
    // Validation
    if (!editForm.mobile.trim()) {
      Alert.alert('Error', 'Mobile number is required');
      return;
    }

    if (editForm.mobile.length !== 10) {
      Alert.alert('Error', 'Mobile number must be 10 digits');
      return;
    }

    if (editForm.email && !editForm.email.includes('@')) {
      Alert.alert('Error', 'Please enter a valid email');
      return;
    }

    try {
      setEditLoading(true);
      setSaveStatus('idle');
      await authService.updateProfile({
        mobile: editForm.mobile,
        email: editForm.email,
        warehouse: editForm.warehouse,
      });
      
      // Refresh profile data
      await fetchProfile();
      setSaveStatus('success');
      
      // Wait for 1.5 seconds to show success state before closing
      setTimeout(() => {
        setShowEditModal(false);
        // Reset status after modal closes
        setTimeout(() => setSaveStatus('idle'), 300);
      }, 1500);
    } catch (err: any) {
      console.error('[ProfileScreen] Error updating profile:', err);
      setSaveStatus('error');
      // Show error for 3 seconds then go back to idle
      setTimeout(() => setSaveStatus('idle'), 3000);
    } finally {
      setEditLoading(false);
    }
  };

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const ampm = hours >= 12 ? 'PM' : 'AM';
      const displayHours = hours % 12 || 12;
      const displayMinutes = minutes.toString().padStart(2, '0');
      setCurrentTime(`${displayHours}:${displayMinutes} ${ampm}`);
    };

    updateTime();
    const interval = setInterval(updateTime, 60000);

    return () => clearInterval(interval);
  }, []);

  // Helper function to format mobile number
  const formatMobileNumber = (mobile?: string): string => {
    if (!mobile) return 'N/A';
    // Format as +91 XXXXXXXXXX
    if (mobile.length === 10) {
      return `+91 ${mobile}`;
    }
    return mobile;
  };

  // Helper function to format date
  const formatDate = (dateString?: string): string => {
    if (!dateString) return 'N/A';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
      });
    } catch {
      return 'N/A';
    }
  };

  const linkedPicker = pickerProfile?.picker;
  const assignedDevice = pickerProfile?.device ?? profileData?.assignedDevice;
  const loginStatus = pickerProfile?.loginStatus ?? profileData?.loginStatus;

  const displayName =
    linkedPicker?.name || profileData?.name || user?.name || 'User';
  const pickerId =
    linkedPicker?.id || profileData?.pickerId || user?.pickerId || 'N/A';
  const employeeId =
    linkedPicker?.employeeId || profileData?.employeeId || user?.employeeId || 'N/A';
  const phoneNumber = formatMobileNumber(
    linkedPicker?.phone || profileData?.mobile || user?.mobile
  );
  const email = linkedPicker?.email || profileData?.email || 'N/A';
  const warehouse =
    linkedPicker?.locationName ||
    linkedPicker?.darkStoreLocation?.name ||
    profileData?.warehouse ||
    'N/A';
  const darkStoreAddress = linkedPicker?.darkStoreLocation?.address
    ? [
        linkedPicker.darkStoreLocation.address,
        linkedPicker.darkStoreLocation.city,
        linkedPicker.darkStoreLocation.state,
      ]
        .filter(Boolean)
        .join(', ')
    : null;
  const department =
    linkedPicker?.department ||
    profileData?.department ||
    'Warehouse / Darkstore Operations';
  const role = linkedPicker?.role || profileData?.role || user?.role || 'Picker';
  const shift = linkedPicker?.shiftType || 'N/A';
  const joinDate = formatDate(
    linkedPicker?.joiningDate || linkedPicker?.joinedAt || profileData?.createdAt
  );
  const isActive = profileData?.isActive ?? true;
  const photoUri = linkedPicker?.photoUri || profileData?.photoUri || user?.photoUri;
  const deviceStatusLabel = assignedDevice?.statusLabel || (assignedDevice?.assigned ? 'Assigned' : 'No Assigned Device');
  const loginStatusLabel = loginStatus?.hhdActive
    ? 'Logged In · Active'
    : loginStatus?.isLoggedIn
      ? 'Logged In'
      : 'Not Logged In';
  const pickerLinked = pickerProfile?.linked ?? !!linkedPicker;
  const profileWarning = pickerProfile?.message || (!pickerLinked ? 'No picker account is linked to this phone number.' : null);

  return (
    <View style={styles.container}>
      {/* Header */}
      <Header batteryLevel={batteryLevel} />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {loading && !pickerLinked ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={styles.loadingText}>Loading profile...</Text>
          </View>
        ) : error && !pickerLinked ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>{error}</Text>
            <TouchableOpacity style={styles.retryButton} onPress={fetchProfile}>
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
        {refreshing ? (
          <View style={styles.refreshRow}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.refreshText}>Refreshing profile…</Text>
          </View>
        ) : null}
        {profileWarning ? (
          <View style={styles.warningBanner}>
            <Text style={styles.warningText}>{profileWarning}</Text>
          </View>
        ) : null}

        {/* Profile Card */}
        <View style={styles.profileCard}>
          {/* Profile Avatar */}
          <View style={styles.avatarContainer}>
            <View style={styles.avatarCircle}>
              {photoUri && !avatarLoadFailed ? (
                <Image
                  source={{ uri: photoUri }}
                  style={styles.avatarImage}
                  onError={() => setAvatarLoadFailed(true)}
                />
              ) : (
                <ProfileIcon width={42} height={42} color={colors.white} />
              )}
            </View>
          </View>

          {/* Name */}
          <Text style={styles.name}>{displayName.toUpperCase()}</Text>

          {/* Picker ID */}
          <Text style={styles.workerId}>Picker ID: {pickerId}</Text>
          {employeeId !== 'N/A' ? (
            <Text style={styles.workerIdSecondary}>Employee ID: {employeeId}</Text>
          ) : null}

          {/* Status Badge */}
          <View style={styles.statusBadge}>
            <Text style={styles.statusText}>
              {isActive ? 'ACTIVE WORKER' : 'INACTIVE WORKER'}
            </Text>
          </View>
        </View>

        {/* Picker & Device Summary */}
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Picker & Device</Text>
          <View style={styles.employmentContent}>
            <View style={styles.employmentRow}>
              <Text style={styles.employmentLabel}>Login Status</Text>
              <Text style={styles.employmentValue}>{loginStatusLabel}</Text>
            </View>
            <View style={styles.employmentRow}>
              <Text style={styles.employmentLabel}>Assigned Device</Text>
              <Text style={styles.employmentValue}>
                {assignedDevice?.deviceId
                  ? `${assignedDevice.deviceId} · ${deviceStatusLabel}`
                  : deviceStatusLabel}
              </Text>
            </View>
            {linkedPicker?.status ? (
              <View style={styles.employmentRow}>
                <Text style={styles.employmentLabel}>Picker Status</Text>
                <Text style={styles.employmentValue}>{linkedPicker.status}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Contact Information */}
        <View style={styles.infoCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Contact Information</Text>
            <TouchableOpacity 
              style={styles.editButton} 
              onPress={() => setShowEditModal(true)}
            >
              <EditIcon width={16} height={16} color={colors.primary} />
              <Text style={styles.editButtonText}>Edit</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.infoContent}>
            {/* Phone */}
            <View style={styles.infoRow}>
              <PhoneIcon width={17.5} height={17.5} color={colors.text.secondary} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Phone</Text>
                <Text style={styles.infoValue}>{phoneNumber}</Text>
              </View>
            </View>

            {/* Email */}
            <View style={styles.infoRow}>
              <EmailIcon width={17.5} height={17.5} color={colors.text.secondary} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Email</Text>
                <Text style={styles.infoValue}>{email}</Text>
              </View>
            </View>

            {/* Warehouse */}
            <View style={styles.infoRow}>
              <WarehouseIcon width={17.5} height={17.5} color={colors.text.secondary} />
              <View style={styles.infoTextContainer}>
                <Text style={styles.infoLabel}>Warehouse / Darkstore</Text>
                <Text style={styles.infoValue}>{warehouse}</Text>
                {darkStoreAddress ? (
                  <Text style={styles.infoSubValue}>{darkStoreAddress}</Text>
                ) : null}
              </View>
            </View>
          </View>
        </View>

        {/* Employment Details */}
        <View style={styles.infoCard}>
          <Text style={styles.sectionTitle}>Employment Details</Text>

          <View style={styles.employmentContent}>
            {/* Department */}
            <View style={styles.employmentRow}>
              <Text style={styles.employmentLabel}>Department</Text>
              <Text style={styles.employmentValue}>{department}</Text>
            </View>

            {/* Role */}
            <View style={styles.employmentRow}>
              <Text style={styles.employmentLabel}>Role</Text>
              <Text style={styles.employmentValue}>{role}</Text>
            </View>

            {/* Shift */}
            <View style={styles.employmentRow}>
              <Text style={styles.employmentLabel}>Shift</Text>
              <Text style={styles.employmentValue}>{shift}</Text>
            </View>

            {/* Join Date */}
            <View style={styles.employmentRow}>
              <Text style={styles.employmentLabel}>Join Date</Text>
              <Text style={styles.employmentValue}>{joinDate}</Text>
            </View>
          </View>
        </View>

        {/* Sign Out Button */}
        <TouchableOpacity
          style={styles.signOutButton}
          onPress={() => setShowSignOutModal(true)}
          activeOpacity={0.8}
        >
          <SignOutIcon width={14} height={14} color={colors.priority.high} />
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
        </>
        )}
      </ScrollView>

      {/* Sign Out Confirmation Modal */}
      <SignOutConfirmationModal
        visible={showSignOutModal}
        onClose={() => setShowSignOutModal(false)}
        onConfirm={() => {
          setShowSignOutModal(false);
          onSignOut?.();
        }}
      />

      {/* Edit Contact Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.modalContent}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Edit Contact Info</Text>
              <TouchableOpacity 
                onPress={() => setShowEditModal(false)}
                disabled={editLoading}
              >
                <Text style={styles.closeButton}>Cancel</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Phone Number</Text>
                <TextInput
                  style={styles.input}
                  value={editForm.mobile}
                  onChangeText={(text) => setEditForm({ ...editForm, mobile: text.replace(/[^0-9]/g, '').slice(0, 10) })}
                  placeholder="10-digit mobile number"
                  keyboardType="phone-pad"
                  placeholderTextColor={colors.text.secondary}
                  editable={!editLoading}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Email Address</Text>
                <TextInput
                  style={styles.input}
                  value={editForm.email}
                  onChangeText={(text) => setEditForm({ ...editForm, email: text })}
                  placeholder="example@email.com"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  placeholderTextColor={colors.text.secondary}
                  editable={!editLoading}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={styles.inputLabel}>Warehouse / Darkstore</Text>
                <TextInput
                  style={styles.input}
                  value={editForm.warehouse}
                  onChangeText={(text) => setEditForm({ ...editForm, warehouse: text })}
                  placeholder="Warehouse / Darkstore name/location"
                  placeholderTextColor={colors.text.secondary}
                  editable={!editLoading}
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.saveButton, 
                  (editLoading || saveStatus !== 'idle') && styles.saveButtonDisabled,
                  saveStatus === 'success' && styles.saveButtonSuccess,
                  saveStatus === 'error' && styles.saveButtonError
                ]}
                onPress={handleUpdateContact}
                disabled={editLoading || saveStatus !== 'idle'}
              >
                {editLoading ? (
                  <ActivityIndicator color={colors.white} size="small" />
                ) : saveStatus === 'success' ? (
                  <View style={styles.successContent}>
                    <CheckIcon color={colors.white} width={18} height={18} />
                    <Text style={styles.saveButtonText}>Saved!</Text>
                  </View>
                ) : saveStatus === 'error' ? (
                  <Text style={styles.saveButtonText}>Failed to Save</Text>
                ) : (
                  <Text style={styles.saveButtonText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* Bottom Navigation */}
      <View style={styles.bottomNav}>
        <TouchableOpacity
          style={styles.navButton}
          onPress={() => onNavigate?.('home')}
        >
          <HomeIcon width={24.5} height={24.5} color={colors.text.secondary} />
          <Text style={styles.navText}>HOME</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.navButton}
          onPress={() => onNavigate?.('tasks')}
        >
          <TasksIcon width={24.5} height={24.5} color={colors.text.secondary} />
          <Text style={styles.navText}>TASKS</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navButton, styles.navButtonActive]}
          onPress={() => onNavigate?.('profile')}
        >
          <ProfileIcon width={24.5} height={24.5} color={colors.primary} />
          <Text style={styles.navTextActive}>PROFILE</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingTop: spacing.s,
    paddingBottom: layout.bottomNavHeight + spacing.m,
    paddingHorizontal: spacing.l,
  },
  profileCard: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.borderLight,
    borderRadius: radius.medium,
    padding: spacing.l + spacing.xs, // 23px
    alignItems: 'center',
    marginBottom: spacing.l + spacing.xs, // 21px
    ...shadows.card,
  },
  avatarContainer: {
    marginTop: spacing.l + spacing.xs, // 23px
    marginBottom: spacing.xl + spacing.m, // 32px
  },
  avatarCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  name: {
    ...typography.h2,
    fontWeight: '700',
    color: colors.text.primary,
    fontSize: 28,
    lineHeight: 35,
    textAlign: 'center',
    marginBottom: spacing.s,
  },
  workerId: {
    ...typography.b1,
    fontWeight: '400',
    color: colors.text.secondary,
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    marginBottom: spacing.xs,
  },
  workerIdSecondary: {
    ...typography.b2,
    fontWeight: '400',
    color: colors.text.secondary,
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: spacing.m,
  },
  avatarImage: {
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  warningBanner: {
    backgroundColor: colorWithOpacity.error(0.08),
    borderWidth: 1,
    borderColor: colorWithOpacity.error(0.25),
    borderRadius: radius.small,
    padding: spacing.m,
    marginBottom: spacing.m,
  },
  warningText: {
    ...typography.b2,
    color: colors.priority.high,
    textAlign: 'center',
  },
  refreshRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
    marginBottom: spacing.m,
  },
  refreshText: {
    ...typography.c2,
    color: colors.text.secondary,
  },
  infoSubValue: {
    ...typography.b2,
    fontWeight: '400',
    color: colors.text.secondary,
    fontSize: 12,
    lineHeight: 18,
  },
  retryButton: {
    marginTop: spacing.m,
    paddingHorizontal: spacing.l,
    paddingVertical: spacing.s,
    backgroundColor: colors.primary,
    borderRadius: radius.small,
  },
  retryButtonText: {
    ...typography.b1,
    color: colors.white,
    fontWeight: '700',
  },
  statusBadge: {
    backgroundColor: colorWithOpacity.success(0.1),
    borderRadius: radius.large, // 20px
    paddingHorizontal: spacing.m,
    paddingVertical: spacing.xs + 2, // 7px
  },
  statusText: {
    ...typography.c2,
    fontWeight: '700',
    color: colors.success,
    fontSize: 12.25,
    lineHeight: 17.5,
  },
  infoCard: {
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.borderLight,
    borderRadius: radius.medium,
    padding: spacing.l + spacing.xs, // 23px
    paddingBottom: spacing.xs,
    gap: spacing.m,
    marginBottom: spacing.xl, // 24px - proper spacing between cards
    ...shadows.card,
  },
  sectionTitle: {
    ...typography.b1,
    fontWeight: '700',
    color: colors.text.primary,
    fontSize: 15.75,
    lineHeight: 24.5,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.s,
    backgroundColor: colorWithOpacity.primary(0.1),
    borderRadius: radius.small,
  },
  editButtonText: {
    ...typography.c2,
    color: colors.primary,
    fontWeight: '700',
    fontSize: 12,
  },
  infoContent: {
    gap: spacing.m,
    paddingBottom: spacing.l, // 20px
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + spacing.xs, // 10.5px
  },
  infoTextContainer: {
    flex: 1,
    gap: spacing.xs,
  },
  infoLabel: {
    ...typography.b2,
    fontWeight: '400',
    color: colors.text.secondary,
    fontSize: 12.25,
    lineHeight: 17.5,
  },
  infoValue: {
    ...typography.b1,
    fontWeight: '700',
    color: colors.text.primary,
    fontSize: 16,
    lineHeight: 24,
  },
  employmentContent: {
    gap: spacing.sm + spacing.xs, // 10.5px
  },
  employmentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: spacing.sm + spacing.xs, // 10.5px
    borderBottomWidth: 1,
    borderBottomColor: colors.borderLight,
  },
  employmentLabel: {
    ...typography.b1,
    fontWeight: '400',
    color: colors.text.secondary,
    fontSize: 14,
    lineHeight: 21,
  },
  employmentValue: {
    ...typography.b1,
    fontWeight: '700',
    color: colors.text.primary,
    fontSize: 14,
    lineHeight: 21,
  },
  signOutButton: {
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colorWithOpacity.error(0.3),
    borderRadius: radius.medium,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.s,
    marginBottom: spacing.l,
  },
  signOutText: {
    ...typography.c1,
    fontWeight: '700',
    color: colors.priority.high,
    fontSize: 14,
    lineHeight: 22.4,
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: layout.bottomNavHeight, // 88px
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    justifyContent: 'space-around',
    alignItems: 'center',
    marginBottom: 0,
  },
  navButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs, // 3.5px
    paddingVertical: spacing.s,
    borderRadius: radius.large, // 20px
  },
  navButtonActive: {
    backgroundColor: colorWithOpacity.primary(0.1),
  },
  navText: {
    ...typography.c2,
    fontWeight: '700',
    fontSize: 10,
    lineHeight: 22,
    letterSpacing: 0.5,
    color: colors.text.secondary,
    textTransform: 'uppercase',
  },
  navTextActive: {
    ...typography.c2,
    fontWeight: '700',
    fontSize: 10,
    lineHeight: 22,
    letterSpacing: 0.5,
    color: colors.primary,
    textTransform: 'uppercase',
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
    gap: spacing.m,
  },
  loadingText: {
    ...typography.b1,
    color: colors.text.secondary,
    fontSize: 16,
  },
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: spacing.xl * 2,
  },
  errorText: {
    ...typography.b1,
    color: colors.priority.high,
    fontSize: 16,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.l,
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderRadius: radius.medium,
    width: '100%',
    maxWidth: 400,
    paddingHorizontal: spacing['2xl'],
    paddingTop: spacing['2xl'],
    paddingBottom: spacing['3xl'],
    ...shadows.card,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing['2xl'],
  },
  modalTitle: {
    ...typography.h3,
    color: colors.text.primary,
    fontWeight: '700',
  },
  closeButton: {
    ...typography.b1,
    color: colors.text.secondary,
  },
  form: {
    gap: spacing.xl,
  },
  inputGroup: {
    gap: spacing.sm,
  },
  inputLabel: {
    ...typography.b2,
    color: colors.text.secondary,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.small,
    padding: spacing.m,
    color: colors.text.primary,
    ...typography.b1,
  },
  saveButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.small,
    height: 52,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveButtonDisabled: {
    opacity: 0.7,
  },
  saveButtonText: {
    ...typography.b1,
    color: colors.white,
    fontWeight: '700',
  },
  saveButtonSuccess: {
    backgroundColor: colors.success,
    opacity: 1,
  },
  saveButtonError: {
    backgroundColor: colors.priority.high,
    opacity: 1,
  },
  successContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.s,
  },
});

