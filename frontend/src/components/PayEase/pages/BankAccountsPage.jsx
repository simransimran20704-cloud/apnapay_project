import React, { useState } from 'react';
import {
  Building2,
  Plus,
  ShieldCheck,
  Trash2,
  Copy,
  Check,
  Landmark,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { getDemoLinkedBanks, saveDemoLinkedBanks } from '../utils/payeaseHelpers';

export const BankAccountsPage = ({ onNavigate }) => {
  const { auth } = useAuth();
  const [banks, setBanks] = useState(() => getDemoLinkedBanks());
  const [showForm, setShowForm] = useState(false);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const mobile = auth?.mobileNumber || '9876543210';
  const upiId = `${mobile}@apnypay`;

  const handleAddBank = (e) => {
    e.preventDefault();
    setError('');
    if (bankName.trim().length < 2) {
      setError('Enter a valid bank name.');
      return;
    }
    if (accountNumber.length < 9) {
      setError('Account number must be at least 9 digits.');
      return;
    }
    if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(ifsc.trim())) {
      setError('Enter a valid 11-character IFSC code (e.g. HDFC0001234).');
      return;
    }
    const next = [
      ...banks,
      {
        id: 'bank-' + Date.now().toString(36),
        bankName: bankName.trim(),
        accountMask: '•••• ' + accountNumber.slice(-4),
        ifsc: ifsc.trim().toUpperCase(),
        accountType: 'Savings Account',
        isPrimary: banks.length === 0,
      },
    ];
    setBanks(next);
    saveDemoLinkedBanks(next);
    setBankName('');
    setAccountNumber('');
    setIfsc('');
    setShowForm(false);
  };

  const setPrimary = (id) => {
    const next = banks.map((b) => ({ ...b, isPrimary: b.id === id }));
    setBanks(next);
    saveDemoLinkedBanks(next);
  };

  const removeBank = (id) => {
    const next = banks.filter((b) => b.id !== id);
    if (next.length > 0 && !next.some((b) => b.isPrimary)) {
      next[0].isPrimary = true;
    }
    setBanks(next);
    saveDemoLinkedBanks(next);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">Bank Accounts</h1>
            <span className="px-2.5 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[11px] font-semibold">
              Simulated Demo Storage
            </span>
          </div>
          <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
            Manage demo bank accounts locally (no external bank aggregation API configured)
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('bank-transfer')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold cursor-pointer"
        >
          <Landmark className="w-3.5 h-3.5" />
          <span>Bank Transfer</span>
        </button>
      </div>

      {/* UPI ID Card */}
      <div className="pe-card p-5 flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#82796D]">
            Active ApnyPay UPI Handle
          </p>
          <p className="text-sm font-mono font-bold text-[#343126] dark:text-[#F8F7F1] mt-0.5">
            {upiId}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard.writeText(upiId);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
          className="px-3 py-1.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] flex items-center gap-1.5 hover:border-[#B1C77A] cursor-pointer"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-[#756052]" /> : <Copy className="w-3.5 h-3.5 text-[#A9876D]" />}
          <span>{copied ? 'Copied' : 'Copy'}</span>
        </button>
      </div>

      {/* Linked Banks List */}
      <div className="space-y-3">
        {banks.map((b) => (
          <div
            key={b.id}
            className="pe-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#756052] text-white flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5 text-[#B1C77A]" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">{b.bankName}</p>
                  {b.isPrimary && (
                    <span className="px-2 py-0.5 rounded-full bg-[#B1C77A] text-[#343126] text-[10px] font-bold">
                      Primary
                    </span>
                  )}
                </div>
                <p className="text-xs font-mono text-[#82796D] dark:text-[#C8BFB3]">
                  {b.accountMask} • {b.ifsc} • {b.accountType}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {!b.isPrimary && (
                <button
                  type="button"
                  onClick={() => setPrimary(b.id)}
                  className="px-3 py-1.5 rounded-lg border border-[#E5E0D5] dark:border-[#463B32] text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] hover:border-[#B1C77A] cursor-pointer"
                >
                  Set Primary
                </button>
              )}
              {banks.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeBank(b.id)}
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  aria-label="Remove bank account"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* Add Bank Toggle / Form */}
      {!showForm ? (
        <button
          type="button"
          onClick={() => setShowForm(true)}
          className="w-full py-3.5 rounded-2xl border border-dashed border-[#A9876D] hover:border-[#756052] text-xs font-bold text-[#756052] dark:text-[#E6E8C7] flex items-center justify-center gap-2 transition cursor-pointer"
        >
          <Plus className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
          <span>Link Demo Bank Account</span>
        </button>
      ) : (
        <form onSubmit={handleAddBank} className="pe-card p-6 space-y-4">
          <h3 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
            Add Demo Bank Account
          </h3>
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={bankName}
              onChange={(e) => setBankName(e.target.value)}
              placeholder="Bank Name (e.g. ICICI Bank)"
              className="px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-xs text-[#343126] dark:text-[#F8F7F1]"
              required
            />
            <input
              type="text"
              maxLength={18}
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value.replace(/\D/g, ''))}
              placeholder="Account Number"
              className="px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-xs text-[#343126] dark:text-[#F8F7F1]"
              required
            />
            <input
              type="text"
              maxLength={11}
              value={ifsc}
              onChange={(e) => setIfsc(e.target.value.toUpperCase())}
              placeholder="IFSC (e.g. ICIC0001234)"
              className="px-3.5 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] font-mono text-xs text-[#343126] dark:text-[#F8F7F1]"
              required
            />
          </div>
          <div className="flex items-center justify-between pt-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] text-[#82796D]">
              <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
              Stored locally for demo preview only
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-4 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] text-xs font-semibold text-[#82796D] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#B1C77A] text-[#343126] text-xs font-bold cursor-pointer"
              >
                Save Account
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};
