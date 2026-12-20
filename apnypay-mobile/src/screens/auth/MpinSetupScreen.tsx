import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { KeyRound, Smartphone } from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { customerApi } from '../../api/customerApi';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AuthStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { sanitizeDigits, validateIndianMobile, validateMpin } from '../../utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'MpinSetup'>;

export const MpinSetupScreen: React.FC<Props> = ({ navigation, route }) => {
  const { email, mobileNumber: initialMobile, fullName, setupToken, mode } = route.params;
  const { loginWithMpin } = useAuth();

  const needsMobileInput = mode === 'GOOGLE_SETUP' && !initialMobile;
  const [mobile, setMobile] = useState(initialMobile || '');
  const [mobileError, setMobileError] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [mpinError, setMpinError] = useState('');
  const [confirmError, setConfirmError] = useState('');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    setServerError('');
    const mErr = needsMobileInput ? validateIndianMobile(mobile) : '';
    const pErr = validateMpin(mpin);
    const cErr = mpin !== confirmMpin ? 'MPIN and Confirm MPIN do not match.' : '';
    setMobileError(mErr);
    setMpinError(pErr);
    setConfirmError(cErr);
    if (mErr || pErr || cErr) return;

    const cleanMobile = mobile.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (fullName || 'ApnyPay Member').trim();

    setLoading(true);
    try {
      if (mode === 'GOOGLE_SETUP') {
        try {
          await customerApi.register({
            name: cleanName,
            mobile: cleanMobile,
            email: cleanEmail,
          });
        } catch (regErr) {
          const regMsg = extractApiErrorMessage(regErr, '');
          if (regMsg.toLowerCase().includes('mobile') && !regMsg.toLowerCase().includes('email')) {
            setMobileError(regMsg);
            setLoading(false);
            return;
          }
        }
      }

      await authApi.setMpin(
        {
          mobileNumber: cleanMobile,
          email: cleanEmail,
          ...(cleanName ? { fullName: cleanName } : {}),
          mpin: mpin.trim(),
          confirmMpin: confirmMpin.trim(),
        },
        setupToken
      );

      if (mode === 'SIGNUP') {
        // Register customer profile only AFTER OTP verification and MPIN setup succeed (prevents orphan rows)
        try {
          await customerApi.register({
            name: cleanName,
            mobile: cleanMobile,
            email: cleanEmail,
          });
        } catch (regErr) {
          const status = (regErr as { response?: { status?: number } })?.response?.status;
          if (status !== 409) {
            throw regErr;
          }
        }
      }

      if (mode === 'GOOGLE_SETUP') {
        await loginWithMpin(cleanMobile, mpin.trim());
        return;
      }

      navigation.reset({
        index: 0,
        routes: [
          {
            name: 'Login',
            params: {
              prefilledEmail: cleanEmail,
              infoMessage:
                mode === 'SIGNUP'
                  ? 'Account created! Sign in with Email OTP or your new 4-digit MPIN.'
                  : 'Security MPIN updated! Please sign in.',
            },
          },
        ],
      });
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Unable to save security MPIN.'));
    } finally {
      setLoading(false);
    }
  };

  const canSave =
    (!needsMobileInput || !validateIndianMobile(mobile)) &&
    !validateMpin(mpin) &&
    mpin === confirmMpin;

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <View style={styles.iconWrap}>
              <KeyRound size={24} color={COLORS.primaryBrown} />
            </View>
            <Text style={styles.title}>
              {mode === 'GOOGLE_SETUP'
                ? 'Complete Wallet Setup'
                : mode === 'SIGNUP'
                ? 'Set Security MPIN'
                : 'Reset Security MPIN'}
            </Text>
            <Text style={styles.subtitle}>
              {needsMobileInput
                ? `Google verified (${email}). Enter your 10-digit mobile number and set a 4-digit MPIN.`
                : `Protect wallet transfers for +91 ${mobile} with a 4-digit security MPIN.`}
            </Text>

            <StatusBanner type="error" message={serverError} />

            {needsMobileInput ? (
              <View style={styles.mobileSection}>
                <Text style={styles.label}>Mobile Number</Text>
                <View style={[styles.mobileBox, mobileError ? styles.inputErrorBorder : null]}>
                  <Smartphone size={18} color={COLORS.primaryBrown} />
                  <Text style={styles.prefix}>+91</Text>
                  <TextInput
                    style={styles.mobileInput}
                    value={mobile}
                    onChangeText={(val) => {
                      const cleaned = sanitizeDigits(val, 10);
                      setMobile(cleaned);
                      setMobileError(validateIndianMobile(cleaned));
                      setServerError('');
                    }}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={COLORS.secondaryText}
                    keyboardType="number-pad"
                    maxLength={10}
                  />
                </View>
                {mobileError ? <Text style={styles.fieldError}>{mobileError}</Text> : null}
              </View>
            ) : null}

            <Text style={styles.label}>New 4-Digit MPIN</Text>
            <TextInput
              style={[styles.pinInput, mpinError ? styles.inputErrorBorder : null]}
              value={mpin}
              onChangeText={(val) => {
                const cleaned = sanitizeDigits(val, 4);
                setMpin(cleaned);
                setMpinError(validateMpin(cleaned));
                if (confirmMpin) {
                  setConfirmError(cleaned !== confirmMpin ? 'MPIN and Confirm MPIN do not match.' : '');
                }
              }}
              placeholder="••••"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
            />
            {mpinError ? <Text style={styles.fieldError}>{mpinError}</Text> : null}

            <Text style={[styles.label, styles.mt]}>Confirm 4-Digit MPIN</Text>
            <TextInput
              style={[styles.pinInput, confirmError ? styles.inputErrorBorder : null]}
              value={confirmMpin}
              onChangeText={(val) => {
                const cleaned = sanitizeDigits(val, 4);
                setConfirmMpin(cleaned);
                setConfirmError(cleaned !== mpin ? 'MPIN and Confirm MPIN do not match.' : '');
              }}
              placeholder="••••"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={4}
            />
            {confirmError ? <Text style={styles.fieldError}>{confirmError}</Text> : null}

            <PrimaryButton
              title={
                mode === 'GOOGLE_SETUP'
                  ? 'Finish Setup & Sign In'
                  : mode === 'SIGNUP'
                  ? 'Create Account'
                  : 'Save New MPIN'
              }
              onPress={handleSave}
              loading={loading}
              disabled={!canSave}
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
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  iconWrap: {
    width: 50,
    height: 50,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  subtitle: { fontSize: 13, lineHeight: 19, color: COLORS.secondaryText, marginTop: 6, marginBottom: 18 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  mt: { marginTop: 14 },
  pinInput: {
    height: 54,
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
  inputErrorBorder: { borderColor: COLORS.danger },
  mobileSection: { marginBottom: 14 },
  mobileBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 50,
  },
  prefix: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingRight: 8,
  },
  mobileInput: { flex: 1, fontSize: 14, color: COLORS.primaryText, fontWeight: '600' },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: 4 },
  submitBtn: { marginTop: 22 },
});
