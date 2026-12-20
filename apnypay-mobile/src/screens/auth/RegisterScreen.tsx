import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Mail, ShieldCheck, Smartphone, User } from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { ApnyPayLogo } from '../../components/ApnyPayLogo';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { AuthStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import {
  sanitizeDigits,
  validateEmail,
  validateFullName,
  validateIndianMobile,
} from '../../utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'Register'>;

export const RegisterScreen: React.FC<Props> = ({ navigation }) => {
  const { width, height } = useWindowDimensions();
  const isWide = width >= 860;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');

  const [nameError, setNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [mobileError, setMobileError] = useState('');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleContinue = async () => {
    setServerError('');
    const nErr = validateFullName(name);
    const eErr = validateEmail(email);
    const mErr = validateIndianMobile(mobile);
    setNameError(nErr);
    setEmailError(eErr);
    setMobileError(mErr);
    if (nErr || eErr || mErr) return;

    const cleanName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.trim();

    setLoading(true);
    try {
      const checkRes = await authApi.checkAccount({
        email: normalizedEmail,
        mobileNumber: cleanMobile,
      });

      if (checkRes.data?.emailRegistered && checkRes.data?.hasMpin) {
        setEmailError('This email address is already registered.');
        setLoading(false);
        return;
      }
      if (checkRes.data?.mobileRegistered && checkRes.data?.hasMpin) {
        setMobileError('This mobile number is already registered.');
        setLoading(false);
        return;
      }

      const otpRes = await authApi.sendOtp({
        email: normalizedEmail,
        mobileNumber: cleanMobile,
        fullName: cleanName,
        purpose: 'SIGNUP',
      });

      navigation.navigate('OtpVerify', {
        email: normalizedEmail,
        mobileNumber: cleanMobile,
        fullName: cleanName,
        purpose: 'SIGNUP',
        providerMode: otpRes.data?.providerMode,
        cooldownSeconds: otpRes.data?.cooldownSeconds || 60,
      });
    } catch (errObj) {
      const msg = extractApiErrorMessage(errObj, 'Unable to start registration.');
      if (msg.toLowerCase().includes('email')) {
        setEmailError(msg);
      } else if (msg.toLowerCase().includes('mobile')) {
        setMobileError(msg);
      } else {
        setServerError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const canSubmit =
    !validateFullName(name) && !validateEmail(email) && !validateIndianMobile(mobile);

  const renderBrandPanel = () => (
    <View style={[styles.brandPanel, isWide ? styles.brandPanelWide : styles.brandPanelMobile]}>
      <View style={styles.glowOrbTop} />
      <ApnyPayLogo inverted subtitle="Smart Wallet & UPI" />
      <View style={isWide ? styles.brandCenterWide : styles.brandCenterMobile}>
        <View style={styles.heroPill}>
          <ShieldCheck size={14} color={COLORS.oliveGreen} />
          <Text style={styles.heroPillText}>Email OTP + MPIN Authentication</Text>
        </View>
        <Text style={[styles.heroTitle, isWide && styles.heroTitleWide]}>
          Modern digital payments, built with warm simplicity.
        </Text>
        <Text style={styles.heroSubtitle}>
          Create your ApnyPay account in three quick steps with verified Email OTP and MPIN setup.
        </Text>
      </View>
      {isWide ? <View /> : null}
    </View>
  );

  const renderCard = () => (
    <View style={styles.card}>
      <View style={styles.topAuthSwitch}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.navigate('Login')}
          style={styles.topAuthPill}
        >
          <Text style={styles.topAuthText}>Sign In</Text>
        </TouchableOpacity>
        <View style={[styles.topAuthPill, styles.topAuthPillActive]}>
          <Text style={[styles.topAuthText, styles.topAuthTextActive]}>Sign Up</Text>
        </View>
      </View>

      <View style={styles.header}>
        <Text style={styles.title}>Create ApnyPay Account</Text>
        <Text style={styles.subtitle}>Step 1 of 3 • Enter Details</Text>
        <View style={styles.stepBar}>
          <View style={[styles.stepSeg, styles.stepActive]} />
          <View style={styles.stepSeg} />
          <View style={styles.stepSeg} />
        </View>
      </View>

      <StatusBanner type="error" message={serverError} />

            <Text style={styles.label}>Full Name</Text>
            <View style={[styles.inputBox, nameError ? styles.inputErrorBorder : null]}>
              <User size={18} color={COLORS.primaryBrown} />
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={(val) => {
                  setName(val);
                  setNameError(validateFullName(val));
                  setServerError('');
                }}
                placeholder="e.g. Simran Sharma"
                placeholderTextColor={COLORS.secondaryText}
              />
            </View>
            {nameError ? <Text style={styles.fieldError}>{nameError}</Text> : null}

            <Text style={[styles.label, styles.mt]}>Email Address</Text>
            <View style={[styles.inputBox, emailError ? styles.inputErrorBorder : null]}>
              <Mail size={18} color={COLORS.primaryBrown} />
              <TextInput
                style={styles.input}
                value={email}
                onChangeText={(val) => {
                  setEmail(val);
                  setEmailError(validateEmail(val));
                  setServerError('');
                }}
                placeholder="you@example.com"
                placeholderTextColor={COLORS.secondaryText}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>
            {emailError ? <Text style={styles.fieldError}>{emailError}</Text> : null}

            <Text style={[styles.label, styles.mt]}>Mobile Number</Text>
            <View style={[styles.inputBox, mobileError ? styles.inputErrorBorder : null]}>
              <Smartphone size={18} color={COLORS.primaryBrown} />
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                style={styles.input}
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

            <PrimaryButton
              title="Continue & Verify Email  →"
              onPress={handleContinue}
              loading={loading}
              disabled={!canSubmit}
              style={styles.submitBtn}
            />
          </View>
  );

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        {isWide ? (
          <View style={[styles.wideRoot, { minHeight: height }]}>
            {renderBrandPanel()}
            <ScrollView
              contentContainerStyle={styles.wideRightScroll}
              keyboardShouldPersistTaps="handled"
            >
              <View style={styles.cardWrapWide}>{renderCard()}</View>
            </ScrollView>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            {renderBrandPanel()}
            <View style={styles.cardWrapMobile}>{renderCard()}</View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  wideRoot: { flex: 1, flexDirection: 'row', backgroundColor: COLORS.background },
  wideRightScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  cardWrapWide: { width: '100%', maxWidth: 420 },
  scroll: { flexGrow: 1, backgroundColor: COLORS.background, paddingBottom: 32 },
  cardWrapMobile: { paddingHorizontal: 18, marginTop: -22 },
  brandPanel: {
    backgroundColor: COLORS.primaryBrown,
    overflow: 'hidden',
    position: 'relative',
  },
  brandPanelWide: {
    width: '44%',
    padding: 36,
    justifyContent: 'space-between',
  },
  brandPanelMobile: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 42,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  glowOrbTop: {
    position: 'absolute',
    top: -60,
    right: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: COLORS.secondaryBrown,
    opacity: 0.25,
  },
  brandCenterWide: { maxWidth: 420, gap: 14 },
  brandCenterMobile: { marginTop: 20, gap: 10 },
  heroPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  heroPillText: { color: '#F5EFE8', fontSize: 12, fontWeight: '600' },
  heroTitle: { color: '#FFFFFF', fontSize: 22, lineHeight: 28, fontWeight: '800' },
  heroTitleWide: { fontSize: 32, lineHeight: 38 },
  heroSubtitle: { color: '#EBE3DA', fontSize: 13.5, lineHeight: 20 },
  topAuthSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 18,
  },
  topAuthPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topAuthPillActive: { backgroundColor: COLORS.oliveGreen },
  topAuthText: { fontSize: 13.5, fontWeight: '600', color: COLORS.secondaryText },
  topAuthTextActive: { color: COLORS.primaryText, fontWeight: '700' },
  header: { marginBottom: 16 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  subtitle: { fontSize: 12.5, color: COLORS.secondaryText, marginTop: 4, fontWeight: '600' },
  stepBar: { flexDirection: 'row', gap: 6, marginTop: 12 },
  stepSeg: { flex: 1, height: 5, borderRadius: 3, backgroundColor: COLORS.border },
  stepActive: { backgroundColor: COLORS.oliveGreen },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    shadowColor: '#343126',
    shadowOpacity: 0.06,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  mt: { marginTop: 12 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.inputBg,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 50,
  },
  inputErrorBorder: { borderColor: COLORS.danger },
  prefix: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingRight: 8,
  },
  input: { flex: 1, fontSize: 14, color: COLORS.primaryText, fontWeight: '600' },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: 4 },
  submitBtn: { marginTop: 20 },
});
