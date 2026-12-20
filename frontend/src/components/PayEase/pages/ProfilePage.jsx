import React from 'react';
import {
  Mail,
  Smartphone,
  ShieldCheck,
  BadgeCheck,
  Calendar,
  Building2,
  Settings,
  Wallet,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useWallet } from '../../../context/WalletContext';

export const ProfilePage = ({ onNavigate }) => {
  const { auth, profile, profileError, loadProfile } = useAuth();
  const { balance, transactions } = useWallet();

  const displayName = profile?.name || 'ApnyPay Member';
  const mobile = profile?.mobile || auth?.mobileNumber || '';
  const email = profile?.email || auth?.email || '';
  const customerId = profile?.customerId || auth?.customerId || '—';
  const status = profile?.status || 'ACTIVE';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">User Profile</h1>
        <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
          Account details synced with Customer Service
        </p>
      </div>

      {profileError && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{profileError}</span>
          </div>
          <button
            type="button"
            onClick={() => loadProfile(auth?.mobileNumber || auth?.email || auth?.customerId, auth)}
            className="px-3 py-1 rounded-lg bg-[#756052] text-white font-semibold hover:bg-[#A9876D] transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Hero Profile Card */}
      <div className="pe-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#756052] to-[#A9876D] text-white font-extrabold text-2xl flex items-center justify-center shadow-md shrink-0">
            {displayName.charAt(0).toUpperCase()}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-[#343126] dark:text-[#F8F7F1]">{displayName}</h2>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[11px] font-semibold">
                <BadgeCheck className="w-3.5 h-3.5 text-[#756052] dark:text-[#B1C77A]" />
                <span>{status}</span>
              </span>
            </div>
            <p className="text-xs font-mono text-[#82796D] dark:text-[#C8BFB3] mt-1">
              Customer ID: {customerId}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] hover:border-[#B1C77A] cursor-pointer self-start sm:self-auto"
        >
          <Settings className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
          <span>Security Settings</span>
        </button>
      </div>

      {/* Details Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="pe-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#82796D] font-medium">
            <Smartphone className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
            <span>Registered Mobile</span>
          </div>
          <p className="text-sm font-mono font-bold text-[#343126] dark:text-[#F8F7F1]">
            {mobile ? `+91 ${mobile}` : 'Not linked'}
          </p>
        </div>

        <div className="pe-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#82796D] font-medium">
            <Mail className="w-4 h-4 text-[#A9876D]" />
            <span>Email Address</span>
          </div>
          <p className="text-sm font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">{email || '—'}</p>
        </div>

        <div className="pe-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#82796D] font-medium">
            <ShieldCheck className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
            <span>UPI Handle</span>
          </div>
          <p className="text-sm font-mono font-bold text-[#343126] dark:text-[#F8F7F1]">
            {mobile ? `${mobile}@apnypay` : 'Link mobile to activate'}
          </p>
        </div>

        <div className="pe-card p-5 space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#82796D] font-medium">
            <Calendar className="w-4 h-4 text-[#A9876D]" />
            <span>Member Since</span>
          </div>
          <p className="text-sm font-semibold text-[#343126] dark:text-[#F8F7F1]">
            {profile?.createdAt
              ? new Date(profile.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })
              : 'Active Member'}
          </p>
        </div>
      </div>

      {/* Quick Account Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('wallet')}
          className="pe-card pe-card-hover p-5 text-left flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">Live Wallet Balance</p>
            <p className="text-xl font-mono font-bold text-[#343126] dark:text-[#F8F7F1] mt-1">
              ₹ {Number(balance || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </p>
          </div>
          <Wallet className="w-6 h-6 text-[#756052] dark:text-[#B1C77A]" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('history')}
          className="pe-card pe-card-hover p-5 text-left flex items-center justify-between cursor-pointer"
        >
          <div>
            <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">Total Ledger Entries</p>
            <p className="text-xl font-mono font-bold text-[#343126] dark:text-[#F8F7F1] mt-1">
              {transactions.length}
            </p>
          </div>
          <Building2 className="w-6 h-6 text-[#A9876D]" />
        </button>
      </div>
    </div>
  );
};
