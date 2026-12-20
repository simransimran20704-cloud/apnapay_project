import React, { useState } from 'react';
import {
  Wallet,
  Eye,
  EyeOff,
  Plus,
  Smartphone,
  Building2,
  CreditCard,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  ArrowRight,
  Send,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useWallet } from '../../../context/WalletContext';
import { useNotifications } from '../../../context/NotificationContext';
import { playPaymentSuccessSound } from '../../../utils/audio';
import { sanitizePositiveDecimal, validateAmount } from '../../../utils/validation';

export const WalletPage = ({ onNavigate, onSuccessReceipt }) => {
  const { auth, profile } = useAuth();
  const { balance, currency, topUpWallet, loading: walletLoading } = useWallet();
  const { addNotification } = useNotifications();

  const [showBalance, setShowBalance] = useState(true);
  const [copied, setCopied] = useState(false);

  const [amount, setAmount] = useState('1000');
  const [source, setSource] = useState('UPI');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const mobile = auth?.mobileNumber || profile?.mobile || '';
  const upiId = mobile ? `${mobile}@apnypay` : (auth?.email || '');

  const quickAmounts = [500, 1000, 2000, 5000];
  const sources = [
    { id: 'UPI', label: 'UPI Instant', desc: 'Zero fee via any UPI app', icon: Smartphone },
    { id: 'Net Banking', label: 'Net Banking', desc: 'HDFC, SBI, ICICI, Axis', icon: Building2 },
    { id: 'Debit Card', label: 'Debit / Credit Card', desc: 'Visa, Mastercard, RuPay', icon: CreditCard },
  ];

  const handleCopy = () => {
    navigator.clipboard.writeText(upiId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleAddMoney = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    const amtErr = validateAmount(amount, { min: 1, max: 100000 });
    if (amtErr) {
      setError(amtErr);
      return;
    }
    const num = parseFloat(amount);

    setSubmitting(true);
    try {
      const res = await topUpWallet({ amount: num, source });
      const txnId = res?.data?.transactionId || 'TXN-' + Date.now().toString().slice(-8);
      setSuccessMsg(`₹${num.toLocaleString('en-IN')} credited to your wallet (Ref: ${txnId}).`);
      addNotification({
        title: 'Wallet Top-Up Successful',
        desc: `₹${num.toLocaleString('en-IN')} added via ${source}`,
        type: 'CREDIT',
      });
      if (onSuccessReceipt) {
        onSuccessReceipt({
          transactionId: txnId,
          type: 'CREDIT',
          amount: num,
          with: source,
          remarks: `Top up from ${source}`,
          status: 'SUCCESS',
          timestamp: new Date().toISOString(),
        });
      }
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Top-up failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">
            My Wallet &amp; Add Money
          </h1>
          <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
            Live balance synchronized with Transaction Service
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('send')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Send Money</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-6">
          <div className="rounded-2xl bg-gradient-to-br from-[#756052] to-[#A9876D] text-white p-6 shadow-lg space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#E6E8C7] text-xs font-semibold">
                <Wallet className="w-4 h-4 text-[#B1C77A]" />
                <span>ApnyPay Primary Wallet</span>
              </div>
              <button
                type="button"
                onClick={() => setShowBalance((v) => !v)}
                className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                aria-label="Toggle balance visibility"
              >
                {showBalance ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
            </div>

            <div>
              <p className="text-xs text-[#E6E8C7]">Available Balance ({currency})</p>
              <p className="text-3xl font-extrabold font-mono mt-1">
                {walletLoading && balance === 0
                  ? 'Loading...'
                  : showBalance
                  ? `₹ ${Number(balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}`
                  : '₹ ••••••'}
              </p>
            </div>

            <div className="p-3 rounded-xl bg-black/15 border border-white/15 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-wider text-[#E6E8C7]">UPI Handle</p>
                <p className="text-xs font-mono font-semibold truncate">{upiId}</p>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="px-2.5 py-1 rounded-lg bg-[#B1C77A] text-[#343126] text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
          </div>

          {/* Virtual Card Preview */}
          <div className="pe-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
                Virtual RuPay Card
              </h3>
              <span className="px-2 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[10px] font-semibold">
                Simulated Preview
              </span>
            </div>
            <div className="rounded-2xl bg-gradient-to-r from-[#343126] via-[#5a4a3f] to-[#756052] text-white p-5 space-y-4">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#B1C77A]">ApnyPay Digital</span>
                <span className="font-bold">RuPay</span>
              </div>
              <p className="font-mono text-base tracking-widest">4821 •••• •••• 5678</p>
              <div className="flex items-center justify-between text-[11px] text-[#E6E8C7]">
                <span>{profile?.name || 'ApnyPay Member'}</span>
                <span>VALID THRU 09/29</span>
              </div>
            </div>
          </div>
        </div>

        {/* Real Add Money Form */}
        <div className="lg:col-span-7 pe-card p-6">
          <div className="flex items-center gap-2.5 mb-5">
            <div className="w-9 h-9 rounded-xl bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#B1C77A] flex items-center justify-center">
              <Plus className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#343126] dark:text-[#F8F7F1]">
                Add Money to Wallet
              </h2>
              <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
                Credits your real MySQL wallet via POST /transaction/wallet/topup
              </p>
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-start gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="mb-4 p-3 rounded-xl bg-[#E6E8C7] dark:bg-[#3B4229] border border-[#B1C77A] flex items-start gap-2 text-xs text-[#343126] dark:text-[#E6E8C7]">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <form onSubmit={handleAddMoney} className="space-y-5">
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
                  onChange={(e) => setAmount(sanitizePositiveDecimal(e.target.value))}
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-2xl font-mono font-bold text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A] focus:ring-2 focus:ring-[#B1C77A]/30"
                  required
                />
              </div>

              <div className="grid grid-cols-4 gap-2 mt-2.5">
                {quickAmounts.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => setAmount(String(q))}
                    className={`py-2 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      amount === String(q)
                        ? 'bg-[#B1C77A] text-[#343126] border-transparent font-bold'
                        : 'bg-[#F8F7F1] dark:bg-[#382F27] text-[#343126] dark:text-[#F8F7F1] border-[#E5E0D5] dark:border-[#463B32] hover:border-[#B1C77A]'
                    }`}
                  >
                    +₹{q}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] mb-2">
                Funding Source (Simulated External Rail)
              </label>
              <div className="space-y-2">
                {sources.map((s) => {
                  const Icon = s.icon;
                  const active = source === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSource(s.id)}
                      className={`w-full p-3 rounded-xl border flex items-center justify-between text-left transition cursor-pointer ${
                        active
                          ? 'border-[#B1C77A] bg-[#E6E8C7]/60 dark:bg-[#3B4229]'
                          : 'border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] hover:border-[#A9876D]'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                            active
                              ? 'bg-[#B1C77A] text-[#343126]'
                              : 'bg-[#F8F7F1] dark:bg-[#2B241E] text-[#756052] dark:text-[#E6E8C7]'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#343126] dark:text-[#F8F7F1]">{s.label}</p>
                          <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">{s.desc}</p>
                        </div>
                      </div>
                      {active && <CheckCircle2 className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
              <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A] shrink-0" />
              <span>Instant credit to your MySQL wallet balance with unique transaction ID.</span>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] font-bold text-sm flex items-center justify-center gap-2 transition disabled:opacity-50 cursor-pointer shadow-sm"
            >
              <span>{submitting ? 'Adding Money...' : `Add ₹${amount || '0'} to Wallet`}</span>
              {!submitting && <ArrowRight className="w-4 h-4" />}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
