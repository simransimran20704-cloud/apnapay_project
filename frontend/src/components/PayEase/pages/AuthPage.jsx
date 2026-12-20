import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Lock,
  User,
  UserPlus,
  Mail,
  Search,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Sun,
  Moon,
  KeyRound,
  RefreshCw,
  Smartphone,
  Headphones,
  X,
} from 'lucide-react';
import heroShowcaseImg from '../../../assets/apnypay-hero-showcase.jpg';
import { useAuth } from '../../../context/AuthContext';
import { useApp } from '../../../context/AppContext';
import { authApi } from '../../../api/auth';
import { customerApi } from '../../../api/customer';
import {
  sanitizeMobile,
  sanitizeOtp,
  sanitizeMpin,
  validateMobile,
  validateOtp,
  validateFullName,
  validateEmail,
  validateMpin,
} from '../../../utils/validation';

const extractAuthErrorMessage = (apiErr, fallback) => {
  const serverMessage = apiErr?.response?.data?.message;
  if (serverMessage) return serverMessage;
  const status = apiErr?.response?.status;
  if (status === 502 || status === 503 || status === 504 || !apiErr?.response) {
    return 'Authentication server is currently unreachable. Please check that the backend service is running and reachable, then try again.';
  }
  return apiErr?.message || fallback;
};

