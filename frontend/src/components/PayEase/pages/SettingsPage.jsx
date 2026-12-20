import React, { useState, useEffect } from 'react';
import {
  Sun,
  Moon,
  Lock,
  EyeOff,
  Type,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  KeyRound,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { useApp } from '../../../context/AppContext';
import { useAuth } from '../../../context/AuthContext';
import { authApi } from '../../../api/auth';
import { announceTransactionAudio } from '../../../utils/audio';
import {
  sanitizeMobile,
  sanitizeOtp,
  sanitizeMpin,
  validateMobile,
  validateOtp,
  validateMpin,
} from '../../../utils/validation';

export const SettingsPage = ({ onOpenAllFeatures }) => {
  const {
    theme,
    setTheme,
    fontSize,
    setFontSize,
    incognitoMode,
    toggleIncognito,
    voiceSoundboxEnabled,
    toggleVoiceSoundbox,
  } = useApp();
  const { auth, profile, setAuthDirect, loadProfile } = useAuth();

  const linkedMobile = auth?.mobileNumber || '';
  const email = profile?.email || auth?.email || (linkedMobile ? `${linkedMobile}@apnypay.com` : '');

  const [mobileInput, setMobileInput] = useState(linkedMobile);
  const [mpinStep, setMpinStep] = useState(1);
  const [otp, setOtp] = useState('');
  const [newMpin, setNewMpin] = useState('');
  const [confirmMpin, setConfirmMpin] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [providerMode, setProviderMode] = useState('');
  const [setupToken, setSetupToken] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setResendSeconds((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendSeconds]);

  const handleRequestOtp = async () => {
    setError('');
    setSuccess('');
    setFieldErrors({});
    setLoading(true);
    try {
      const res = await authApi.sendOtp({ email, purpose: 'RESET_MPIN' });
      setProviderMode(res?.data?.providerMode || '');
      setResendSeconds(res?.data?.cooldownSeconds || 60);
      setMpinStep(2);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Unable to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setError('');
    const otpErr = validateOtp(otp);
    setFieldErrors({ otp: otpErr });
    if (otpErr) return;

    setLoading(true);
    try {
      const res = await authApi.verifyOtp({ email, otp, purpose: 'RESET_MPIN' });
      if (res?.status !== 'SUCCESS') {
        throw new Error(res?.message || 'Invalid OTP. Please try again.');
      }
      setSetupToken(res?.data?.setupToken || null);
      setMpinStep(3);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Invalid OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateMpin = async (e) => {
    e.preventDefault();
    setError('');
    const targetMobile = (linkedMobile || mobileInput).trim();
    const mErr = validateMobile(targetMobile);
    const pErr = validateMpin(newMpin);
    const cErr = newMpin !== confirmMpin ? 'MPIN and Confirm MPIN do not match.' : '';
    setFieldErrors({ mobile: mErr, newMpin: pErr, confirmMpin: cErr });
    if (mErr || pErr || cErr) return;

    setLoading(true);
    try {
      await authApi.setMpin(targetMobile, newMpin, confirmMpin, email, profile?.name || auth?.fullName || null, setupToken);
      setSetupToken(null);
      if (!linkedMobile && auth) {
        const updatedAuth = { ...auth, mobileNumber: targetMobile, hasMpin: true };
        setAuthDirect(updatedAuth);
        await loadProfile(targetMobile, updatedAuth);
      }
      setSuccess('Your security MPIN has been updated in Auth Service.');
      setMpinStep(1);
      setOtp('');
      setNewMpin('');
      setConfirmMpin('');
      setResendSeconds(0);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to update MPIN.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">
          Settings &amp; Security
        </h1>
        <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
          Customize appearance, privacy controls, and BCrypt MPIN security
        </p>
      </div>

      {/* Appearance & Accessibility */}
      <section className="pe-card p-6 space-y-5">
        <h2 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
          Appearance &amp; Accessibility
        </h2>

        {/* Theme Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E0D5] dark:border-[#463B32]">
          <div>
            <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">Color Theme</p>
            <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
              Switch between Warm Beige Light and Espresso Brown Dark themes
            </p>
          </div>
          <div className="inline-flex p-1 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32]">
            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                theme === 'light'
                  ? 'bg-[#B1C77A] text-[#343126] shadow-xs font-bold'
                  : 'text-[#82796D] dark:text-[#C8BFB3] hover:text-[#343126] dark:hover:text-[#F8F7F1]'
              }`}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[#B1C77A] text-[#343126] shadow-xs font-bold'
                  : 'text-[#82796D] dark:text-[#C8BFB3] hover:text-[#343126] dark:hover:text-[#F8F7F1]'
              }`}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>
          </div>
        </div>

        {/* Font Size Scaling */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E0D5] dark:border-[#463B32]">
          <div className="flex items-center gap-2.5">
            <Type className="w-4 h-4 text-[#A9876D]" />
            <div>
              <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                Display Text Size
              </p>
              <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
                Scales interface typography for readability
              </p>
            </div>
          </div>
          <div className="flex gap-1.5">
            {[
              { id: 'sm', label: 'Small' },
              { id: 'md', label: 'Medium' },
              { id: 'lg', label: 'Large' },
              { id: 'xl', label: 'XL' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFontSize(opt.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                  fontSize === opt.id
                    ? 'bg-[#B1C77A] text-[#343126] border-transparent font-bold'
                    : 'bg-[#FFFFFF] dark:bg-[#382F27] text-[#343126] dark:text-[#F8F7F1] border-[#E5E0D5] dark:border-[#463B32] hover:border-[#B1C77A]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Balance Incognito Privacy */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#E5E0D5] dark:border-[#463B32]">
          <div className="flex items-center gap-2.5">
            <EyeOff className="w-4 h-4 text-[#A9876D]" />
            <div>
              <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                Global Balance Masking
              </p>
              <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
                Hide wallet balance across dashboard views
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={toggleIncognito}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              incognitoMode
                ? 'bg-[#B1C77A] text-[#343126]'
                : 'bg-[#F8F7F1] dark:bg-[#382F27] text-[#343126] dark:text-[#F8F7F1] border border-[#E5E0D5] dark:border-[#463B32]'
            }`}
          >
            {incognitoMode ? 'Masked (ON)' : 'Visible (OFF)'}
          </button>
        </div>

        {/* Voice Payment Soundbox */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Volume2 className="w-4 h-4 text-[#A9876D]" />
            <div>
              <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                ApnyPay Voice Soundbox
              </p>
              <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
                Speaks exact credited or debited amount after every transaction
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => announceTransactionAudio({ type: 'CREDIT', amount: 500, force: true })}
              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-[#F8F7F1] dark:bg-[#382F27] text-[#343126] dark:text-[#F8F7F1] border border-[#E5E0D5] dark:border-[#463B32] hover:border-[#B1C77A] cursor-pointer"
            >
              Test Credit
            </button>
            <button
              type="button"
              onClick={() => announceTransactionAudio({ type: 'DEBIT', amount: 250, force: true })}
              className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-[#F8F7F1] dark:bg-[#382F27] text-[#343126] dark:text-[#F8F7F1] border border-[#E5E0D5] dark:border-[#463B32] hover:border-[#B1C77A] cursor-pointer"
            >
              Test Debit
            </button>
            <button
              type="button"
              onClick={toggleVoiceSoundbox}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                voiceSoundboxEnabled
                  ? 'bg-[#B1C77A] text-[#343126]'
                  : 'bg-[#F8F7F1] dark:bg-[#382F27] text-[#82796D] border border-[#E5E0D5] dark:border-[#463B32]'
              }`}
            >
              {voiceSoundboxEnabled ? 'Soundbox ON' : 'Muted'}
            </button>
          </div>
        </div>
      </section>

      {/* Security & MPIN Management */}
      <section className="pe-card p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#B1C77A] flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
              Security MPIN Management
            </h2>
            <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
              {linkedMobile
                ? `Update your 4-digit BCrypt MPIN via Auth Service OTP (+91 ${linkedMobile})`
                : `Optional for Google accounts — link your 10-digit mobile & set a 4-digit MPIN (${email})`}
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3 rounded-xl bg-[#E6E8C7] dark:bg-[#3B4229] border border-[#B1C77A] flex items-center gap-2 text-xs text-[#343126] dark:text-[#E6E8C7]">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        {mpinStep === 1 && (
          <button
            type="button"
            onClick={handleRequestOtp}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <KeyRound className="w-4 h-4" />
            <span>{loading ? 'Sending OTP...' : 'Change / Reset MPIN via OTP'}</span>
          </button>
        )}

        {mpinStep === 2 && (
          <form onSubmit={handleVerifyOtp} className="space-y-3 max-w-sm">
            {providerMode === 'MOCK_DEV' && (
              <p className="text-[11px] font-medium text-[#756052] dark:text-[#B1C77A]">
                Local Dev Mode (Mock SMS): Check the auth-service server console for your 6-digit OTP.
              </p>
            )}
            <div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={otp}
                onChange={(e) => {
                  const c = sanitizeOtp(e.target.value);
                  setOtp(c);
                  setFieldErrors((f) => ({ ...f, otp: c ? (c.length < 6 ? 'Enter all 6 digits.' : '') : 'Please enter the OTP.' }));
                }}
                placeholder="Enter 6-digit OTP"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
              />
              {fieldErrors.otp && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.otp}
                </p>
              )}
            </div>
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={handleRequestOtp}
                disabled={resendSeconds > 0 || loading}
                className="inline-flex items-center gap-1 font-semibold text-[#756052] dark:text-[#B1C77A] disabled:opacity-40 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{resendSeconds > 0 ? `Resend (${resendSeconds}s)` : 'Resend OTP'}</span>
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setMpinStep(1)}
                  className="px-3.5 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] text-xs font-semibold text-[#82796D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="px-4 py-2 rounded-xl bg-[#B1C77A] text-[#343126] text-xs font-bold cursor-pointer disabled:opacity-45"
                >
                  {loading ? 'Verifying...' : 'Verify OTP'}
                </button>
              </div>
            </div>
          </form>
        )}

        {mpinStep === 3 && (
          <form onSubmit={handleUpdateMpin} className="space-y-3 max-w-sm">
            {!linkedMobile && (
              <div>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={mobileInput}
                  onChange={(e) => {
                    const c = sanitizeMobile(e.target.value);
                    setMobileInput(c);
                    setFieldErrors((f) => ({ ...f, mobile: validateMobile(c) }));
                  }}
                  placeholder="Link 10-digit mobile number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
                />
                {fieldErrors.mobile && (
                  <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {fieldErrors.mobile}
                  </p>
                )}
              </div>
            )}
            <div>
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newMpin}
                onChange={(e) => {
                  const c = sanitizeMpin(e.target.value);
                  setNewMpin(c);
                  setFieldErrors((f) => ({ ...f, newMpin: validateMpin(c) }));
                }}
                placeholder="New 4-digit MPIN"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
              />
              {fieldErrors.newMpin && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.newMpin}
                </p>
              )}
            </div>
            <div>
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
                    confirmMpin: c !== newMpin ? 'MPIN and Confirm MPIN do not match.' : '',
                  }));
                }}
                placeholder="Confirm 4-digit MPIN"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
              />
              {fieldErrors.confirmMpin && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.confirmMpin}
                </p>
              )}
            </div>
            <button
              type="submit"
              disabled={loading || newMpin.length !== 4 || confirmMpin.length !== 4}
              className="px-4 py-2.5 rounded-xl bg-[#B1C77A] text-[#343126] text-xs font-bold cursor-pointer disabled:opacity-45"
            >
              {loading ? 'Saving...' : 'Save New MPIN'}
            </button>
          </form>
        )}
      </section>

      {/* Innovation Hub Access */}
      {onOpenAllFeatures && (
        <section className="pe-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E6E8C7] dark:bg-[#3B4229] text-[#756052] dark:text-[#B1C77A] flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
                Advanced Fintech Lab (50+ Smart Tools)
              </h3>
              <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
                Open the full Innovation Directory for AI Intent, Sandbox, Disputes, and Admin tools
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onOpenAllFeatures}
            className="px-4 py-2 rounded-xl bg-[#756052] hover:bg-[#645245] text-white text-xs font-bold cursor-pointer shrink-0"
          >
            Open Directory
          </button>
        </section>
      )}
    </div>
  );
};
