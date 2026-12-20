import React, { useState } from 'react';
import { Copy, Check, ArrowDownLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';

export const ReceiveMoneyPage = ({ onNavigate }) => {
  const { auth, profile } = useAuth();
  const [copied, setCopied] = useState(false);
  const [requestAmount, setRequestAmount] = useState('');

  const mobile = auth?.mobileNumber || '9876543210';
  const name = profile?.name || 'ApnyPay Member';
  const upiId = `${mobile}@apnypay`;
  const qrPayload = `upi://pay?pa=${upiId}&pn=${encodeURIComponent(name)}${
    requestAmount ? `&am=${requestAmount}` : ''
  }&cu=INR`;

  const handleCopy = (val) => {
    navigator.clipboard.writeText(val);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">Receive Money</h1>
          <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
            Share your ApnyPay QR code or UPI handle to receive instant wallet transfers
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('request')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold cursor-pointer"
        >
          <ArrowDownLeft className="w-3.5 h-3.5" />
          <span>Request Money</span>
        </button>
      </div>

      <div className="pe-card p-6 sm:p-8 flex flex-col items-center text-center space-y-5">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-xs font-semibold text-[#343126] dark:text-[#E6E8C7]">
          <span className="w-6 h-6 rounded-full bg-[#756052] text-white text-[11px] font-bold flex items-center justify-center">
            {name.charAt(0).toUpperCase()}
          </span>
          <span>{name}</span>
        </div>

        {/* ApnyPay QR Graphic (Brown + Olive Green) */}
        <div className="p-5 rounded-2xl bg-[#FFFFFF] border border-[#E5E0D5] shadow-inner">
          <svg viewBox="0 0 160 160" className="w-48 h-48 text-[#343126]" fill="currentColor">
            <rect x="10" y="10" width="40" height="40" rx="6" fill="#756052" />
            <rect x="18" y="18" width="24" height="24" rx="4" fill="#FFFFFF" />
            <rect x="24" y="24" width="12" height="12" rx="2" fill="#B1C77A" />

            <rect x="110" y="10" width="40" height="40" rx="6" fill="#756052" />
            <rect x="118" y="18" width="24" height="24" rx="4" fill="#FFFFFF" />
            <rect x="124" y="24" width="12" height="12" rx="2" fill="#B1C77A" />

            <rect x="10" y="110" width="40" height="40" rx="6" fill="#756052" />
            <rect x="18" y="118" width="24" height="24" rx="4" fill="#FFFFFF" />
            <rect x="24" y="124" width="12" height="12" rx="2" fill="#B1C77A" />

            <rect x="60" y="14" width="8" height="8" rx="2" />
            <rect x="76" y="14" width="8" height="8" rx="2" />
            <rect x="92" y="14" width="8" height="8" rx="2" />
            <rect x="68" y="28" width="8" height="8" rx="2" />
            <rect x="84" y="28" width="8" height="8" rx="2" />
            <rect x="14" y="62" width="8" height="8" rx="2" />
            <rect x="14" y="78" width="8" height="8" rx="2" />
            <rect x="14" y="94" width="8" height="8" rx="2" />
            <rect x="28" y="70" width="8" height="8" rx="2" />
            <rect x="138" y="62" width="8" height="8" rx="2" />
            <rect x="138" y="78" width="8" height="8" rx="2" />
            <rect x="124" y="70" width="8" height="8" rx="2" />
            <rect x="62" y="138" width="8" height="8" rx="2" />
            <rect x="78" y="138" width="8" height="8" rx="2" />
            <rect x="94" y="138" width="8" height="8" rx="2" />

            <rect x="60" y="60" width="40" height="40" rx="10" fill="#756052" />
            <circle cx="80" cy="80" r="10" fill="#B1C77A" />
          </svg>
        </div>

        <div className="w-full max-w-sm space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-[#82796D] mb-1">
              Optional Amount Tag (INR)
            </label>
            <input
              type="number"
              min="1"
              value={requestAmount}
              onChange={(e) => setRequestAmount(e.target.value)}
              placeholder="Any amount"
              className="w-full px-3.5 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#382F27] text-center font-mono text-sm text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
              {upiId}
            </span>
            <button
              type="button"
              onClick={() => handleCopy(upiId)}
              className="px-3 py-1 rounded-lg bg-[#B1C77A] text-[#343126] text-xs font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copied' : 'Copy UPI'}</span>
            </button>
          </div>

          <p className="text-[11px] font-mono text-[#82796D] break-all">{qrPayload}</p>
        </div>

        <div className="flex items-center gap-2 text-xs text-[#82796D] dark:text-[#C8BFB3] pt-2">
          <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
          <span>Incoming transfers settle directly to wallet {mobile}</span>
        </div>
      </div>
    </div>
  );
};
