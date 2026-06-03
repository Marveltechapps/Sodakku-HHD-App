import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Logo from './Logo';
import Header from './Header';
import { useBatteryLevel } from '../hooks/useBatteryLevel';
import CheckIcon from './icons/CheckIcon';
import {
  colors,
  typography,
  spacing,
  radius,
  shadows,
  layout,
} from '../design-system/tokens';
import { useAuth } from '../contexts/AuthContext';

interface OTPScreenProps {
  mobileNumber: string;
  onVerify?: (otp: string) => void;
  onChangeNumber?: () => void;
  onResend?: () => void;
}

export default function OTPScreen({
  mobileNumber,
  onVerify,
  onChangeNumber,
  onResend,
}: OTPScreenProps) {
  const OTP_LENGTH = 4;
  const batteryLevel = useBatteryLevel();
  const { login, sendOTP } = useAuth();
  const [otp, setOtp] = useState(Array.from({ length: OTP_LENGTH }, () => ''));
  const [timeLeft, setTimeLeft] = useState(300); // 5 minutes in seconds
  const [error, setError] = useState<string | undefined>();
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);
  const inputRefs = useRef<(TextInput | null)[]>([]);

  useEffect(() => {
    if (timeLeft > 0) {
      const timer = setTimeout(() => {
        setTimeLeft(timeLeft - 1);
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [timeLeft]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const applyOtpDigits = (value: string, startIndex: number) => {
    const digits = value.replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (!digits && startIndex < OTP_LENGTH) {
      const clearedOtp = [...otp];
      clearedOtp[startIndex] = '';
      setOtp(clearedOtp);
      return;
    }

    const nextOtp = [...otp];
    digits.split('').forEach((digit, offset) => {
      const targetIndex = startIndex + offset;
      if (targetIndex < OTP_LENGTH) {
        nextOtp[targetIndex] = digit;
      }
    });
    setOtp(nextOtp);

    const nextFocusIndex = Math.min(startIndex + digits.length, OTP_LENGTH - 1);
    inputRefs.current[nextFocusIndex]?.focus();
  };

  const handleOtpChange = (value: string, index: number) => {
    const numericValue = value.replace(/\D/g, '');
    // Clear error when user starts typing
    if (error) {
      setError(undefined);
    }

    applyOtpDigits(numericValue, index);
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const otpValue = otp.join('');
  const isOtpComplete = otpValue.length === OTP_LENGTH && otp.every((digit) => digit !== '');
  const canResend = timeLeft === 0;

  const handleVerify = async () => {
    if (!isOtpComplete) {
      return;
    }

    setLoading(true);
    setError(undefined);

    try {
      console.log('[OTP Screen] Verifying OTP for mobile:', mobileNumber);
      console.log('[OTP Screen] OTP string:', otpValue);
      console.log('[OTP Screen] OTP length:', otpValue.length);
      console.log('[OTP Screen] OTP array:', otp);
      
      // Verify OTP via backend
      await login(mobileNumber, otpValue);
      
      console.log('[OTP Screen] OTP verified successfully');

      onVerify?.(otpValue);
    } catch (error: any) {
      console.error('[OTP Screen] OTP verification failed:', error);
      
      // Determine error message
      let errorMessage = 'Invalid OTP. Please try again.';
      
      if (error.message) {
        if (error.message.includes('Invalid') || error.message.includes('expired')) {
          errorMessage = 'Wrong OTP. Please check and try again.';
        } else if (error.message.includes('timeout')) {
          errorMessage = 'Request timeout. Please check your connection and try again.';
        } else if (error.message.includes('Failed to fetch') || error.message.includes('Network')) {
          errorMessage = 'Network error. Please check your connection and try again.';
        } else {
          errorMessage = error.message;
        }
      }
      
      setError(errorMessage);

      const normalizedMessage = errorMessage.toLowerCase();
      const isInvalidOtp =
        normalizedMessage.includes('invalid') || normalizedMessage.includes('expired');

      if (normalizedMessage.includes('expired')) {
        setOtp(Array.from({ length: OTP_LENGTH }, () => ''));
        inputRefs.current[0]?.focus();
      }

      if (!isInvalidOtp) {
        Alert.alert('Verification Failed', errorMessage);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!canResend) {
      return;
    }

    setResending(true);
    setError(undefined);

    try {
      await sendOTP(mobileNumber);
      setTimeLeft(300);
      setOtp(Array.from({ length: OTP_LENGTH }, () => ''));
      inputRefs.current[0]?.focus();
      
      // Call parent callback if provided
      if (onResend) {
        onResend();
      }
    } catch (error: any) {
      Alert.alert('Error', error.message || 'Failed to resend OTP. Please try again.');
    } finally {
      setResending(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <View style={styles.container}>
        {/* Header */}
        <Header batteryLevel={batteryLevel} />

        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Logo Section */}
          <View style={styles.logoSection}>
            <View style={styles.logoContainer}>
              <LinearGradient
                colors={[colors.primary, colors.primary]}
                style={styles.logoGradient}
              >
                <Logo width={35} height={35} />
              </LinearGradient>
            </View>
            <Text style={styles.title}>🔐 ENTER OTP</Text>
            <Text style={styles.subtitle}>
              Code sent to +91 {mobileNumber}
            </Text>
          </View>

          {/* OTP Input Section */}
          <View style={styles.otpSection}>
            <View style={styles.otpHeader}>
              <Text style={styles.otpLabel}>One-Time Password</Text>
              <TouchableOpacity onPress={onChangeNumber}>
                <Text style={styles.changeNumberText}>Change Number</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.otpInputContainer}>
              {otp.map((digit, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => (inputRefs.current[index] = ref)}
                  style={[
                    styles.otpInput,
                    digit && styles.otpInputFilled,
                    error && styles.otpInputError,
                  ]}
                  value={digit}
                  onChangeText={(value) => handleOtpChange(value, index)}
                  onKeyPress={({ nativeEvent }) =>
                    handleKeyPress(nativeEvent.key, index)
                  }
                  keyboardType="number-pad"
                  maxLength={index === 0 ? OTP_LENGTH : 1}
                  selectTextOnFocus
                  autoFocus={index === 0}
                  textContentType={index === 0 ? 'oneTimeCode' : 'none'}
                  autoComplete={
                    index === 0
                      ? Platform.OS === 'android'
                        ? 'sms-otp'
                        : 'one-time-code'
                      : 'off'
                  }
                />
              ))}
            </View>

            {error && (
              <Text style={styles.errorText}>{error}</Text>
            )}

            <Text style={styles.timerText}>
              Expires in {formatTime(timeLeft)}
            </Text>
          </View>

          {/* Verify Button */}
          <View style={styles.verifyButtonContainer}>
            <TouchableOpacity
              style={[
                styles.verifyButton,
                (!isOtpComplete || loading) && styles.verifyButtonDisabled,
              ]}
              onPress={handleVerify}
              disabled={!isOtpComplete || loading}
              activeOpacity={0.8}
            >
              <CheckIcon width={14} height={14} />
              <Text style={styles.verifyButtonText}>
                {loading ? 'VERIFYING...' : 'VERIFY & CONTINUE'}
              </Text>
            </TouchableOpacity>
          </View>

          {/* Resend Button */}
          <TouchableOpacity
            style={styles.resendButton}
            onPress={handleResend}
            disabled={!canResend || resending}
          >
            <Text
              style={[
                styles.resendText,
                (!canResend || resending) && styles.resendTextDisabled,
              ]}
            >
              {resending ? 'Resending...' : "Didn't receive code? Resend"}
            </Text>
          </TouchableOpacity>
        </ScrollView>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            System Status: Online • Secure Connection
          </Text>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    flexGrow: 1,
    paddingTop: spacing['3xl'], // 40px
    paddingBottom: spacing['3xl'],
    paddingHorizontal: spacing.l, // 20px
    alignItems: 'center',
  },
  logoSection: {
    width: '100%',
    maxWidth: 364,
    marginBottom: spacing['2xl'], // 32px (closest to 28px)
    alignSelf: 'center',
  },
  logoContainer: {
    width: 70,
    height: 70,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.l, // 20px
  },
  logoGradient: {
    width: 70,
    height: 70,
    borderRadius: radius.medium,
    justifyContent: 'center',
    alignItems: 'center',
    ...shadows.large,
  },
  title: {
    ...typography.h1,
    color: colors.text.primary,
    marginBottom: spacing.sm, // 12px
  },
  subtitle: {
    ...typography.b1,
    color: colors.text.secondary,
  },
  otpSection: {
    width: '100%',
    maxWidth: 364,
    gap: spacing.sm, // 12px (closest to 10.5px)
    alignSelf: 'center',
    marginBottom: spacing['2xl'], // 32px
  },
  otpHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  otpLabel: {
    ...typography.b1,
    color: colors.text.primary,
  },
  changeNumberText: {
    ...typography.b2,
    color: colors.primary,
  },
  otpInputContainer: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    gap: spacing.m, // Keep row stable on smaller screens
  },
  otpInput: {
    flex: 1,
    maxWidth: 56,
    aspectRatio: 1,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.border,
    borderRadius: radius.medium,
    ...typography.h3,
    fontWeight: '700',
    fontSize: 28,
    textAlign: 'center',
    color: colors.text.secondary,
    padding: 0,
    includeFontPadding: false,
    textAlignVertical: 'center',
  },
  otpInputFilled: {
    borderColor: colors.primary,
    color: colors.text.primary,
  },
  otpInputError: {
    borderColor: colors.error,
  },
  errorText: {
    ...typography.b2,
    color: colors.error,
    textAlign: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.xs,
    fontWeight: '600',
  },
  timerText: {
    ...typography.b2,
    color: colors.text.secondary,
    textAlign: 'center',
  },
  verifyButtonContainer: {
    width: '100%',
    maxWidth: 364,
    marginBottom: spacing.m, // 16px
    alignSelf: 'center',
  },
  verifyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.primary,
    borderRadius: radius.medium,
    height: layout.buttonHeight,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.m,
    gap: spacing.sm, // 12px
    ...shadows.button,
  },
  verifyButtonDisabled: {
    opacity: 0.5,
  },
  verifyButtonText: {
    ...typography.c1,
    fontWeight: '700',
    color: colors.white,
  },
  resendButton: {
    height: layout.buttonHeight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  resendText: {
    ...typography.b1,
    color: colors.primary,
    textAlign: 'center',
  },
  resendTextDisabled: {
    color: colors.text.tertiary,
    opacity: 0.5,
  },
  footer: {
    paddingTop: spacing.xl, // 24px
    paddingHorizontal: spacing.l, // 20px
    paddingBottom: 0,
    height: 64.39,
    borderTopWidth: 2,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  footerText: {
    ...typography.c2,
    color: colors.text.secondary,
    textAlign: 'center',
  },
});

