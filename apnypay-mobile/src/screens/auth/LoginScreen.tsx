import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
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
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  Smartphone,
} from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { ApnyPayLogo } from '../../components/ApnyPayLogo';
import { GoogleSignInButton } from '../../components/GoogleSignInButton';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AuthStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import {
  sanitizeDigits,
  validateEmail,
  validateIndianMobile,
  validateMpin,
} from '../../utils/validation';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;
type LoginTab = 'email_otp' | 'mpin';

export const LoginScreen: React.FC<Props> = ({ navigation, route }) => {
  const { loginWithMpin, loginWithGoogle } = useAuth();
  const { width, height } = useWindowDimensions();
  const isWide = width >= 860;

  const [tab, setTab] = useState<LoginTab>('email_otp');
  const [email, setEmail] = useState(route.params?.prefilledEmail || '');
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [showMpin, setShowMpin] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);

  const [emailError, setEmailError] = useState('');
  const [mobileError, setMobileError] = useState('');
  const [mpinError, setMpinError] = useState('');
  const [serverError, setServerError] = useState('');
  const [infoMessage, setInfoMessage] = useState(route.params?.infoMessage || '');
  const [loading, setLoading] = useState(false);

  const cardAnim = useRef(new Animated.Value(0)).current;
  const formFadeAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.timing(cardAnim, {
      toValue: 1,
      duration: 380,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [cardAnim]);

  useEffect(() => {
    if (route.params?.prefilledEmail) {
      setEmail(route.params.prefilledEmail);
    }
    if (route.params?.infoMessage) {
      setInfoMessage(route.params.infoMessage);
    }
  }, [route.params?.prefilledEmail, route.params?.infoMessage]);

  const switchMethod = (nextTab: LoginTab) => {
    if (nextTab === tab) return;
    setServerError('');
    formFadeAnim.setValue(0.45);
    setTab(nextTab);
    Animated.timing(formFadeAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  };

  const handleSendEmailOtp = async () => {
    setServerError('');
    setInfoMessage('');
    const err = validateEmail(email);
    setEmailError(err);
    if (err) return;

    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const res = await authApi.sendOtp({
        email: normalizedEmail,
        purpose: 'LOGIN',
      });
      navigation.navigate('OtpVerify', {
        email: normalizedEmail,
        purpose: 'LOGIN',
        providerMode: res.data?.providerMode,
        cooldownSeconds: res.data?.cooldownSeconds || 60,
      });
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Unable to send login OTP email.'));
    } finally {
      setLoading(false);
    }
  };

  const handleMpinLogin = async () => {
    setServerError('');
    setInfoMessage('');
    const mErr = validateIndianMobile(mobile);
    const pErr = validateMpin(mpin);
    setMobileError(mErr);
    setMpinError(pErr);
    if (mErr || pErr) return;

    setLoading(true);
    try {
      await loginWithMpin(mobile.trim(), mpin.trim());
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Invalid Mobile Number or MPIN.'));
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleIdToken = useCallback(
    async (idToken: string) => {
      setServerError('');
      setInfoMessage('');
      setLoading(true);
      try {
        const res = await loginWithGoogle(idToken);
        if (res.requiresMpinSetup) {
          if (!res.setupToken || !res.email) {
            setServerError('Google sign-in verified, but setup token was missing.');
            return;
          }
          navigation.navigate('MpinSetup', {
            email: res.email,
            mobileNumber: res.mobileNumber,
            fullName: res.fullName,
            setupToken: res.setupToken,
            mode: 'GOOGLE_SETUP',
          });
        }
      } catch (errObj) {
        setServerError(extractApiErrorMessage(errObj, 'Unable to sign in with Google.'));
      } finally {
        setLoading(false);
      }
    },
    [loginWithGoogle, navigation]
  );

  const handleGoogleCancel = useCallback(() => {
    setInfoMessage('Google sign-in was cancelled.');
  }, []);

  const handleGoogleError = useCallback((msg: string) => {
    setServerError(msg);
  }, []);

  const handleForgotMpin = async () => {
    setServerError('');
    setInfoMessage('');
    const err = validateEmail(email);
    if (err) {
      switchMethod('email_otp');
      setEmailError('Enter your registered email address first to reset MPIN.');
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const res = await authApi.sendOtp({
        email: normalizedEmail,
        purpose: 'RESET_MPIN',
      });
      navigation.navigate('OtpVerify', {
        email: normalizedEmail,
        purpose: 'RESET_MPIN',
        providerMode: res.data?.providerMode,
        cooldownSeconds: res.data?.cooldownSeconds || 60,
      });
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Unable to send MPIN reset OTP.'));
    } finally {
      setLoading(false);
    }
  };

  const isEmailValid = email.trim().length > 0 && !validateEmail(email);
  const isMobileValid = mobile.length === 10 && !validateIndianMobile(mobile);
  const isMpinReady = isMobileValid && mpin.length === 4 && !validateMpin(mpin);

  const cardTranslateY = cardAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [14, 0],
  });

  const renderBrandPanel = () => (
    <View style={[styles.brandPanel, isWide ? styles.brandPanelWide : styles.brandPanelMobile]}>
      <View style={styles.glowOrbTop} />
      <View style={styles.glowOrbBottom} />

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
          Sign in seamlessly using your registered email address or your 4-digit security MPIN.
        </Text>

        {isWide ? (
          <View style={styles.featureGrid}>
            <View style={styles.featureBox}>
              <Text style={styles.featureTitleAccent}>Email OTP Security</Text>
              <Text style={styles.featureDesc}>
                5-min expiry, 60s resend cooldown & verification attempt limits.
              </Text>
            </View>
            <View style={styles.featureBox}>
              <Text style={styles.featureTitleLight}>Protected Access</Text>
              <Text style={styles.featureDesc}>
                Instant 4-digit MPIN sign-in for quick everyday payments.
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {isWide ? <View /> : null}
    </View>
  );

  const renderAuthCard = () => (
    <Animated.View
      style={[
        styles.card,
        {
          opacity: cardAnim,
          transform: [{ translateY: cardTranslateY }],
        },
      ]}
    >
      {/* Top Sign In | Sign Up Segmented Switcher */}
      <View style={styles.topAuthSwitch}>
        <View style={[styles.topAuthPill, styles.topAuthPillActive]}>
          <Text style={[styles.topAuthText, styles.topAuthTextActive]}>Sign In</Text>
        </View>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => navigation.navigate('Register')}
          style={styles.topAuthPill}
        >
          <Text style={styles.topAuthText}>Sign Up</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.cardHeading}>Welcome back</Text>
      <Text style={styles.cardSubheading}>
        Sign in with your registered email OTP or 4-digit security MPIN
      </Text>

      <StatusBanner type="error" message={serverError} />
      <StatusBanner type="success" message={infoMessage} />

      {/* Method Selector */}
      <View style={styles.methodRow}>
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => switchMethod('email_otp')}
          style={[styles.methodBtn, tab === 'email_otp' && styles.methodBtnActive]}
        >
          <Mail
            size={15}
            color={tab === 'email_otp' ? COLORS.primaryText : COLORS.secondaryText}
          />
          <Text style={[styles.methodText, tab === 'email_otp' && styles.methodTextActive]}>
            Email OTP
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => switchMethod('mpin')}
          style={[styles.methodBtn, tab === 'mpin' && styles.methodBtnActive]}
        >
          <Lock size={15} color={tab === 'mpin' ? COLORS.primaryText : COLORS.secondaryText} />
          <Text style={[styles.methodText, tab === 'mpin' && styles.methodTextActive]}>
            4-Digit MPIN
          </Text>
        </TouchableOpacity>
      </View>

      <Animated.View style={{ opacity: formFadeAnim }}>
        {tab === 'email_otp' ? (
          <View style={styles.formSection}>
            <Text style={styles.label}>Registered Email Address</Text>
            <View
              style={[
                styles.inputBox,
                focusedField === 'email' && styles.inputFocusedBorder,
                emailError ? styles.inputErrorBorder : null,
              ]}
            >
              <Mail
                size={18}
                color={focusedField === 'email' ? COLORS.primaryBrown : COLORS.secondaryText}
              />
              <TextInput
                style={styles.input}
                value={email}
                onFocus={() => setFocusedField('email')}
                onBlur={() => setFocusedField(null)}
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
                returnKeyType="done"
                onSubmitEditing={handleSendEmailOtp}
              />
              {isEmailValid ? <CheckCircle2 size={17} color={COLORS.primaryBrown} /> : null}
            </View>
            {emailError ? <Text style={styles.fieldError}>{emailError}</Text> : null}

            <PrimaryButton
              title="Continue with Email OTP  →"
              onPress={handleSendEmailOtp}
              loading={loading}
              disabled={!isEmailValid}
              style={styles.submitBtn}
            />

            <View style={styles.orRow}>
              <View style={styles.orLine} />
              <Text style={styles.orText}>or</Text>
              <View style={styles.orLine} />
            </View>

            <GoogleSignInButton
              disabled={loading}
              onIdToken={handleGoogleIdToken}
              onCancel={handleGoogleCancel}
              onError={handleGoogleError}
            />
          </View>
        ) : (
          <View style={styles.formSection}>
            <Text style={styles.label}>Mobile Number</Text>
            <View
              style={[
                styles.inputBox,
                focusedField === 'mobile' && styles.inputFocusedBorder,
                mobileError ? styles.inputErrorBorder : null,
              ]}
            >
              <Smartphone
                size={18}
                color={focusedField === 'mobile' ? COLORS.primaryBrown : COLORS.secondaryText}
              />
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                style={styles.input}
                value={mobile}
                onFocus={() => setFocusedField('mobile')}
                onBlur={() => setFocusedField(null)}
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
              {isMobileValid ? <CheckCircle2 size={17} color={COLORS.primaryBrown} /> : null}
            </View>
            {mobileError ? <Text style={styles.fieldError}>{mobileError}</Text> : null}

            <View style={styles.mpinHeader}>
              <Text style={styles.label}>4-Digit MPIN</Text>
              <TouchableOpacity onPress={handleForgotMpin} disabled={loading}>
                <Text style={styles.linkText}>Forgot / Reset MPIN?</Text>
              </TouchableOpacity>
            </View>
            <View
              style={[
                styles.inputBox,
                focusedField === 'mpin' && styles.inputFocusedBorder,
                mpinError ? styles.inputErrorBorder : null,
              ]}
            >
              <Lock
                size={18}
                color={focusedField === 'mpin' ? COLORS.primaryBrown : COLORS.secondaryText}
              />
              <TextInput
                style={[styles.input, !showMpin && styles.mpinInput]}
                value={mpin}
                onFocus={() => setFocusedField('mpin')}
                onBlur={() => setFocusedField(null)}
                onChangeText={(val) => {
                  const cleaned = sanitizeDigits(val, 4);
                  setMpin(cleaned);
                  setMpinError(validateMpin(cleaned));
                  setServerError('');
                }}
                placeholder="• • • •"
                placeholderTextColor={COLORS.secondaryText}
                keyboardType="number-pad"
                secureTextEntry={!showMpin}
                maxLength={4}
                returnKeyType="done"
                onSubmitEditing={handleMpinLogin}
              />
              <TouchableOpacity
                onPress={() => setShowMpin((prev) => !prev)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                {showMpin ? (
                  <EyeOff size={18} color={COLORS.secondaryText} />
                ) : (
                  <Eye size={18} color={COLORS.secondaryText} />
                )}
              </TouchableOpacity>
            </View>
            {mpinError ? <Text style={styles.fieldError}>{mpinError}</Text> : null}

            <PrimaryButton
              title="Sign In Securely  →"
              onPress={handleMpinLogin}
              loading={loading}
              disabled={!isMpinReady}
              style={styles.submitBtn}
            />
          </View>
        )}
      </Animated.View>
    </Animated.View>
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
              <View style={styles.cardWrapWide}>{renderAuthCard()}</View>
            </ScrollView>
          </View>
        ) : (
          <ScrollView contentContainerStyle={styles.mobileScroll} keyboardShouldPersistTaps="handled">
            {renderBrandPanel()}
            <View style={styles.cardWrapMobile}>{renderAuthCard()}</View>
          </ScrollView>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  wideRoot: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: COLORS.background,
  },
  wideRightScroll: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 32,
  },
  cardWrapWide: {
    width: '100%',
    maxWidth: 420,
  },
  mobileScroll: {
    flexGrow: 1,
    backgroundColor: COLORS.background,
    paddingBottom: 32,
  },
  cardWrapMobile: {
    paddingHorizontal: 18,
    marginTop: -22,
  },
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
  glowOrbBottom: {
    position: 'absolute',
    bottom: -70,
    left: -50,
    width: 200,
    height: 200,
    borderRadius: 100,
    backgroundColor: COLORS.oliveGreen,
    opacity: 0.12,
  },
  brandCenterWide: {
    maxWidth: 420,
    gap: 14,
  },
  brandCenterMobile: {
    marginTop: 22,
    gap: 10,
  },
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
  heroPillText: {
    color: '#F5EFE8',
    fontSize: 12,
    fontWeight: '600',
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    lineHeight: 29,
    fontWeight: '800',
  },
  heroTitleWide: {
    fontSize: 32,
    lineHeight: 38,
  },
  heroSubtitle: {
    color: '#EBE3DA',
    fontSize: 13.5,
    lineHeight: 20,
  },
  featureGrid: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  featureBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
    borderRadius: RADIUS.md,
    padding: 14,
    gap: 5,
  },
  featureTitleAccent: {
    color: COLORS.oliveGreen,
    fontSize: 12.5,
    fontWeight: '700',
  },
  featureTitleLight: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  featureDesc: {
    color: '#E6DDD3',
    fontSize: 11.5,
    lineHeight: 16.5,
  },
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
  topAuthSwitch: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: 12,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 20,
  },
  topAuthPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topAuthPillActive: {
    backgroundColor: COLORS.oliveGreen,
  },
  topAuthText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: COLORS.secondaryText,
  },
  topAuthTextActive: {
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  cardHeading: {
    fontSize: 22,
    fontWeight: '800',
    color: COLORS.primaryText,
  },
  cardSubheading: {
    fontSize: 12.5,
    color: COLORS.secondaryText,
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 18,
  },
  methodRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 18,
  },
  methodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  methodBtnActive: {
    backgroundColor: COLORS.lightSage,
    borderColor: COLORS.oliveGreen,
  },
  methodText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.secondaryText,
  },
  methodTextActive: {
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  formSection: { gap: 10 },
  label: { fontSize: 12.5, fontWeight: '700', color: COLORS.primaryText, marginBottom: 2 },
  mpinHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  linkText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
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
  inputFocusedBorder: {
    borderColor: COLORS.primaryBrown,
    borderWidth: 1.5,
    backgroundColor: '#FFFFFF',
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
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  mpinInput: {
    letterSpacing: 8,
    fontSize: 18,
  },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: -2 },
  submitBtn: { marginTop: 8 },
  orRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginVertical: 4,
  },
  orLine: {
    flex: 1,
    height: 1,
    backgroundColor: COLORS.border,
  },
  orText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.secondaryText,
  },
});
