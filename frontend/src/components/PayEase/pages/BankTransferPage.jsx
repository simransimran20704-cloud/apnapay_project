import React, { useState } from 'react';
import { Landmark, Lock, AlertCircle, ShieldCheck, ArrowRight, ArrowLeft } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useWallet } from '../../../context/WalletContext';
import { useNotifications } from '../../../context/NotificationContext';
import { authApi } from '../../../api/auth';
import { playPaymentSuccessSound } from '../../../utils/audio';

export const BankTransferPage = ({ onSuccessReceipt }) => {
  const { auth } = useAuth();
  const { balance, sendMoney } = useWallet();
  const { addNotification } = useNotifications();

  const [step, setStep] = useState(1);
  const [accountNumber, setAccountNumber] = useState('');
  const [confirmAccount, setConfirmAccount] = useState('');
  const [ifsc, setIfsc] = useState('HDFC0001234');
  const [holderName, setHolderName] = useState('');
  const [amount, setAmount] = useState('');
  const [mpin, setMpin] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleReview = (e) => {
    e.preventDefault();
    setError('');
    if (accountNumber.length < 9) {
      setError('Account number must be at least 9 digits.');
      return;
    }
    if (accountNumber !== confirmAccount) {
      setError('Account numbers do not match.');
      return;
    }
    if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(ifsc.trim())) {
      setError('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }
    if (!holderName.trim()) {
      setError('Enter account holder name.');
      return;
    }
    const num = parseFloat(amount);
    if (Number.isNaN(num) || num < 10) {
      setError('Minimum bank transfer amount is ₹10.');
      return;
    }
    if (num > balance) {
      setError(`Insufficient wallet balance (Available: ₹${Number(balance).toFixed(2)}).`);
      return;
    }

    setIdempotencyKey('pe_bank_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8));
    setMpin('');
    setStep(2);
  };

  const handleTransfer = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{4}$/.test(mpin)) {
      setError('Enter your 4-digit MPIN to authorize.');
      return;
    }
    setLoading(true);
    try {
      const num = parseFloat(amount);
      const mask = accountNumber.slice(-4);
      const res = await sendMoney({
        toMobile: `BANK-${mask}`,
        amount: num,
        remarks: `Bank Transfer (${ifsc.toUpperCase()} ••${mask}) - ${holderName.trim()}`,
        idempotencyKey,
        mpin,
        transferType: 'BANK_SIM',
      });

      const txnId = res?.data?.transactionId || 'TXN-BANK' + Date.now().toString().slice(-6);
      addNotification({
        title: 'Bank Transfer Processed',
        desc: `Debited ₹${num.toLocaleString('en-IN')} to A/C ••${mask} (Simulated Bank Clearing)`,
        type: 'DEBIT',
      });

      setStep(1);
      setAccountNumber('');
      setConfirmAccount('');
      setHolderName('');
      setAmount('');
      setMpin('');

      if (onSuccessReceipt) {
        onSuccessReceipt({
          transactionId: txnId,
          type: 'DEBIT',
          amount: num,
          with: `BANK-${mask}`,
          remarks: `Bank Transfer to ${holderName.trim()} (${ifsc.toUpperCase()})`,
          status: 'SUCCESS',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Bank transfer failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">Bank Transfer</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[11px] font-semibold">
              Simulated External Clearing
            </span>
          </div>
          <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
            Debits your real MySQL wallet ledger; external IMPS/NEFT settlement is simulated
          </p>
        </div>
        <div className="text-right">
          <p className="text-[11px] text-[#82796D]">Wallet Balance</p>
          <p className="text-sm font-mono font-bold text-[#526328] dark:text-[#B1C77A]">
            ₹ {Number(balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </p>
        </div>
      </div>

      <div className="pe-card p-6 sm:p-8 space-y-5">
        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleReview} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                  Bank Account Number
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter account number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                  Confirm Account Number
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={confirmAccount}
                  onChange={(e) => setConfirmAccount(e.target.value.replace(/\D/g, ''))}
                  placeholder="Re-enter account number"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                  IFSC Code
                </label>
                <input
                  type="text"
                  maxLength={11}
                  value={ifsc}
                  onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                  placeholder="HDFC0001234"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                  Account Holder Name
                </label>
                <input
                  type="text"
                  value={holderName}
                  onChange={(e) => setHolderName(e.target.value)}
                  placeholder="Beneficiary full name"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-xs text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                Amount (INR)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xl font-bold text-[#A9876D]">
                  ₹
                </span>
                <input
                  type="number"
                  min="10"
                  step="any"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Minimum ₹10"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-xl font-bold text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>Review Transfer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        ) : (
          <form onSubmit={handleTransfer} className="space-y-5">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Edit bank details</span>
            </button>

            <div className="p-4 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-[#82796D]">Beneficiary</span>
                <span className="font-semibold text-[#343126] dark:text-[#F8F7F1]">{holderName}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#82796D]">Account / IFSC</span>
                <span className="font-mono text-[#343126] dark:text-[#F8F7F1]">
                  ••{accountNumber.slice(-4)} ({ifsc})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#82796D]">Amount</span>
                <span className="font-mono font-bold text-[#526328] dark:text-[#B1C77A]">
                  ₹ {Number(amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1.5">
                Confirm with 4-Digit MPIN
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#82796D] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  maxLength={4}
                  autoFocus
                  value={mpin}
                  onChange={(e) => setMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-center font-mono text-xl tracking-[0.4em] text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
              <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A] shrink-0" />
              <span>Authorized via Auth Service MPIN check &amp; idempotent ledger write.</span>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3.5 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
            >
              <Landmark className="w-4 h-4" />
              <span>{loading ? 'Processing...' : `Confirm Transfer ₹${Number(amount).toLocaleString('en-IN')}`}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
