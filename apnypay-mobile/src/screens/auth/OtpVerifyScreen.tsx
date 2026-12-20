import React, { useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, MailCheck, RefreshCw } from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AuthStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { sanitizeDigits, validateOtp } from '../../utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'OtpVerify'>;

export const OtpVerifyScreen: React.FC<Props> = ({ navigation, route }) => {
  const { email, mobileNumber, fullName, purpose, providerMode, cooldownSeconds = 60 } =
    route.params;
  const { loginWithEmailOtp } = useAuth();

  const [otp, setOtp] = useState('');
  const [otpError, setOtpError] = useState('');
  const [serverError, setServerError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [resendTimer, setResendTimer] = useState<number>(cooldownSeconds);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  const handleVerify = async () => {
    setServerError('');
    setInfoMessage('');
    const err = validateOtp(otp);
    setOtpError(err);
    if (err) return;

    setLoading(true);
    try {
      if (purpose === 'LOGIN') {
        await loginWithEmailOtp(email, otp);
        return;
      }

      const res = await authApi.verifyOtp({
        email,
        otp: otp.trim(),
        purpose,
        ...(mobileNumber ? { mobileNumber } : {}),
        ...(fullName ? { fullName } : {}),
      });

      if (res.status !== 'SUCCESS' || !res.data?.setupToken) {
        throw new Error(res.message || 'OTP verification failed.');
      }

      const resolvedMobile = res.data.mobileNumber || mobileNumber || '';
      if (!resolvedMobile) {
        throw new Error('Mobile number missing for MPIN setup.');
      }

      navigation.replace('MpinSetup', {
        email: res.data.email || email,
        mobileNumber: resolvedMobile,
        fullName,
        setupToken: res.data.setupToken,
        mode: purpose === 'RESET_MPIN' ? 'RESET_MPIN' : 'SIGNUP',
      });
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Invalid or expired OTP. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (resendTimer > 0 || loading) return;
    setServerError('');
    setInfoMessage('');
    setLoading(true);
    try {
      const res = await authApi.sendOtp({
        email,
        ...(mobileNumber ? { mobileNumber } : {}),
        ...(fullName ? { fullName } : {}),
        purpose,
      });
      setResendTimer(res.data?.cooldownSeconds || 60);
      setInfoMessage(
        res.data?.providerMode === 'MOCK_DEV'
          ? 'Local Dev Mode: New OTP logged on auth-service console.'
          : `A fresh 6-digit OTP has been emailed to ${email}.`
      );
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Unable to resend OTP email.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
            <ArrowLeft size={18} color={COLORS.primaryBrown} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.card}>
            <View style={styles.iconWrap}>
              <MailCheck size={26} color={COLORS.primaryBrown} />
            </View>
            <Text style={styles.title}>Email OTP Verification</Text>
            <Text style={styles.subtitle}>
              Enter the 6-digit verification code sent to{' '}
              <Text style={styles.emailHighlight}>{email}</Text> (expires in 5 mins).
            </Text>

            {providerMode === 'MOCK_DEV' ? (
              <StatusBanner
                type="info"
                message="Local Dev Mode: SMTP is disabled, so check auth-service console logs for the OTP."
              />
            ) : null}

            <StatusBanner type="error" message={serverError} />
            <StatusBanner type="success" message={infoMessage} />

            <Text style={styles.label}>6-Digit Email OTP</Text>
            <TextInput
              style={[styles.otpInput, otpError ? styles.inputErrorBorder : null]}
              value={otp}
              onChangeText={(val) => {
                const cleaned = sanitizeDigits(val, 6);
                setOtp(cleaned);
                setOtpError(validateOtp(cleaned));
                setServerError('');
              }}
              placeholder="••••••"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
            />
            {otpError ? <Text style={styles.fieldError}>{otpError}</Text> : null}

            <View style={styles.resendRow}>
              <Text style={styles.resendHint}>
                {resendTimer > 0
                  ? `Resend available in ${resendTimer}s`
                  : 'Did not receive the email?'}
              </Text>
              <TouchableOpacity
                onPress={handleResend}
                disabled={resendTimer > 0 || loading}
                style={styles.resendBtn}
              >
                <RefreshCw
                  size={14}
                  color={resendTimer > 0 ? COLORS.secondaryText : COLORS.primaryBrown}
                />
                <Text
                  style={[
                    styles.resendText,
                    resendTimer > 0 ? styles.resendDisabledText : null,
                  ]}
                >
                  {resendTimer > 0 ? `Resend (${resendTimer}s)` : 'Resend OTP'}
                </Text>
              </TouchableOpacity>
            </View>

            <PrimaryButton
              title="Verify OTP & Continue"
              onPress={handleVerify}
              loading={loading}
              disabled={otp.length !== 6}
              style={styles.submitBtn}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 32 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.secondaryText,
    marginTop: 6,
    marginBottom: 16,
  },
  emailHighlight: { color: COLORS.primaryText, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 8 },
  otpInput: {
    height: 58,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    textAlign: 'center',
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: 10,
    color: COLORS.primaryText,
  },
  inputErrorBorder: { borderColor: COLORS.danger },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: 6 },
  resendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  resendHint: { fontSize: 12, color: COLORS.secondaryText },
  resendBtn: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  resendText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  resendDisabledText: { color: COLORS.secondaryText },
  submitBtn: { marginTop: 20 },
});
