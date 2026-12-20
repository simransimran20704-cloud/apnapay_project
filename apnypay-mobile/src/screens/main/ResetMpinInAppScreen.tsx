import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, KeyRound } from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { sanitizeDigits, validateMpin, validateOtp } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'ResetMpinInApp'>;

export const ResetMpinInAppScreen: React.FC<Props> = ({ navigation }) => {
  const { session, profile } = useAuth();
  const { addNotification } = useNotifications();

  const email = profile?.email || session?.email || '';
  const mobile = profile?.mobile || session?.mobileNumber || '';

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [otp, setOtp] = useState('');
  const [setupToken, setSetupToken] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSendOtp = async () => {
    setError('');
    setLoading(true);
    try {
      const res = await authApi.sendOtp({ email, purpose: 'RESET_MPIN' });
      setInfo(
        res.data?.providerMode === 'MOCK_DEV'
          ? 'Local Dev Mode: Check auth-service console logs for the reset OTP.'
          : `6-digit reset OTP emailed to ${email}.`
      );
      setStep(2);
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to send reset OTP email.'));
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError('');
    const err = validateOtp(otp);
    if (err) {
      setError(err);
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.verifyOtp({ email, otp: otp.trim(), purpose: 'RESET_MPIN' });
      if (!res.data?.setupToken) {
        throw new Error('Missing MPIN reset token.');
      }
      setSetupToken(res.data.setupToken);
      setStep(3);
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Invalid or expired OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const handleSaveMpin = async () => {
    setError('');
    const pErr = validateMpin(mpin);
    if (pErr) {
      setError(pErr);
      return;
    }
    if (mpin !== confirmMpin) {
      setError('MPIN and Confirm MPIN do not match.');
      return;
    }
    setLoading(true);
    try {
      await authApi.setMpin(
        {
          mobileNumber: mobile,
          email,
          mpin: mpin.trim(),
          confirmMpin: confirmMpin.trim(),
        },
        setupToken
      );
      await addNotification({
        title: 'Security MPIN Updated',
        message: 'Your 4-digit ApnyPay wallet MPIN was reset via Email OTP verification.',
        category: 'SECURITY',
      });
      navigation.goBack();
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to update security MPIN.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.card}>
          <View style={styles.iconWrap}>
            <KeyRound size={24} color={COLORS.primaryBrown} />
          </View>
          <Text style={styles.title}>Reset Security MPIN</Text>
          <Text style={styles.subtitle}>Account: {email || mobile}</Text>

          <StatusBanner type="error" message={error} />
          <StatusBanner type="success" message={info} />

          {step === 1 ? (
            <PrimaryButton
              title="Send Email Verification OTP"
              onPress={handleSendOtp}
              loading={loading}
              disabled={!email}
            />
          ) : null}

          {step === 2 ? (
            <View style={{ gap: 12 }}>
              <Text style={styles.label}>Enter 6-Digit Email OTP</Text>
              <TextInput
                style={styles.pinInput}
                value={otp}
                onChangeText={(v) => setOtp(sanitizeDigits(v, 6))}
                placeholder="••••••"
                placeholderTextColor={COLORS.secondaryText}
                keyboardType="number-pad"
                maxLength={6}
              />
              <PrimaryButton
                title="Verify OTP"
                onPress={handleVerifyOtp}
                loading={loading}
                disabled={otp.length !== 6}
              />
            </View>
          ) : null}

          {step === 3 ? (
            <View style={{ gap: 12 }}>
              <Text style={styles.label}>New 4-Digit MPIN</Text>
              <TextInput
                style={styles.pinInput}
                value={mpin}
                onChangeText={(v) => setMpin(sanitizeDigits(v, 4))}
                placeholder="••••"
                placeholderTextColor={COLORS.secondaryText}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
              />
              <Text style={styles.label}>Confirm 4-Digit MPIN</Text>
              <TextInput
                style={styles.pinInput}
                value={confirmMpin}
                onChangeText={(v) => setConfirmMpin(sanitizeDigits(v, 4))}
                placeholder="••••"
                placeholderTextColor={COLORS.secondaryText}
                keyboardType="number-pad"
                secureTextEntry
                maxLength={4}
              />
              <PrimaryButton
                title="Save New MPIN"
                onPress={handleSaveMpin}
                loading={loading}
                disabled={mpin.length !== 4 || mpin !== confirmMpin}
              />
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 21, fontWeight: '800', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: 4, marginBottom: 16 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  pinInput: {
    height: 52,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 10,
    color: COLORS.primaryText,
  },
});
