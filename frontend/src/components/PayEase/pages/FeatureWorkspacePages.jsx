import React, { useState, useMemo } from 'react';
import {
  ArrowDownLeft,
  ScanLine,
  Zap,
  Smartphone,
  Tv,
  Car,
  Flame,
  Droplet,
  PieChart,
  Send,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  TrendingUp,
  TrendingDown,
  Lock,
} from 'lucide-react';
import { useWallet } from '../../../context/WalletContext';
import { useAuth } from '../../../context/AuthContext';
import { useNotifications } from '../../../context/NotificationContext';
import { authApi } from '../../../api/auth';
import { computeTransactionStats } from '../utils/payeaseHelpers';
import { playPaymentSuccessSound } from '../../../utils/audio';
import { validateMobile } from '../../../utils/validation';

/* ---------------- 1. REQUEST MONEY PAGE ---------------- */
export const RequestMoneyPage = () => {
  const { addNotification, notifications } = useNotifications();
  const [fromMobile, setFromMobile] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleRequest = (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!/^\d{10}$/.test(fromMobile)) {
      setError('Enter a valid 10-digit payer mobile number.');
      return;
    }
    const num = parseFloat(amount);
    if (Number.isNaN(num) || num <= 0) {
      setError('Enter a valid positive amount.');
      return;
    }
    addNotification({
      title: `Payment Request Sent (₹${num.toLocaleString('en-IN')})`,
      desc: `Requested ₹${num.toLocaleString('en-IN')} from +91 ${fromMobile}${note ? ` — "${note}"` : ''}`,
      type: 'REQUEST',
      amount: num,
      status: 'PENDING',
    });
    setSuccess(`In-app request for ₹${num.toLocaleString('en-IN')} created for +91 ${fromMobile}.`);
    setFromMobile('');
    setAmount('');
    setNote('');
  };

  const requestItems = (notifications || []).filter((n) => n.type === 'REQUEST');

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">Request Money</h1>
          <span className="px-2.5 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[11px] font-semibold">
            Simulated Collect Request
          </span>
        </div>
        <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
          Create local payment reminders (no external UPI collect API available)
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleRequest} className="lg:col-span-7 pe-card p-6 space-y-4">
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

          <div>
            <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
              Request From (Mobile Number)
            </label>
            <input
              type="tel"
              maxLength={10}
              value={fromMobile}
              onChange={(e) => setFromMobile(e.target.value.replace(/\D/g, ''))}
              placeholder="e.g. 9123456780"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
              Amount (INR)
            </label>
            <input
              type="number"
              min="1"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="500"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-lg font-bold text-[#343126] dark:text-[#F8F7F1]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
              Reason / Note
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Dinner bill split"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-xs text-[#343126] dark:text-[#F8F7F1]"
            />
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            <ArrowDownLeft className="w-4 h-4" />
            <span>Send Collect Request</span>
          </button>
        </form>

        <div className="lg:col-span-5 pe-card p-6 space-y-3">
          <h2 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">Recent Requests</h2>
          {requestItems.length === 0 ? (
            <p className="text-xs text-[#82796D] py-8 text-center">No active payment requests.</p>
          ) : (
            <div className="space-y-2.5">
              {requestItems.slice(0, 5).map((r) => (
                <div
                  key={r.id}
                  className="p-3 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32]"
                >
                  <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">{r.title}</p>
                  <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3] mt-0.5">{r.desc}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ---------------- 2. SCAN & PAY PAGE ---------------- */
export const ScanPayPage = ({ onPrefillSend }) => {
  const [qrInput, setQrInput] = useState('');
  const [error, setError] = useState('');

  const sampleMerchants = [
    { label: 'Rahul Verma', payload: 'upi://pay?pa=9123456780@apnypay&pn=Rahul%20Verma' },
    { label: 'Priya Singh', payload: 'upi://pay?pa=9811223344@apnypay&pn=Priya%20Singh' },
  ];

  const handleParse = (raw) => {
    setError('');
    const text = (raw || qrInput).trim();
    const digitsMatch = text.match(/(\d{10})/);
    if (!digitsMatch) {
      setError('Invalid QR payload. Enter a valid 10-digit mobile number or UPI QR string containing a mobile number.');
      return;
    }
    onPrefillSend(digitsMatch[1]);
  };

  return (
    <div className="max-w-xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">Scan &amp; Pay</h1>
        <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
          Parse an ApnyPay UPI QR payload or select a verified test merchant QR to launch Send Money
        </p>
      </div>

      <div className="pe-card p-6 space-y-5">
        <div className="h-44 rounded-2xl bg-[#756052] text-white flex flex-col items-center justify-center relative overflow-hidden border border-[#A9876D]">
          <ScanLine className="w-12 h-12 text-[#B1C77A] mb-2 animate-pulse" />
          <p className="text-xs font-semibold text-[#F8F7F1]">QR Camera Preview (Simulated Scanner)</p>
          <p className="text-[11px] text-[#E6E8C7] mt-0.5">
            Paste a QR payload below or pick a test QR
          </p>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
            QR Payload / UPI String
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={qrInput}
              onChange={(e) => setQrInput(e.target.value)}
              placeholder="upi://pay?pa=9123456780@apnypay"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-xs text-[#343126] dark:text-[#F8F7F1]"
            />
            <button
              type="button"
              onClick={() => handleParse()}
              className="px-4 py-2.5 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold cursor-pointer"
            >
              Proceed
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-[#E5E0D5] dark:border-[#463B32]">
          <p className="text-[11px] font-semibold text-[#82796D] dark:text-[#C8BFB3] mb-2">
            Quick Test QR Payloads
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {sampleMerchants.map((m) => (
              <button
                key={m.label}
                type="button"
                onClick={() => handleParse(m.payload)}
                className="p-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] hover:border-[#B1C77A] text-left cursor-pointer"
              >
                <p className="text-xs font-bold text-[#343126] dark:text-[#F8F7F1]">{m.label}</p>
                <p className="text-[10px] font-mono text-[#82796D] truncate mt-0.5">{m.payload}</p>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ---------------- 3. RECHARGE & BILLS PAGE ---------------- */
export const RechargeBillsPage = ({ onSuccessReceipt }) => {
  const { auth } = useAuth();
  const { balance, sendMoney } = useWallet();
  const { addNotification } = useNotifications();

  const [category, setCategory] = useState('MOBILE');
  const [biller, setBiller] = useState('Jio Prepaid');
  const [consumerId, setConsumerId] = useState('');
  const [amount, setAmount] = useState('299');
  const [mpin, setMpin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const categories = [
    {
      id: 'MOBILE',
      label: 'Mobile',
      icon: Smartphone,
      defaultBiller: 'Jio Prepaid',
      fieldLabel: 'Mobile Number',
      placeholder: '10-digit mobile number',
      minDigits: 10,
      maxDigits: 10,
    },
    {
      id: 'ELECTRICITY',
      label: 'Electricity',
      icon: Zap,
      defaultBiller: 'Tata Power',
      fieldLabel: 'Consumer / CA Number',
      placeholder: '6-16 digit consumer number',
      minDigits: 6,
      maxDigits: 16,
    },
    {
      id: 'DTH',
      label: 'DTH',
      icon: Tv,
      defaultBiller: 'Tata Play',
      fieldLabel: 'Subscriber ID',
      placeholder: '8-12 digit subscriber ID',
      minDigits: 8,
      maxDigits: 12,
    },
    {
      id: 'FASTAG',
      label: 'FASTag',
      icon: Car,
      defaultBiller: 'NHAI FASTag',
      fieldLabel: 'FASTag / Consumer ID',
      placeholder: '8-16 digit tag ID',
      minDigits: 8,
      maxDigits: 16,
    },
    {
      id: 'GAS',
      label: 'Piped Gas',
      icon: Flame,
      defaultBiller: 'Mahanagar Gas',
      fieldLabel: 'BP / Consumer Number',
      placeholder: '6-14 digit consumer number',
      minDigits: 6,
      maxDigits: 14,
    },
    {
      id: 'WATER',
      label: 'Water',
      icon: Droplet,
      defaultBiller: 'Municipal Water',
      fieldLabel: 'KNO / Consumer Number',
      placeholder: '6-14 digit consumer number',
      minDigits: 6,
      maxDigits: 14,
    },
  ];

  const activeCategory = categories.find((c) => c.id === category) || categories[0];

  const handlePayBill = async (e) => {
    e.preventDefault();
    setError('');
    const cleanedConsumerId = consumerId.replace(/\D/g, '');
    if (category === 'MOBILE') {
      const mobileErr = validateMobile(cleanedConsumerId);
      if (mobileErr) {
        setError(mobileErr);
        return;
      }
    } else if (
      cleanedConsumerId.length < activeCategory.minDigits ||
      cleanedConsumerId.length > activeCategory.maxDigits
    ) {
      setError(
        `${activeCategory.fieldLabel} must be ${activeCategory.minDigits}-${activeCategory.maxDigits} numeric digits.`
      );
      return;
    }
    const num = parseFloat(amount);
    if (Number.isNaN(num) || num <= 0) {
      setError('Enter a valid bill amount.');
      return;
    }
    if (num > balance) {
      setError(`Insufficient wallet balance (Available: ₹${Number(balance).toFixed(2)}).`);
      return;
    }
    if (!/^\d{4}$/.test(mpin)) {
      setError('Enter your 4-digit security MPIN to authorize.');
      return;
    }

    setLoading(true);
    try {
      const res = await sendMoney({
        toMobile: `BILL-${biller.replace(/\s+/g, '-').toUpperCase()}`,
        amount: num,
        remarks: `${category} Bill (${biller} • ${consumerId.trim()})`,
        mpin,
        transferType: 'BILL_SIM',
      });
      const txnId = res?.data?.transactionId || 'TXN-BILL' + Date.now().toString().slice(-6);
      addNotification({
        title: `${category} Payment Successful`,
        desc: `Paid ₹${num.toLocaleString('en-IN')} to ${biller}`,
        type: 'DEBIT',
      });
      setMpin('');
      setConsumerId('');
      if (onSuccessReceipt) {
        onSuccessReceipt({
          transactionId: txnId,
          type: 'DEBIT',
          amount: num,
          with: biller,
          remarks: `${category} Bill (${consumerId.trim()})`,
          status: 'SUCCESS',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Bill payment failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">
            Recharge &amp; Bills
          </h1>
          <span className="px-2.5 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[11px] font-semibold">
            Demo Biller • Real Wallet Debit
          </span>
        </div>
        <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
          Debits your live MySQL wallet; external BBPS biller integration is simulated
        </p>
      </div>

      <div className="pe-card p-6 space-y-5">
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
          {categories.map((c) => {
            const Icon = c.icon;
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  setCategory(c.id);
                  setBiller(c.defaultBiller);
                  setConsumerId('');
                  setError('');
                }}
                className={`p-3 rounded-xl border flex flex-col items-center gap-1.5 text-xs font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#B1C77A] text-[#343126] border-transparent font-bold'
                    : 'bg-[#F8F7F1] dark:bg-[#382F27] text-[#343126] dark:text-[#F8F7F1] border-[#E5E0D5] dark:border-[#463B32]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{c.label}</span>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handlePayBill} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                Operator / Biller
              </label>
              <input
                type="text"
                value={biller}
                onChange={(e) => setBiller(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-xs text-[#343126] dark:text-[#F8F7F1]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                {activeCategory.fieldLabel}
              </label>
              <input
                type="tel"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={activeCategory.maxDigits}
                value={consumerId}
                onChange={(e) => {
                  const digitsOnly = e.target.value
                    .replace(/\D/g, '')
                    .slice(0, activeCategory.maxDigits);
                  setConsumerId(digitsOnly);
                  if (error) setError('');
                }}
                placeholder={activeCategory.placeholder}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-xs text-[#343126] dark:text-[#F8F7F1]"
                required
              />
              <p className="mt-1 text-[10px] text-[#82796D] dark:text-[#C8BFB3]">
                {activeCategory.minDigits === activeCategory.maxDigits
                  ? `Digits only • ${consumerId.length}/${activeCategory.maxDigits}`
                  : `Digits only (${activeCategory.minDigits}-${activeCategory.maxDigits}) • ${consumerId.length}/${activeCategory.maxDigits}`}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                Amount (INR)
              </label>
              <input
                type="number"
                min="1"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm font-bold text-[#343126] dark:text-[#F8F7F1]"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-1">
                Confirm 4-Digit MPIN
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#82796D] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  maxLength={4}
                  value={mpin}
                  onChange={(e) => setMpin(e.target.value.replace(/\D/g, ''))}
                  placeholder="••••"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-sm text-[#343126] dark:text-[#F8F7F1]"
                  required
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{loading ? 'Processing Bill...' : `Pay ₹${amount || '0'}`}</span>
          </button>
        </form>
      </div>
    </div>
  );
};

/* ---------------- 4. SPENDING ANALYTICS PAGE ---------------- */
export const AnalyticsPage = () => {
  const { transactions, balance } = useWallet();
  const stats = useMemo(() => computeTransactionStats(transactions), [transactions]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">
          Spending Analytics
        </h1>
        <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
          Computed dynamically from {transactions.length} real MySQL ledger transactions
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="pe-card p-5">
          <div className="flex items-center gap-2 text-xs text-[#82796D] dark:text-[#C8BFB3]">
            <TrendingDown className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
            <span>Total Credits</span>
          </div>
          <p className="text-2xl font-mono font-bold text-[#526328] dark:text-[#B1C77A] mt-1">
            +₹{stats.totalCredit.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="pe-card p-5">
          <div className="flex items-center gap-2 text-xs text-[#82796D] dark:text-[#C8BFB3]">
            <TrendingUp className="w-4 h-4 text-[#A9876D]" />
            <span>Total Debits</span>
          </div>
          <p className="text-2xl font-mono font-bold text-[#343126] dark:text-[#F8F7F1] mt-1">
            -₹{stats.totalDebit.toLocaleString('en-IN')}
          </p>
        </div>

        <div className="pe-card p-5">
          <div className="flex items-center gap-2 text-xs text-[#82796D] dark:text-[#C8BFB3]">
            <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
            <span>Current Balance</span>
          </div>
          <p className="text-2xl font-mono font-bold text-[#343126] dark:text-[#F8F7F1] mt-1">
            ₹{Number(balance || 0).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      <div className="pe-card p-6 space-y-4">
        <div className="flex items-center gap-2">
          <PieChart className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
          <h2 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
            Debit Breakdown by Category
          </h2>
        </div>

        {stats.categories.length === 0 ? (
          <p className="text-xs text-[#82796D] py-8 text-center">
            No debit transactions recorded yet.
          </p>
        ) : (
          <div className="space-y-4">
            {stats.categories.map((cat) => (
              <div key={cat.name} className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="font-semibold text-[#343126] dark:text-[#F8F7F1]">
                    {cat.name}
                  </span>
                  <span className="font-mono font-semibold text-[#82796D] dark:text-[#C8BFB3]">
                    ₹{cat.amount.toLocaleString('en-IN')} ({cat.percent}%)
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-[#F8F7F1] dark:bg-[#382F27] overflow-hidden border border-[#E5E0D5] dark:border-[#463B32]">
                  <div
                    style={{ width: `${Math.max(4, cat.percent)}%` }}
                    className="h-full rounded-full bg-gradient-to-r from-[#756052] to-[#B1C77A]"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
