import React, { useState, useEffect } from 'react';
import {
  Send,
  ShieldCheck,
  Lock,
  AlertCircle,
  ArrowRight,
  User,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useWallet } from '../../../context/WalletContext';
import { useNotifications } from '../../../context/NotificationContext';
import { authApi } from '../../../api/auth';
import { playPaymentSuccessSound } from '../../../utils/audio';
import {
  sanitizeMobile,
  sanitizePositiveDecimal,
  sanitizeMpin,
  validateMobile,
  validateAmount,
  validateMpin,
} from '../../../utils/validation';

export const SendMoneyPage = ({ prefilledMobile = '', onSuccessReceipt, onNavigate }) => {
  const { auth } = useAuth();
  const { balance, sendMoney } = useWallet();
  const { addNotification } = useNotifications();

  const [step, setStep] = useState(1);
  const [toMobile, setToMobile] = useState(sanitizeMobile(prefilledMobile));
  const [amount, setAmount] = useState('');
  const [remarks, setRemarks] = useState('');
  const [mpin, setMpin] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverError, setServerError] = useState('');

  useEffect(() => {
    if (prefilledMobile) {
      setToMobile(sanitizeMobile(prefilledMobile));
    }
  }, [prefilledMobile]);

  const demoContacts = [
    { name: 'Rahul Verma', mobile: '9123456780' },
    { name: 'Priya Singh', mobile: '9811223344' },
    { name: 'Amit Sharma', mobile: '9765432109' },
  ];

  const handleContinueToConfirm = (e) => {
    e.preventDefault();
    setServerError('');

    let mErr = validateMobile(toMobile);
    if (!mErr && toMobile === auth?.mobileNumber) {
      mErr = 'Cannot transfer funds to your own mobile number.';
    }
    const aErr = validateAmount(amount, { min: 1, max: 100000, balance });

    setFieldErrors({ toMobile: mErr, amount: aErr });
    if (mErr || aErr) return;

    setIdempotencyKey(
      'pe_send_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8)
    );
    setMpin('');
    setStep(2);
  };

  const handleExecuteTransfer = async (e) => {
    e.preventDefault();
    setServerError('');

    const pErr = validateMpin(mpin);
    setFieldErrors({ mpin: pErr });
    if (pErr) return;

    setLoading(true);
    try {
      const num = parseFloat(amount);
      const res = await sendMoney({
        toMobile,
        amount: num,
        remarks: remarks.trim() || `ApnyPay transfer to ${toMobile}`,
        idempotencyKey,
        mpin,
        transferType: 'P2P',
      });

      const txnId = res?.data?.transactionId || 'TXN-' + Date.now().toString().slice(-8);
      addNotification({
        title: 'Money Sent',
        desc: `Sent ₹${num.toLocaleString('en-IN')} to ${toMobile}`,
        type: 'DEBIT',
      });

      setStep(1);
      setAmount('');
      setRemarks('');
      setMpin('');
      setFieldErrors({});

      if (onSuccessReceipt) {
        onSuccessReceipt({
          transactionId: txnId,
          type: 'DEBIT',
          amount: num,
          with: toMobile,
          remarks: remarks.trim() || `Transfer to ${toMobile}`,
          status: res?.data?.status || 'SUCCESS',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      setServerError(err.response?.data?.message || err.message || 'Transfer failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">Send Money</h1>
          <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
            Atomic P2P wallet transfer with MPIN authorization &amp; idempotency guard
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-[#82796D]">Available Balance</p>
          <p className="text-sm font-mono font-bold text-[#526328] dark:text-[#B1C77A]">
            ₹ {Number(balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="pe-card p-6 sm:p-8 space-y-5">
        {serverError && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{serverError}</span>
          </div>
        )}

        {step === 1 && (
          <form onSubmit={handleContinueToConfirm} className="space-y-5">
            <div>
              <p className="text-xs font-semibold text-[#82796D] dark:text-[#C8BFB3] mb-2">
                Suggested Recipients (Demo Contacts)
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {demoContacts.map((c) => (
                  <button
                    key={c.mobile}
                    type="button"
                    onClick={() => {
                      setToMobile(c.mobile);
                      setFieldErrors((f) => ({ ...f, toMobile: '' }));
                    }}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      toMobile === c.mobile
                        ? 'border-[#B1C77A] bg-[#E6E8C7]/70 dark:bg-[#3B4229]'
                        : 'border-[#E5E0D5] dark:border-[#463B32] hover:border-[#A9876D]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-full bg-[#756052] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                        {c.name.charAt(0)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
                          {c.name}
                        </p>
                        <p className="text-[10px] font-mono text-[#82796D]">{c.mobile}</p>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
                Recipient Mobile Number
              </label>
              <div className="relative">
                <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono font-bold text-[#756052] dark:text-[#B1C77A] pr-2 border-r border-[#E5E0D5] dark:border-[#463B32]">
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="numeric"
                  maxLength={10}
                  value={toMobile}
                  onChange={(e) => {
                    const cleaned = sanitizeMobile(e.target.value);
                    setToMobile(cleaned);
                    setFieldErrors((f) => ({ ...f, toMobile: validateMobile(cleaned) }));
                  }}
                  placeholder="Enter 10-digit mobile number"
                  className="w-full pl-14 pr-4 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                />
              </div>
              {fieldErrors.toMobile && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.toMobile}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
                Amount (INR)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-[#A9876D]">
                  ₹
                </span>
                <input
                  type="text"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => {
                    const cleaned = sanitizePositiveDecimal(e.target.value);
                    setAmount(cleaned);
                    setFieldErrors((f) => ({
                      ...f,
                      amount: validateAmount(cleaned, { min: 1, max: 100000, balance }),
                    }));
                  }}
                  placeholder="0.00"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-2xl font-bold text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                />
              </div>
              {fieldErrors.amount && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.amount}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
                Note / Remarks (Optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="e.g. Dinner split, rent, groceries"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-xs text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
              />
            </div>

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => onNavigate('wallet')}
                className="px-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] text-xs font-semibold text-[#756052] dark:text-[#E6E8C7] hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] cursor-pointer"
              >
                Add Money
              </button>
              <button
                type="submit"
                className="flex-1 py-3 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Review &amp; Authorize</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={handleExecuteTransfer} className="space-y-5">
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setFieldErrors({});
                setServerError('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Edit details</span>
            </button>

            <div className="p-4 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#82796D]">Recipient</span>
                <span className="font-mono font-bold text-[#343126] dark:text-[#F8F7F1]">+91 {toMobile}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#82796D]">Transfer Amount</span>
                <span className="font-mono font-bold text-base text-[#526328] dark:text-[#B1C77A]">
                  ₹ {Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#82796D]">Remarks</span>
                <span className="text-[#343126] dark:text-[#F8F7F1]">
                  {remarks.trim() || `ApnyPay transfer to ${toMobile}`}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
                Enter Your 4-Digit MPIN to Confirm
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#82796D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  value={mpin}
                  onChange={(e) => {
                    const c = sanitizeMpin(e.target.value);
                    setMpin(c);
                    setFieldErrors((f) => ({ ...f, mpin: validateMpin(c) }));
                  }}
                  placeholder="••••"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-center font-mono text-xl tracking-[0.4em] text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
                />
              </div>
              {fieldErrors.mpin && (
                <p className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {fieldErrors.mpin}
                </p>
              )}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
              <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A] shrink-0" />
              <span>Protected with Auth Service MPIN check &amp; X-Idempotency-Key.</span>
            </div>

            <button
              type="submit"
              disabled={loading || mpin.length !== 4}
              className="w-full py-3.5 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{loading ? 'Processing Payment...' : `Pay ₹${Number(amount).toLocaleString('en-IN')}`}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