export const AuthPage = () => {
  const { loginUser, loginWithEmailOtp, loginWithGoogle } = useAuth();
  const { theme, toggleTheme } = useApp();

  // mode: 'login' | 'signup' | 'reset' | 'google_setup'
  const [mode, setMode] = useState(() => {
    if (typeof window !== 'undefined' && window.location.hash === '#/signup') {
      return 'signup';
    }
    return 'login';
  });

  // loginMethod: 'email_otp' | 'mpin'
  const [loginMethod, setLoginMethod] = useState('email_otp');
  const [loginStep, setLoginStep] = useState(1); // 1: email/mpin | 2: email otp verify
  const [signupStep, setSignupStep] = useState(1); // 1: details | 2: email otp | 3: set mpin | 4: done
  const [resetStep, setResetStep] = useState(1); // 1: email | 2: email otp | 3: new mpin

  // Form values
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [mpin, setMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [otp, setOtp] = useState('');

  const [touched, setTouched] = useState({});
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  // Active OTP session & resend timer (never stores raw OTP!)
  const [otpSession, setOtpSession] = useState(null); // { email, mobileNumber, fullName, purpose, providerMode }
  const [otpSetupToken, setOtpSetupToken] = useState(null);
  const otpSessionRef = useRef(null);
  const googleOverlayRef = useRef(null);
  const googleCallbackRef = useRef(null);
  const [resendSeconds, setResendSeconds] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [showGoogleSetup, setShowGoogleSetup] = useState(false);
  const [googleClientId, setGoogleClientId] = useState(() =>
    (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim()
  );
  const [googleScriptReady, setGoogleScriptReady] = useState(false);
  const [cardGlow, setCardGlow] = useState({ x: 50, y: 20, active: false });

  const activateOtpSession = (session, cooldown = 60) => {
    otpSessionRef.current = session;
    setOtpSession(session);
    setResendSeconds(cooldown);
    if (typeof window !== 'undefined') window.location.hash = '#/otp-verify';
  };

  const clearOtpSession = (targetHash) => {
    otpSessionRef.current = null;
    setOtpSession(null);
    setResendSeconds(0);
    if (typeof window !== 'undefined' && targetHash) window.location.hash = targetHash;
  };

  // Sync URL hash and guard direct access to #/otp-verify
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const onHashChange = () => {
      const hash = window.location.hash;
      if (hash === '#/otp-verify' && !otpSessionRef.current) {
        window.location.hash = '#/login';
        setMode('login');
        setLoginStep(1);
        setSignupStep(1);
      } else if (hash === '#/signup') {
        setMode('signup');
      } else if (hash === '#/login') {
        setMode('login');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    if (window.location.hash === '#/otp-verify' && !otpSessionRef.current) {
      window.location.hash = '#/login';
    }
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // 60-second resend countdown
  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setLoginStep(1);
    setSignupStep(1);
    setResetStep(1);
    setOtp('');
    setMpin('');
    setConfirmMpin('');
    setTouched({});
    setFieldErrors({});
    setServerError('');
    setInfoMessage('');
    setShowGoogleSetup(false);
    setOtpSetupToken(null);
    clearOtpSession(nextMode === 'signup' ? '#/signup' : '#/login');
  };

  const handleEmailChange = (val) => {
    setEmail(val);
    setTouched((t) => ({ ...t, email: true }));
    setFieldErrors((e) => ({ ...e, email: validateEmail(val) }));
    setServerError('');
  };

  const handleMobileChange = (val) => {
    const cleaned = sanitizeMobile(val);
    setMobile(cleaned);
    setTouched((t) => ({ ...t, mobile: true }));
    setFieldErrors((e) => ({ ...e, mobile: validateMobile(cleaned) }));
    setServerError('');
  };

  const handleOtpChange = (val) => {
    const cleaned = sanitizeOtp(val);
    setOtp(cleaned);
    setTouched((t) => ({ ...t, otp: true }));
    setFieldErrors((e) => ({
      ...e,
      otp: cleaned
        ? cleaned.length < 6
          ? 'Please enter all 6 digits of the OTP.'
          : ''
        : 'Please enter the OTP.',
    }));
    setServerError('');
  };

  const isEmailValid = !validateEmail(email);
  const isMobileValid = !validateMobile(mobile);

  // --- LOGIN: SEND EMAIL OTP ---
  const handleSendLoginEmailOtp = async (e) => {
    e.preventDefault();
    setServerError('');
    setInfoMessage('');
    setTouched((t) => ({ ...t, email: true }));
    const err = validateEmail(email);
    if (err) {
      setFieldErrors((f) => ({ ...f, email: err }));
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const res = await authApi.sendOtp({ email: normalizedEmail, purpose: 'LOGIN' });
      setOtp('');
      setLoginStep(2);
      activateOtpSession(
        {
          email: normalizedEmail,
          purpose: 'LOGIN',
          providerMode: res?.data?.providerMode || 'MOCK_DEV',
        },
        res?.data?.cooldownSeconds || 60
      );
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Unable to send OTP email. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIN: VERIFY EMAIL OTP -> DASHBOARD ---
  const handleVerifyLoginOtp = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!otpSession || !otpSession.email) {
      switchMode('login');
      return;
    }
    const otpErr = validateOtp(otp);
    if (otpErr) {
      setFieldErrors((f) => ({ ...f, otp: otpErr }));
      return;
    }

    setLoading(true);
    try {
      await loginWithEmailOtp(otpSession.email, otp);
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Invalid OTP. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  // --- LOGIN: 4-DIGIT MPIN (PRESERVED) ---
  const handleMpinLogin = async (e) => {
    e.preventDefault();
    setServerError('');
    const mErr = validateMobile(mobile);
    const pErr = validateMpin(mpin);
    setTouched({ mobile: true, mpin: true });
    setFieldErrors({ mobile: mErr, mpin: pErr });
    if (mErr || pErr) return;

    setLoading(true);
    try {
      await loginUser(mobile, mpin);
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Invalid mobile number or MPIN.')
      );
    } finally {
      setLoading(false);
    }
  };

  // --- GOOGLE OAUTH ID TOKEN LOGIN ---
  const loadGoogleIdentityScript = () =>
    new Promise((resolve, reject) => {
      if (typeof window === 'undefined') {
        reject(new Error('Browser environment unavailable.'));
        return;
      }
      if (window.google?.accounts?.id) {
        resolve(window.google);
        return;
      }
      const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
      if (existing) {
        existing.addEventListener('load', () => resolve(window.google), { once: true });
        existing.addEventListener(
          'error',
          () => reject(new Error('Unable to load Google Sign-In script.')),
          { once: true }
        );
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(window.google);
      script.onerror = () => reject(new Error('Unable to load Google Sign-In script. Please check internet connection.'));
      document.head.appendChild(script);
    });

  const handleGoogleIdToken = async (idToken) => {
    setServerError('');
    setInfoMessage('');
    setShowGoogleSetup(false);
    if (!idToken) {
      setGoogleLoading(false);
      setServerError('Google sign-in did not return an ID token.');
      return;
    }
    setGoogleLoading(true);
    try {
      const result = await loginWithGoogle(idToken);
      if (result?.requiresMpinSetup) {
        setEmail(result.email || '');
        setName(result.fullName || '');
        setMobile(result.mobileNumber || '');
        setMpin('');
        setConfirmMpin('');
        setOtpSetupToken(result.setupToken || null);
        setTouched({});
        setFieldErrors({});
        setMode('google_setup');
        setInfoMessage(
          `Google account (${result.email}) verified! Link your 10-digit mobile number and set a 4-digit MPIN to continue.`
        );
      }
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Google sign-in failed. Please try again.')
      );
    } finally {
      setGoogleLoading(false);
    }
  };

  googleCallbackRef.current = handleGoogleIdToken;

  // Pre-load Google Client ID & GSI SDK so clicking "Continue with Google" hits Google's real popup synchronously
  useEffect(() => {
    let active = true;
    (async () => {
      let resolvedId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
      if (!resolvedId) {
        try {
          const cfgRes = await authApi.getGoogleConfig();
          resolvedId = (cfgRes?.data?.webClientId || '').trim();
        } catch {
          // Ignore transient config lookup error until user clicks
        }
      }
      if (!active || !resolvedId) return;
      setGoogleClientId(resolvedId);
      try {
        const googleObj = await loadGoogleIdentityScript();
        if (active && googleObj?.accounts?.id) {
          setGoogleScriptReady(true);
        }
      } catch {
        // Fallback error handled if user clicks
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Render Google's official GSI button cleanly as a synchronous click overlay whenever visible & configured
  useEffect(() => {
    if (
      !googleClientId ||
      !googleScriptReady ||
      mode !== 'login' ||
      loginMethod !== 'email_otp' ||
      loginStep !== 1 ||
      !googleOverlayRef.current ||
      !window.google?.accounts?.id
    ) {
      return;
    }

    try {
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (resp) => {
          googleCallbackRef.current?.(resp?.credential);
        },
        cancel_on_tap_outside: true,
        ux_mode: 'popup',
      });

      const container = googleOverlayRef.current;
      container.innerHTML = '';
      const targetWidth = Math.max(168, Math.round(container.clientWidth || 172));
      window.google.accounts.id.renderButton(container, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        width: targetWidth,
      });
    } catch {
      // Fallback handled on click
    }
  }, [googleClientId, googleScriptReady, mode, loginMethod, loginStep]);

  const handleContinueWithGoogle = async () => {
    if (loading || googleLoading) return;
    setServerError('');
    setInfoMessage('');

    let webClientId = googleClientId || (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
    if (!webClientId) {
      setGoogleLoading(true);
      try {
        const cfgRes = await authApi.getGoogleConfig();
        webClientId = (cfgRes?.data?.webClientId || '').trim();
        if (webClientId) {
          setGoogleClientId(webClientId);
        }
      } catch {
        // Handled cleanly below
      } finally {
        setGoogleLoading(false);
      }
    }

    if (!webClientId) {
      setShowGoogleSetup(true);
      setServerError(
        'Google OAuth Web Client ID is not configured yet. Set VITE_GOOGLE_CLIENT_ID in frontend/.env and GOOGLE_WEB_CLIENT_ID in auth-service/.env.'
      );
      return;
    }

    try {
      const googleObj = await loadGoogleIdentityScript();
      if (!googleObj?.accounts?.id) {
        throw new Error('Google Sign-In library failed to initialize.');
      }
      setGoogleScriptReady(true);
      googleObj.accounts.id.initialize({
        client_id: webClientId,
        callback: (resp) => {
          googleCallbackRef.current?.(resp?.credential);
        },
        cancel_on_tap_outside: true,
        ux_mode: 'popup',
      });
      googleObj.accounts.id.prompt((notification) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          setInfoMessage('Click Continue with Google once more to open the Google account popup.');
        }
      });
    } catch (errObj) {
      setServerError(errObj?.message || 'Unable to start Google Sign-In.');
    }
  };

  const handleCompleteGoogleSetup = async (e) => {
    e.preventDefault();
    setServerError('');
    setInfoMessage('');

    const mErr = validateMobile(mobile);
    const pErr = validateMpin(mpin);
    const cErr = mpin !== confirmMpin ? 'MPIN and Confirm MPIN do not match.' : '';
    setTouched({ mobile: true, mpin: true, confirmMpin: true });
    setFieldErrors({ mobile: mErr, mpin: pErr, confirmMpin: cErr });
    if (mErr || pErr || cErr) return;

    const cleanEmail = email.trim().toLowerCase();
    const cleanName = (name || 'ApnyPay Member').trim();

    setLoading(true);
    try {
      try {
        await customerApi.register({
          name: cleanName,
          mobile,
          email: cleanEmail,
        });
      } catch (regErr) {
        const regMsg = regErr?.response?.data?.message || '';
        if (regMsg.toLowerCase().includes('mobile') && !regMsg.toLowerCase().includes('email')) {
          setFieldErrors((f) => ({ ...f, mobile: regMsg }));
          setLoading(false);
          return;
        }
      }

      await authApi.setMpin(mobile, mpin, confirmMpin, cleanEmail, cleanName, otpSetupToken);
      setOtpSetupToken(null);
      await loginUser(mobile, mpin);
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Unable to complete account setup.')
      );
    } finally {
      setLoading(false);
    }
  };

  // --- SIGNUP STEP 1: VALIDATE USER DETAILS + CHECK REGISTERED + SEND EMAIL OTP ---
  const handleSignupDetailsSubmit = async (e) => {
    e.preventDefault();
    setServerError('');
    setInfoMessage('');

    const nErr = validateFullName(name);
    const emErr = validateEmail(email);
    const mErr = validateMobile(mobile);
    setTouched({ name: true, email: true, mobile: true });
    setFieldErrors({ name: nErr, email: emErr, mobile: mErr });
    if (nErr || emErr || mErr) return;

    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const checkRes = await authApi.checkAccount({ email: normalizedEmail, mobileNumber: mobile });
      if (checkRes?.data?.emailRegistered && checkRes?.data?.hasMpin) {
        setFieldErrors((f) => ({ ...f, email: 'This email address is already registered.' }));
        setLoading(false);
        return;
      }
      if (checkRes?.data?.mobileRegistered && checkRes?.data?.hasMpin) {
        setFieldErrors((f) => ({ ...f, mobile: 'This mobile number is already registered.' }));
        setLoading(false);
        return;
      }

      const otpRes = await authApi.sendOtp({
        email: normalizedEmail,
        mobileNumber: mobile,
        fullName: name.trim(),
        purpose: 'SIGNUP',
      });
      setOtp('');
      setSignupStep(2);
      activateOtpSession(
        {
          email: normalizedEmail,
          mobileNumber: mobile,
          fullName: name.trim(),
          purpose: 'SIGNUP',
          providerMode: otpRes?.data?.providerMode || 'MOCK_DEV',
        },
        otpRes?.data?.cooldownSeconds || 60
      );
    } catch (apiErr) {
      const msg = extractAuthErrorMessage(apiErr, 'Unable to send OTP email. Please try again.');
      const status = apiErr?.response?.status;
      const isFieldConflict = status === 400 || status === 409;
      if (isFieldConflict && msg.toLowerCase().includes('email')) {
        setFieldErrors((f) => ({ ...f, email: msg }));
      } else if (isFieldConflict && msg.toLowerCase().includes('mobile')) {
        setFieldErrors((f) => ({ ...f, mobile: msg }));
      } else {
        setServerError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  // --- SIGNUP STEP 2: VERIFY EMAIL OTP -> STEP 3 MPIN ---
  const handleSignupVerifyOtp = async (e) => {
    e.preventDefault();
    setServerError('');
    if (!otpSession || !otpSession.email) {
      setSignupStep(1);
      return;
    }
    const otpErr = validateOtp(otp);
    if (otpErr) {
      setFieldErrors((f) => ({ ...f, otp: otpErr }));
      return;
    }

    setLoading(true);
    try {
      const res = await authApi.verifyOtp({
        email: otpSession.email,
        mobileNumber: mobile,
        fullName: name.trim(),
        otp,
        purpose: 'SIGNUP',
      });
      if (res?.status !== 'SUCCESS') {
        throw new Error(res?.message || 'Invalid OTP. Please try again.');
      }
      setOtpSetupToken(res?.data?.setupToken || res?.data?.token || null);
      setMpin('');
      setConfirmMpin('');
      setSignupStep(3);
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Invalid OTP. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  // --- SIGNUP STEP 3: SET MPIN -> STEP 4 ACCOUNT CREATED -> LOGIN ---
  const handleSignupSetMpin = async (e) => {
    e.preventDefault();
    setServerError('');
    const pErr = validateMpin(mpin);
    const cErr = mpin !== confirmMpin ? 'MPIN and Confirm MPIN do not match.' : '';
    setTouched({ mpin: true, confirmMpin: true });
    setFieldErrors({ mpin: pErr, confirmMpin: cErr });
    if (pErr || cErr) return;

    setLoading(true);
    try {
      await authApi.setMpin(
        mobile,
        mpin,
        confirmMpin,
        email.trim().toLowerCase(),
        name.trim(),
        otpSetupToken
      );
      // Create customer profile only AFTER email OTP is verified and MPIN setup succeeds (prevents orphan rows)
      try {
        await customerApi.register({
          name: name.trim(),
          mobile,
          email: email.trim().toLowerCase(),
        });
      } catch {
        // Safe to ignore if profile was already synced or registered concurrently
      }
      setOtpSetupToken(null);
      clearOtpSession('#/signup');
      setSignupStep(4);
    } catch (apiErr) {
      setServerError(extractAuthErrorMessage(apiErr, 'Failed to save MPIN.'));
    } finally {
      setLoading(false);
    }
  };

  // --- RESET MPIN VIA EMAIL OTP ---
  const handleResetSendOtp = async (e) => {
    e.preventDefault();
    setServerError('');
    const err = validateEmail(email);
    setTouched({ email: true });
    setFieldErrors({ email: err });
    if (err) return;

    const normalizedEmail = email.trim().toLowerCase();
    setLoading(true);
    try {
      const res = await authApi.sendOtp({ email: normalizedEmail, purpose: 'RESET_MPIN' });
      setOtp('');
      setResetStep(2);
      activateOtpSession(
        {
          email: normalizedEmail,
          purpose: 'RESET_MPIN',
          providerMode: res?.data?.providerMode || 'MOCK_DEV',
        },
        res?.data?.cooldownSeconds || 60
      );
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Unable to send OTP email. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetVerifyOtp = async (e) => {
    e.preventDefault();
    setServerError('');
    const otpErr = validateOtp(otp);
    if (otpErr) {
      setFieldErrors((f) => ({ ...f, otp: otpErr }));
      return;
    }
    setLoading(true);
    try {
      const res = await authApi.verifyOtp({ email: otpSession.email, otp, purpose: 'RESET_MPIN' });
      if (res?.status !== 'SUCCESS') {
        throw new Error(res?.message || 'Invalid OTP. Please try again.');
      }
      setOtpSetupToken(res?.data?.setupToken || res?.data?.token || null);
      if (res?.data?.mobileNumber) {
        setMobile(res.data.mobileNumber);
      }
      setResetStep(3);
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Invalid OTP. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResetSaveMpin = async (e) => {
    e.preventDefault();
    setServerError('');
    const pErr = validateMpin(mpin);
    const cErr = mpin !== confirmMpin ? 'MPIN and Confirm MPIN do not match.' : '';
    setFieldErrors({ mpin: pErr, confirmMpin: cErr });
    if (pErr || cErr) return;

    setLoading(true);
    try {
      await authApi.setMpin(
        mobile,
        mpin,
        confirmMpin,
        email.trim().toLowerCase(),
        null,
        otpSetupToken
      );
      setOtpSetupToken(null);
      switchMode('login');
      setLoginMethod('mpin');
      setInfoMessage('MPIN reset successfully. Please sign in with your new MPIN.');
    } catch (apiErr) {
      setServerError(extractAuthErrorMessage(apiErr, 'Failed to update MPIN.'));
    } finally {
      setLoading(false);
    }
  };

  // --- SHARED RESEND EMAIL OTP HANDLER ---
  const handleResendOtp = async () => {
    if (resendSeconds > 0 || !otpSession) return;
    setServerError('');
    setInfoMessage('');
    setLoading(true);
    try {
      const res = await authApi.sendOtp({
        email: otpSession.email,
        mobileNumber: otpSession.mobileNumber,
        fullName: otpSession.fullName,
        purpose: otpSession.purpose,
      });
      setResendSeconds(res?.data?.cooldownSeconds || 60);
      setInfoMessage(
        res?.data?.providerMode === 'MOCK_DEV'
          ? `Mock Email (Local Dev): New OTP logged on auth-service console for ${otpSession.email}.`
          : `A new 6-digit OTP has been emailed to ${otpSession.email}.`
      );
    } catch (apiErr) {
      setServerError(
        extractAuthErrorMessage(apiErr, 'Unable to send OTP email. Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  const renderEmailInput = (label = 'Registered Email Address') => (
    <div>
      <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
        {label}
      </label>
      <div className="relative group">
        <Mail className="w-4 h-4 text-[#756052] dark:text-[#B1C77A] absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors" />
        <input
          type="email"
          value={email}
          onChange={(e) => handleEmailChange(e.target.value)}
          onBlur={() => {
            setTouched((t) => ({ ...t, email: true }));
            setFieldErrors((f) => ({ ...f, email: validateEmail(email) }));
          }}
          placeholder="you@example.com"
          className={`w-full pl-10 pr-9 py-2.5 rounded-xl border bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] text-sm transition-all duration-200 focus:outline-none focus:ring-2 ${
            touched.email && fieldErrors.email
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] hover:shadow-xs focus:border-[#B1C77A] focus:ring-[#B1C77A]/30 focus:shadow-md focus:shadow-[#B1C77A]/15'
          }`}
        />
        {isEmailValid && (
          <CheckCircle2 className="w-4 h-4 text-[#6B8236] dark:text-[#B1C77A] absolute right-3 top-1/2 -translate-y-1/2 ap-fade-up" />
        )}
      </div>
      {touched.email && fieldErrors.email && (
        <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {fieldErrors.email}
        </p>
      )}
    </div>
  );

  const renderMobileInput = () => (
    <div>
      <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
        Mobile Number
      </label>
      <div className="relative group">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-[#756052] dark:text-[#B1C77A] pr-2 border-r border-[#E5E0D5] dark:border-[#4D4035]">
          +91
        </span>
        <input
          type="tel"
          inputMode="numeric"
          maxLength={10}
          value={mobile}
          onChange={(e) => handleMobileChange(e.target.value)}
          onBlur={() => {
            setTouched((t) => ({ ...t, mobile: true }));
            setFieldErrors((f) => ({ ...f, mobile: validateMobile(mobile) }));
          }}
          placeholder="10-digit mobile number"
          className={`w-full pl-14 pr-9 py-2.5 rounded-xl border bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] font-mono text-sm transition-all duration-200 focus:outline-none focus:ring-2 ${
            touched.mobile && fieldErrors.mobile
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] hover:shadow-xs focus:border-[#B1C77A] focus:ring-[#B1C77A]/30 focus:shadow-md focus:shadow-[#B1C77A]/15'
          }`}
        />
        {isMobileValid && (
          <CheckCircle2 className="w-4 h-4 text-[#6B8236] dark:text-[#B1C77A] absolute right-3 top-1/2 -translate-y-1/2 ap-fade-up" />
        )}
      </div>
      {touched.mobile && fieldErrors.mobile && (
        <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
          {fieldErrors.mobile}
        </p>
      )}
    </div>
  );

  const renderOtpStep = ({ onSubmit, onBack }) => (
    <form onSubmit={onSubmit} className="space-y-4">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back</span>
      </button>

      <div className="p-3.5 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662]">
        <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
          Email OTP Verification
        </p>
        <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3] mt-0.5">
          Enter the 6-digit code for <strong className="font-mono">{otpSession?.email}</strong> (valid 5 mins)
        </p>
        {otpSession?.providerMode === 'MOCK_DEV' && (
          <p className="mt-2 text-[11px] font-medium text-[#756052] dark:text-[#B1C77A]">
            Local Dev Mode (Mock Email): SMTP is not configured, so OTP was logged on the auth-service server console instead of sending a real email.
          </p>
        )}
      </div>

      <div>
        <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
          6-Digit Email OTP
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          value={otp}
          onChange={(e) => handleOtpChange(e.target.value)}
          placeholder="••••••"
          className={`w-full py-3 text-center text-2xl font-mono tracking-[0.45em] rounded-xl border bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:ring-2 ${
            fieldErrors.otp
              ? 'border-rose-500 focus:border-rose-500 focus:ring-rose-500/20'
              : 'border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] focus:border-[#B1C77A] focus:ring-[#B1C77A]/30'
          }`}
        />
        {fieldErrors.otp && (
          <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
            {fieldErrors.otp}
          </p>
        )}
      </div>

      <div className="flex items-center justify-between text-xs">
        <span className="text-[#82796D] dark:text-[#C8BFB3]">
          {resendSeconds > 0 ? `Resend available in ${resendSeconds}s` : 'Did not receive the email?'}
        </span>
        <button
          type="button"
          onClick={handleResendOtp}
          disabled={resendSeconds > 0 || loading}
          className="inline-flex items-center gap-1 font-bold text-[#756052] dark:text-[#B1C77A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>{resendSeconds > 0 ? `Resend (${resendSeconds}s)` : 'Resend OTP'}</span>
        </button>
      </div>

      <button
        type="submit"
        disabled={loading || otp.length !== 6}
        className="group ap-shine-btn w-full py-3 rounded-2xl bg-gradient-to-r from-[#839E47] via-[#9BB45C] to-[#B6CC7D] hover:brightness-105 hover:-translate-y-0.5 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 active:translate-y-0 active:scale-[0.985] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
      >
        <span>{loading ? 'Verifying OTP...' : 'Verify OTP & Continue'}</span>
        {!loading && <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />}
      </button>
    </form>
  );

  const renderApnyMark = ({ variant = 'dark' }) => {
    const isHero = variant === 'hero';
    return (
      <div className={`group/logo inline-flex items-center ${isHero ? 'gap-3.5' : 'gap-2.5'} select-none`}>
        <div
          className={`${
            isHero
              ? 'w-13 h-13 rounded-2xl bg-gradient-to-br from-[#B8CE80] to-[#98B256] shadow-md'
              : 'w-10 h-10 rounded-xl bg-gradient-to-br from-[#EDF0D1] via-[#E6E8C7] to-[#D6DDA8] ring-1 ring-[#B1C77A]/45 shadow-[0_4px_14px_-2px_rgba(177,199,122,0.5)] group-hover/logo:shadow-[0_8px_22px_-2px_rgba(155,180,91,0.7)] group-hover/logo:-rotate-3 group-hover/logo:scale-105'
          } flex items-center justify-center shrink-0 transition-all duration-300`}
        >
          {/* Stylized A + wallet flap mark matching reference */}
          <svg
            viewBox="0 0 32 32"
            className={isHero ? 'w-7 h-7' : 'w-6 h-6'}
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <path
              d="M14.2 5.5C14.7 4.4 16.3 4.4 16.8 5.5L24.2 22.8C24.6 23.7 23.9 24.7 22.9 24.7H19.4L17.9 20.6H12.9L11.4 24.7H7.9C6.9 24.7 6.2 23.7 6.6 22.8L14.2 5.5ZM13.9 17.2H16.9L15.4 12.6L13.9 17.2Z"
              fill="#2D2820"
            />
            <rect x="18.2" y="13.5" width="7.2" height="5.4" rx="1.6" fill="#2D2820" />
            <circle cx="22.4" cy="16.2" r="1.1" fill={isHero ? '#B1C77A' : '#E6E8C7'} />
          </svg>
        </div>
        <div className="leading-tight">
          <div className="flex items-baseline">
            <span
              className={`${
                isHero
                  ? 'text-[27px] xl:text-[31px] text-white font-black'
                  : 'text-[28px] text-[#2B261E] dark:text-[#F8F7F1] font-extrabold'
              } tracking-tight`}
            >
              Apny
            </span>
            <span
              className={`${
                isHero
                  ? 'text-[27px] xl:text-[31px] text-[#C4DA8A] font-black'
                  : 'text-[28px] text-[#9BB45B] font-extrabold'
              } tracking-tight`}
            >
              Pay
            </span>
          </div>
          {isHero && (
            <p className="text-[12px] font-semibold tracking-wide text-[#F3ECE3]/95 mt-0.5">
              Send • Pay • Earn • Repeat
            </p>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      className="min-h-screen lg:h-screen relative overflow-x-hidden lg:overflow-hidden bg-[#FAF5EC] dark:bg-[#110E0C] flex flex-col lg:flex-row transition-colors duration-300"
      style={{
        backgroundImage:
          theme === 'dark'
            ? 'radial-gradient(circle at 79% 48%, #241E19 0%, #161210 52%, #0E0B0A 100%)'
            : 'radial-gradient(circle at 76% 48%, #FFFFFF 0%, #FAF5EC 55%, #F0E8D9 100%)',
      }}
    >
      {/* ================= EXACT REFERENCE HERO SHOWCASE (DESKTOP) ================= */}
      <div
        className="hidden lg:block ap-hero-glint absolute inset-y-0 left-0 z-0 select-none overflow-hidden"
        style={{ width: 'min(67vw, calc(100vh * 1.103))' }}
      >
        <img
          src={heroShowcaseImg}
          alt="ApnyPay — Modern digital payments, built with warmth and simplicity"
          className={`w-full h-full object-cover object-left transition-all duration-700 ease-out hover:scale-[1.015] ${
            theme === 'dark' ? 'opacity-90 brightness-[0.84] contrast-[1.07]' : 'opacity-100'
          }`}
          style={{
            maskImage: 'linear-gradient(to right, black 90%, transparent 100%)',
            WebkitMaskImage: 'linear-gradient(to right, black 90%, transparent 100%)',
          }}
        />
        {theme === 'dark' && (
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/15 via-transparent to-[#110E0C]" />
        )}
      </div>

      {/* ================= COMPACT MOBILE/TABLET HEADER (< lg) ================= */}
      <div className="lg:hidden bg-gradient-to-br from-[#564337] via-[#725B4B] to-[#987B64] text-white px-6 py-6 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          {renderApnyMark({ variant: 'hero' })}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHelp((v) => !v)}
              className="px-3 py-1.5 rounded-full bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>Help</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-full bg-white/15 text-white cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4 text-[#B1C77A]" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
            Modern digital payments, built with <span className="text-[#C4DA8A]">warmth</span> and{' '}
            <span className="text-[#C4DA8A]">simplicity.</span>
          </h1>
          <p className="text-xs text-[#F4EDE5]/90 mt-2">
            Sign in seamlessly using your registered email address and enjoy a secure, fast and rewarding payment experience.
          </p>
        </div>
      </div>

      {/* ================= RIGHT AUTH PANEL (GLASS CARD + UTILITY PILL) ================= */}
      <div className="relative z-10 w-full lg:w-[40%] lg:ml-auto lg:h-full flex flex-col justify-between px-5 py-4 sm:px-8 lg:px-6 xl:px-8">
        {/* Ambient Blurred Decorative Orbs behind Frosted Glass Auth Card */}
        <div className="pointer-events-none hidden lg:block ap-orb-drift absolute top-10 right-10 w-64 h-64 rounded-full bg-[#B1C77A]/30 dark:bg-[#B1C77A]/16 blur-3xl transition-opacity duration-500" />
        <div className="pointer-events-none hidden lg:block ap-orb-drift-slow absolute bottom-8 left-6 w-60 h-60 rounded-full bg-[#A9876D]/24 dark:bg-[#756052]/22 blur-3xl transition-opacity duration-500" />
        <div className="pointer-events-none hidden lg:block absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-72 h-72 rounded-full bg-[#E6E8C7]/45 dark:bg-[#5E4C3E]/16 blur-3xl" />

        {/* Top-Right Combined Utility Pill (In-flow so card NEVER covers it) */}
        <div className="hidden lg:flex w-full justify-end relative z-20 shrink-0">
          <div className="ap-glass-action inline-flex items-center rounded-full bg-[#F2EFE7]/85 dark:bg-[#26201B]/88 backdrop-blur-xl border border-[#DFD8CA] dark:border-[#4D4035] px-2 py-1 hover:border-[#B1C77A] dark:hover:border-[#B1C77A]/60 hover:-translate-y-0.5 hover:shadow-md transition-all duration-200">
            <button
              type="button"
              onClick={() => setShowHelp((prev) => !prev)}
              className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold text-[#343126] dark:text-[#F8F7F1] hover:bg-white/90 dark:hover:bg-[#362D26] hover:text-[#756052] dark:hover:text-[#B1C77A] transition-all duration-200 cursor-pointer"
            >
              <Headphones className="w-3.5 h-3.5 text-[#5D4B3F] dark:text-[#B1C77A] transition-transform duration-200 group-hover:scale-110" />
              <span>Need Help?</span>
            </button>
            <span className="h-3.5 w-px bg-[#D5CEC0] dark:bg-[#4D4035]" />
            <button
              type="button"
              onClick={toggleTheme}
              className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11.5px] font-semibold text-[#343126] dark:text-[#F8F7F1] hover:bg-white/90 dark:hover:bg-[#362D26] hover:text-[#756052] dark:hover:text-[#B1C77A] transition-all duration-200 cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-[#B1C77A] transition-transform duration-300 group-hover:rotate-45" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-[#5D4B3F] transition-transform duration-300 group-hover:-rotate-12" />
              )}
              <span>{theme === 'dark' ? 'Light Mode' : 'Dark Mode'}</span>
            </button>
          </div>
        </div>

        <div className="my-auto flex flex-col items-center w-full relative z-10 py-2">
          {/* Help Popover Banner */}
          {showHelp && (
            <div className="w-full max-w-[388px] mb-2.5 p-3 rounded-2xl bg-white/90 dark:bg-[#26201B]/95 backdrop-blur-lg border border-[#E5E0D5] dark:border-[#4D4035] shadow-lg text-xs text-[#343126] dark:text-[#F8F7F1] ap-fade-up">
              <div className="flex items-center justify-between mb-1">
                <span className="font-bold">Need help signing in?</span>
                <button
                  type="button"
                  onClick={() => setShowHelp(false)}
                  className="p-0.5 rounded hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3] leading-relaxed">
                Enter your registered email to receive a 6-digit OTP, or tap <strong>Continue with Phone</strong> to sign in with your mobile number and 4-digit MPIN.
              </p>
            </div>
          )}

          {/* Compact Frosted-Glass Auth Card */}
          <div
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const x = ((e.clientX - rect.left) / rect.width) * 100;
              const y = ((e.clientY - rect.top) / rect.height) * 100;
              setCardGlow({ x, y, active: true });
            }}
            onMouseLeave={() => setCardGlow((prev) => ({ ...prev, active: false }))}
            className="ap-auth-glass relative overflow-hidden w-full max-w-[388px] rounded-[24px] bg-[#FFFFFF]/82 dark:bg-[#241E19]/88 backdrop-blur-2xl border border-[#FFFFFF]/95 dark:border-[#514438] dark:ring-1 dark:ring-[#B1C77A]/20 p-5 sm:p-6 hover:-translate-y-1 hover:bg-[#FFFFFF]/92 dark:hover:bg-[#26201B]/95 hover:border-[#B1C77A]/70 dark:hover:border-[#B1C77A]/50 transition-all duration-300 ap-fade-up"
          >
            {/* Interactive Cursor Gloss Spotlight & Top Specular Rim */}
            <div
              className="pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-[#B1C77A]/80 to-transparent opacity-80"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-0 transition-opacity duration-300"
              aria-hidden="true"
              style={{
                opacity: cardGlow.active ? 1 : 0,
                background:
                  theme === 'dark'
                    ? `radial-gradient(240px circle at ${cardGlow.x}% ${cardGlow.y}%, rgba(177, 199, 122, 0.14), transparent 72%)`
                    : `radial-gradient(240px circle at ${cardGlow.x}% ${cardGlow.y}%, rgba(230, 232, 199, 0.52), transparent 72%)`,
              }}
            />

            <div className="relative z-10">
            {/* Centered Card Logo */}
            <div className="flex justify-center mb-2">
              {renderApnyMark({ variant: 'card' })}
            </div>

            {mode === 'login' && (
              <div className="text-center mb-3.5">
                <h2 className="text-[22px] font-extrabold tracking-tight text-[#1E1B16] dark:text-[#F8F7F1]">
                  Welcome Back!
                </h2>
                <p className="text-[12px] text-[#7D7468] dark:text-[#C8BFB3] mt-0.5">
                  Sign in to continue your journey
                </p>
              </div>
            )}

            {mode === 'signup' && (
              <div className="text-center mb-3.5">
                <h2 className="text-[22px] font-extrabold tracking-tight text-[#1E1B16] dark:text-[#F8F7F1]">
                  Create Account
                </h2>
                <p className="text-[12px] text-[#7D7468] dark:text-[#C8BFB3] mt-0.5">
                  {signupStep === 1 && 'Step 1 of 3 • Enter Details'}
                  {signupStep === 2 && 'Step 2 of 3 • Email OTP Verification'}
                  {signupStep === 3 && 'Step 3 of 3 • Set Security MPIN'}
                  {signupStep === 4 && 'Account Created Successfully'}
                </p>
              </div>
            )}

            {mode === 'reset' && (
              <div className="text-center mb-3.5">
                <h2 className="text-[22px] font-extrabold tracking-tight text-[#1E1B16] dark:text-[#F8F7F1]">
                  Reset MPIN
                </h2>
                <p className="text-[12px] text-[#7D7468] dark:text-[#C8BFB3] mt-0.5">
                  Verify your registered email to set a new 4-digit MPIN
                </p>
              </div>
            )}

            {mode === 'google_setup' && (
              <div className="text-center mb-3.5">
                <h2 className="text-[21px] font-extrabold tracking-tight text-[#1E1B16] dark:text-[#F8F7F1]">
                  Complete Wallet Setup
                </h2>
                <p className="text-[12px] text-[#7D7468] dark:text-[#C8BFB3] mt-0.5">
                  Link your mobile number &amp; set a 4-digit MPIN for {email}
                </p>
              </div>
            )}

            {/* Sign In | Sign Up Paired Toggle Pills */}
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#F4F1E8]/95 dark:bg-[#181411] border border-[#E6E0D3] dark:border-[#453A31] shadow-inner mb-4">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 text-xs font-bold flex items-center justify-center gap-1.5 rounded-xl transition-all duration-250 cursor-pointer active:scale-[0.98] ${
                  mode === 'login'
                    ? 'bg-gradient-to-r from-[#829D46] via-[#9BB55E] to-[#B6CC7D] text-white shadow-[0_4px_14px_-2px_rgba(131,158,71,0.5)] hover:brightness-105'
                    : 'text-[#3D352B] dark:text-[#C8BFB3] hover:bg-[#FFFFFF]/70 dark:hover:bg-[#2B231D] hover:text-[#1E1B16] dark:hover:text-white'
                }`}
              >
                <User className="w-3.5 h-3.5" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => switchMode('signup')}
                className={`py-2 text-xs font-bold flex items-center justify-center gap-1.5 rounded-xl transition-all duration-250 cursor-pointer active:scale-[0.98] ${
                  mode === 'signup'
                    ? 'bg-gradient-to-r from-[#829D46] via-[#9BB55E] to-[#B6CC7D] text-white shadow-[0_4px_14px_-2px_rgba(131,158,71,0.5)] hover:brightness-105'
                    : 'text-[#3D352B] dark:text-[#C8BFB3] hover:bg-[#FFFFFF]/70 dark:hover:bg-[#2B231D] hover:text-[#1E1B16] dark:hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Sign Up</span>
              </button>
            </div>

            {serverError && (
              <div className="mb-3 p-2.5 rounded-xl bg-rose-50/95 dark:bg-rose-950/55 backdrop-blur-sm border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-[11px] leading-snug text-rose-700 dark:text-rose-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{serverError}</span>
              </div>
            )}

            {infoMessage && (
              <div className="mb-3 p-2.5 rounded-xl bg-[#E6E8C7]/95 dark:bg-[#3B4229]/90 backdrop-blur-sm border border-[#B1C77A] flex items-start gap-2 text-[11px] leading-snug text-[#343126] dark:text-[#E6E8C7]">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{infoMessage}</span>
              </div>
            )}

            {/* ================= LOGIN FLOW ================= */}
            {mode === 'login' && (
              <>
                {loginStep === 1 && (
                  <div className="space-y-3">
                    {loginMethod === 'email_otp' ? (
                      <form onSubmit={handleSendLoginEmailOtp} className="space-y-3">
                        <div>
                          <label className="flex items-center gap-1.5 text-xs font-bold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
                            <Mail className="w-3.5 h-3.5 text-[#343126] dark:text-[#B1C77A]" />
                            <span>Email Address</span>
                          </label>
                          <div className="relative group/input">
                            <Search className="w-4 h-4 text-[#A49B8F] group-focus-within/input:text-[#7F9A44] dark:group-focus-within/input:text-[#B1C77A] absolute left-3.5 top-1/2 -translate-y-1/2 transition-colors duration-200" />
                            <input
                              type="email"
                              value={email}
                              onChange={(e) => handleEmailChange(e.target.value)}
                              onBlur={() => {
                                setTouched((t) => ({ ...t, email: true }));
                                setFieldErrors((f) => ({ ...f, email: validateEmail(email) }));
                              }}
                              placeholder="Enter your email address"
                              className={`w-full pl-10 pr-9 py-2.5 rounded-xl border bg-[#FFFFFF]/95 dark:bg-[#191512]/90 text-[#343126] dark:text-[#F8F7F1] text-sm placeholder:text-[#A49B8F] dark:placeholder:text-[#8E8377] transition-all duration-200 focus:outline-none focus:ring-2 ${
                                touched.email && fieldErrors.email
                                  ? 'border-rose-500 focus:ring-rose-500/20'
                                  : 'border-[#DFDBD2] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] hover:shadow-xs focus:border-[#99B262] focus:ring-[#B1C77A]/35 focus:shadow-md focus:shadow-[#B1C77A]/15'
                              }`}
                            />
                            {isEmailValid && (
                              <CheckCircle2 className="w-4 h-4 text-[#6B8236] dark:text-[#B1C77A] absolute right-3 top-1/2 -translate-y-1/2" />
                            )}
                          </div>
                          {touched.email && fieldErrors.email && (
                            <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                              {fieldErrors.email}
                            </p>
                          )}
                        </div>

                        <button
                          type="submit"
                          disabled={loading}
                          className="group ap-shine-btn w-full py-3 rounded-full bg-gradient-to-r from-[#829D46] via-[#9CB55E] to-[#BBD083] hover:brightness-105 hover:-translate-y-0.5 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 active:translate-y-0 active:scale-[0.985] disabled:opacity-60 cursor-pointer"
                        >
                          <span>{loading ? 'Sending OTP...' : 'Send OTP'}</span>
                          {!loading && (
                            <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />
                          )}
                        </button>

                        {/* Divider */}
                        <div className="flex items-center gap-3 py-0.5">
                          <div className="flex-1 h-px bg-gradient-to-r from-transparent via-[#DFD9CC] dark:via-[#4D4035] to-[#DFD9CC] dark:to-[#4D4035]" />
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9A9083] dark:text-[#B7ADA0]">
                            or
                          </span>
                          <div className="flex-1 h-px bg-gradient-to-l from-transparent via-[#DFD9CC] dark:via-[#4D4035] to-[#DFD9CC] dark:to-[#4D4035]" />
                        </div>

                        {/* Continue with Google | Continue with Phone */}
                        <div className="grid grid-cols-2 gap-2">
                          <div className="relative overflow-hidden rounded-xl group">
                            <button
                              type="button"
                              disabled={loading || googleLoading}
                              onClick={handleContinueWithGoogle}
                              className="w-full ap-glass-action py-2.5 px-2 rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] bg-[#FFFFFF]/92 dark:bg-[#322922]/90 group-hover:bg-[#FAF7F0] dark:group-hover:bg-[#3D332B] group-hover:border-[#B1C77A] dark:group-hover:border-[#B1C77A]/75 group-hover:-translate-y-0.5 group-hover:shadow-[0_8px_20px_-6px_rgba(117,96,82,0.22)] active:translate-y-0 disabled:opacity-60 text-[11px] font-bold text-[#343126] dark:text-[#F8F7F1] flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer whitespace-nowrap"
                            >
                              <svg
                                viewBox="0 0 24 24"
                                className="w-3.5 h-3.5 shrink-0 transition-transform duration-200 group-hover:scale-110"
                              >
                                <path
                                  fill="#EA4335"
                                  d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.48 0-.72-.06-1.42-.19-2.1H12z"
                                />
                                <path
                                  fill="#34A853"
                                  d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64C4.57 19.72 8.01 22 12 22z"
                                />
                                <path
                                  fill="#FBBC05"
                                  d="M6.3 13.74c-.2-.61-.32-1.26-.32-1.94s.12-1.33.32-1.94V7.22H2.89A9.98 9.98 0 0 0 1.8 11.8c0 1.61.39 3.13 1.09 4.58l3.41-2.64z"
                                />
                                <path
                                  fill="#4285F4"
                                  d="M12 5.66c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.63 14.74 1.8 12 1.8 8.01 1.8 4.57 4.08 2.89 7.22l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"
                                />
                              </svg>
                              <span>{googleLoading ? 'Connecting...' : 'Continue with Google'}</span>
                            </button>
                            {googleClientId && googleScriptReady && !googleLoading && !loading && (
                              <div
                                ref={googleOverlayRef}
                                className="absolute inset-0 z-20 flex items-center justify-center opacity-[0.001] cursor-pointer overflow-hidden"
                                aria-label="Continue with Google"
                              />
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setLoginMethod('mpin');
                              setServerError('');
                              setInfoMessage('');
                              setShowGoogleSetup(false);
                            }}
                            className="group ap-glass-action py-2.5 px-2 rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] bg-[#FFFFFF]/92 dark:bg-[#322922]/90 hover:bg-[#FAF7F0] dark:hover:bg-[#3D332B] hover:border-[#B1C77A] dark:hover:border-[#B1C77A]/75 hover:-translate-y-0.5 hover:shadow-[0_8px_20px_-6px_rgba(117,96,82,0.22)] active:translate-y-0 text-[11px] font-bold text-[#343126] dark:text-[#F8F7F1] flex items-center justify-center gap-1.5 transition-all duration-200 cursor-pointer whitespace-nowrap"
                          >
                            <Smartphone className="w-3.5 h-3.5 text-[#343126] dark:text-[#B1C77A] shrink-0 transition-transform duration-200 group-hover:scale-110 group-hover:-rotate-6" />
                            <span>Continue with Phone</span>
                          </button>
                        </div>

                        {showGoogleSetup && !googleClientId && (
                          <div className="p-2.5 rounded-xl bg-[#F8F7F1] dark:bg-[#1E1915] border border-[#DCE4BE] dark:border-[#4D4035] text-[10.5px] leading-relaxed text-[#4A4338] dark:text-[#D5CCC0] space-y-1 ap-fade-up">
                            <p className="font-bold text-[#343126] dark:text-[#E6E8C7]">
                              Enable Direct Google Sign-In (1-time setup):
                            </p>
                            <p>
                              1. Create a Web OAuth Client ID in Google Cloud Console with origin{' '}
                              <code className="font-mono font-bold text-[#6E8635] dark:text-[#B1C77A]">
                                {typeof window !== 'undefined' ? window.location.origin : 'http://localhost:5173'}
                              </code>
                            </p>
                            <p>
                              2. Paste it into <code className="font-mono">frontend/.env</code> (
                              <code className="font-mono">VITE_GOOGLE_CLIENT_ID</code>) &amp;{' '}
                              <code className="font-mono">auth-service/.env</code> (
                              <code className="font-mono">GOOGLE_WEB_CLIENT_ID</code>), then restart.
                            </p>
                          </div>
                        )}
                      </form>
                  ) : (
                    <form onSubmit={handleMpinLogin} className="space-y-4">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => {
                            setLoginMethod('email_otp');
                            setServerError('');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#756052] dark:text-[#B1C77A] hover:underline cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                          <span>Use Email OTP</span>
                        </button>
                        <span className="text-[11px] font-semibold text-[#82796D]">
                          Phone + MPIN
                        </span>
                      </div>

                      {renderMobileInput()}

                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <label className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                            4-Digit MPIN
                          </label>
                          <button
                            type="button"
                            onClick={() => switchMode('reset')}
                            className="text-[11px] font-semibold text-[#756052] dark:text-[#B1C77A] hover:underline cursor-pointer"
                          >
                            Forgot / Reset MPIN?
                          </button>
                        </div>
                        <div className="relative">
                          <Lock className="w-4 h-4 text-[#82796D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                          <input
                            type="password"
                            inputMode="numeric"
                            maxLength={4}
                            value={mpin}
                            onChange={(e) => {
                              const c = sanitizeMpin(e.target.value);
                              setMpin(c);
                              setTouched((t) => ({ ...t, mpin: true }));
                              setFieldErrors((f) => ({ ...f, mpin: validateMpin(c) }));
                            }}
                            placeholder="••••"
                            className={`w-full pl-10 pr-4 py-2.5 rounded-xl border bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] font-mono text-center text-lg tracking-[0.4em] focus:outline-none focus:ring-2 ${
                              touched.mpin && fieldErrors.mpin
                                ? 'border-rose-500 focus:ring-rose-500/20'
                                : 'border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] focus:border-[#B1C77A] focus:ring-[#B1C77A]/30'
                            }`}
                          />
                        </div>
                        {touched.mpin && fieldErrors.mpin && (
                          <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {fieldErrors.mpin}
                          </p>
                        )}
                      </div>

                      <button
                        type="submit"
                        disabled={loading || !isMobileValid || mpin.length !== 4}
                        className="group ap-shine-btn w-full py-3 rounded-2xl bg-gradient-to-r from-[#829D46] via-[#9BB45C] to-[#B6CC7D] hover:brightness-105 hover:-translate-y-0.5 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 active:translate-y-0 active:scale-[0.985] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span>{loading ? 'Signing in...' : 'Sign In Securely'}</span>
                        {!loading && <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />}
                      </button>
                    </form>
                  )}
                </div>
              )}

              {loginStep === 2 &&
                renderOtpStep({
                  onSubmit: handleVerifyLoginOtp,
                  onBack: () => {
                    setLoginStep(1);
                    setOtp('');
                    setServerError('');
                    clearOtpSession('#/login');
                  },
                })}
            </>
          )}

          {/* ================= SIGNUP FLOW ================= */}
          {mode === 'signup' && (
            <div className="space-y-4">
              <div className="flex gap-1.5">
                {[1, 2, 3, 4].map((s) => (
                  <div
                    key={s}
                    className={`h-1.5 flex-1 rounded-full ${
                      signupStep >= s ? 'bg-[#B1C77A]' : 'bg-[#E5E0D5] dark:bg-[#463B32]'
                    }`}
                  />
                ))}
              </div>

              {signupStep === 1 && (
                <form onSubmit={handleSignupDetailsSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                      Full Name
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-[#82796D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          setTouched((t) => ({ ...t, name: true }));
                          setFieldErrors((f) => ({ ...f, name: validateFullName(e.target.value) }));
                        }}
                        placeholder="e.g. Simran Sharma"
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-xs text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                      />
                    </div>
                    {touched.name && fieldErrors.name && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.name}
                      </p>
                    )}
                  </div>

                  {renderEmailInput('Email Address')}
                  {renderMobileInput()}

                  <button
                    type="submit"
                    disabled={
                      loading ||
                      !isEmailValid ||
                      !isMobileValid ||
                      !!validateFullName(name)
                    }
                    className="group ap-shine-btn w-full py-3 rounded-2xl bg-gradient-to-r from-[#829D46] via-[#9BB45C] to-[#B6CC7D] hover:brightness-105 hover:-translate-y-0.5 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all duration-200 disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{loading ? 'Checking & Sending OTP...' : 'Continue & Verify Email'}</span>
                    {!loading && <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-1" />}
                  </button>
                </form>
              )}

              {signupStep === 2 &&
                renderOtpStep({
                  onSubmit: handleSignupVerifyOtp,
                  onBack: () => {
                    setSignupStep(1);
                    setOtp('');
                    setServerError('');
                    clearOtpSession('#/signup');
                  },
                })}

              {signupStep === 3 && (
                <form onSubmit={handleSignupSetMpin} className="space-y-4">
                  <div className="flex items-center gap-2 text-xs text-[#756052] dark:text-[#B1C77A] font-semibold">
                    <KeyRound className="w-4 h-4" />
                    <span>Set your 4-digit security MPIN</span>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                      New 4-Digit MPIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={mpin}
                      onChange={(e) => {
                        const c = sanitizeMpin(e.target.value);
                        setMpin(c);
                        setFieldErrors((f) => ({ ...f, mpin: validateMpin(c) }));
                      }}
                      placeholder="••••"
                      className="w-full py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                    />
                    {fieldErrors.mpin && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.mpin}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                      Confirm 4-Digit MPIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmMpin}
                      onChange={(e) => {
                        const c = sanitizeMpin(e.target.value);
                        setConfirmMpin(c);
                        setFieldErrors((f) => ({
                          ...f,
                          confirmMpin: c !== mpin ? 'MPIN and Confirm MPIN do not match.' : '',
                        }));
                      }}
                      placeholder="••••"
                      className="w-full py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                    />
                    {fieldErrors.confirmMpin && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.confirmMpin}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={loading || mpin.length !== 4 || confirmMpin.length !== 4}
                    className="ap-shine-btn w-full py-3 rounded-2xl bg-gradient-to-r from-[#829D46] via-[#9BB45C] to-[#B6CC7D] hover:brightness-105 hover:-translate-y-0.5 text-white font-bold text-sm transition-all duration-200 disabled:opacity-45 cursor-pointer"
                  >
                    {loading ? 'Creating Account...' : 'Create Account'}
                  </button>
                </form>
              )}

              {signupStep === 4 && (
                <div className="py-4 text-center space-y-4">
                  <div className="w-14 h-14 rounded-2xl bg-[#E6E8C7] text-[#343126] flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-8 h-8 text-[#756052]" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-[#343126] dark:text-[#F8F7F1]">
                      Account Created!
                    </h3>
                    <p className="text-xs text-[#82796D] dark:text-[#C8BFB3] mt-1">
                      Your email <strong className="font-mono">{email.trim().toLowerCase()}</strong> is verified and your MPIN is active.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const savedEmail = email.trim().toLowerCase();
                      switchMode('login');
                      setEmail(savedEmail);
                      setInfoMessage('Account created! Please sign in via Email OTP or MPIN.');
                    }}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#8BA64B] to-[#B1C77A] text-white font-bold text-sm cursor-pointer"
                  >
                    Proceed to Login
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ================= FIRST-TIME GOOGLE MOBILE + MPIN SETUP ================= */}
          {mode === 'google_setup' && (
            <form onSubmit={handleCompleteGoogleSetup} className="space-y-4">
              {renderMobileInput()}

              <div>
                <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                  New 4-Digit MPIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={mpin}
                  onChange={(e) => {
                    const c = sanitizeMpin(e.target.value);
                    setMpin(c);
                    setFieldErrors((f) => ({ ...f, mpin: validateMpin(c) }));
                  }}
                  placeholder="••••"
                  className="w-full py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                />
                {fieldErrors.mpin && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {fieldErrors.mpin}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                  Confirm 4-Digit MPIN
                </label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={confirmMpin}
                  onChange={(e) => {
                    const c = sanitizeMpin(e.target.value);
                    setConfirmMpin(c);
                    setFieldErrors((f) => ({
                      ...f,
                      confirmMpin: c !== mpin ? 'MPIN and Confirm MPIN do not match.' : '',
                    }));
                  }}
                  placeholder="••••"
                  className="w-full py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                />
                {fieldErrors.confirmMpin && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {fieldErrors.confirmMpin}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={loading || !isMobileValid || mpin.length !== 4 || confirmMpin.length !== 4}
                className="ap-shine-btn w-full py-3 rounded-2xl bg-gradient-to-r from-[#829D46] via-[#9BB45C] to-[#B6CC7D] hover:brightness-105 hover:-translate-y-0.5 text-white font-bold text-sm transition-all duration-200 disabled:opacity-45 cursor-pointer"
              >
                {loading ? 'Activating Wallet...' : 'Finish Setup & Sign In'}
              </button>

              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full py-2 text-xs font-semibold text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] cursor-pointer"
              >
                Back to Sign In
              </button>
            </form>
          )}

          {/* ================= RESET MPIN VIA EMAIL OTP ================= */}
          {mode === 'reset' && (
            <div className="space-y-4">
              {resetStep === 1 && (
                <form onSubmit={handleResetSendOtp} className="space-y-4">
                  {renderEmailInput('Registered Email Address')}

                  <button
                    type="submit"
                    disabled={loading || !isEmailValid}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#8BA64B] to-[#B1C77A] text-white font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-45 cursor-pointer"
                  >
                    <span>{loading ? 'Sending Email OTP...' : 'Send Verification OTP'}</span>
                    {!loading && <ArrowRight className="w-4 h-4" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="w-full py-2 text-xs font-semibold text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </form>
              )}

              {resetStep === 2 &&
                renderOtpStep({
                  onSubmit: handleResetVerifyOtp,
                  onBack: () => {
                    setResetStep(1);
                    setOtp('');
                    setServerError('');
                    clearOtpSession('#/login');
                  },
                })}

              {resetStep === 3 && (
                <form onSubmit={handleResetSaveMpin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                      New 4-Digit MPIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={mpin}
                      onChange={(e) => {
                        const c = sanitizeMpin(e.target.value);
                        setMpin(c);
                        setFieldErrors((f) => ({ ...f, mpin: validateMpin(c) }));
                      }}
                      placeholder="••••"
                      className="w-full py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1]"
                    />
                    {fieldErrors.mpin && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.mpin}
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                      Confirm 4-Digit MPIN
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={4}
                      value={confirmMpin}
                      onChange={(e) => {
                        const c = sanitizeMpin(e.target.value);
                        setConfirmMpin(c);
                        setFieldErrors((f) => ({
                          ...f,
                          confirmMpin: c !== mpin ? 'MPIN and Confirm MPIN do not match.' : '',
                        }));
                      }}
                      placeholder="••••"
                      className="w-full py-2.5 text-center text-lg font-mono tracking-[0.4em] rounded-xl border border-[#E5E0D5] dark:border-[#4D4035] hover:border-[#A9876D] dark:hover:border-[#8C7662] bg-[#FFFFFF] dark:bg-[#191512] text-[#343126] dark:text-[#F8F7F1]"
                    />
                    {fieldErrors.confirmMpin && (
                      <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                        {fieldErrors.confirmMpin}
                      </p>
                    )}
                  </div>
                  <button
                    type="submit"
                    disabled={loading || mpin.length !== 4 || confirmMpin.length !== 4}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-[#8BA64B] to-[#B1C77A] text-white font-bold text-sm cursor-pointer disabled:opacity-45"
                  >
                    {loading ? 'Updating MPIN...' : 'Save New MPIN'}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* Bottom Security Strip inside Card */}
          <div className="ap-glass-action mt-3.5 rounded-xl bg-[#EEF2DC]/92 dark:bg-[#2E3820]/92 backdrop-blur-sm border border-[#DCE4BE] dark:border-[#B1C77A]/30 px-3 py-2 flex items-center justify-center gap-2 text-[11px] font-medium text-[#4A5335] dark:text-[#E6E8C7] hover:bg-[#E5ECD0] dark:hover:bg-[#374326] hover:border-[#B1C77A] hover:-translate-y-0.5 transition-all duration-200">
            <span className="w-1.5 h-1.5 rounded-full bg-[#7F9A44] dark:bg-[#B1C77A] animate-pulse shrink-0" />
            <ShieldCheck className="w-3.5 h-3.5 shrink-0 text-[#5C732C] dark:text-[#B1C77A]" />
            <span>Your data is 100% secure with us</span>
            <Lock className="w-3 h-3 shrink-0 opacity-75" />
          </div>
          </div>
          </div>
        </div>
        <div className="hidden lg:block h-2 shrink-0" />
      </div>
    </div>
  );
};
