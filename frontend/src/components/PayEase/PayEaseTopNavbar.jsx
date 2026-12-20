import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  ChevronDown,
  User,
  ShieldCheck,
  LogOut,
  ArrowUpRight,
  ArrowDownLeft,
  Sparkles,
  Wifi,
  WifiOff,
  X,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useApp } from '../../context/AppContext';
import { useWallet } from '../../context/WalletContext';
import { useNotifications } from '../../context/NotificationContext';
import { authApi } from '../../api/auth';
import { PayEaseLogo } from './PayEaseLogo';

export const PayEaseTopNavbar = ({
  onOpenMobileMenu,
  onNavigate,
  onOpenNotifications,
  onSelectTransaction,
  onOpenAiAssistant,
}) => {
  const { auth, profile, logoutUser } = useAuth();
  const { theme, toggleTheme, voiceSoundboxEnabled, toggleVoiceSoundbox } = useApp();
  const { transactions } = useWallet();
  const { unreadCount } = useNotifications();

  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState('checking');

  const searchRef = useRef(null);
  const profileRef = useRef(null);

  const displayName = profile?.name || auth?.fullName || 'ApnyPay Member';
  const contactLabel = auth?.mobileNumber
    ? `+91 ${auth.mobileNumber}`
    : auth?.email || profile?.email || 'Google Account';
  const initial = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    let mounted = true;
    const check = async () => {
      try {
        await authApi.checkHealth();
        if (mounted) setBackendStatus('online');
      } catch {
        if (mounted) setBackendStatus('offline');
      }
    };
    check();
    const timer = setInterval(check, 30000);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    const handleClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) {
        setSearchOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const quickDestinations = [
    { id: 'send', label: 'Send Money', sub: 'Transfer via Mobile or UPI' },
    { id: 'request', label: 'Request Money', sub: 'Create a payment request' },
    { id: 'scan', label: 'Scan & Pay', sub: 'Scan QR code to pay' },
    { id: 'wallet', label: 'My Wallet & Add Money', sub: 'View balance & top up' },
    { id: 'banks', label: 'Bank Accounts', sub: 'Linked accounts & UPI ID' },
    { id: 'bank-transfer', label: 'Bank Transfer', sub: 'Send funds to bank account' },
    { id: 'history', label: 'Transaction History', sub: 'Full ledger & filters' },
    { id: 'bills', label: 'Recharge & Bills', sub: 'Mobile, electricity, DTH' },
    { id: 'analytics', label: 'Spending Analytics', sub: 'Live charts & insights' },
    { id: 'settings', label: 'Security & Settings', sub: 'MPIN, theme & preferences' },
  ];

  const q = query.trim().toLowerCase();
  const matchedPages = q
    ? quickDestinations.filter(
        (d) => d.label.toLowerCase().includes(q) || d.sub.toLowerCase().includes(q)
      )
    : quickDestinations.slice(0, 4);

  const matchedTxns = q
    ? (transactions || [])
        .filter(
          (t) =>
            t.transactionId?.toLowerCase().includes(q) ||
            t.with?.toLowerCase().includes(q) ||
            t.remarks?.toLowerCase().includes(q)
        )
        .slice(0, 4)
    : [];

  return (
    <header className="sticky top-0 z-20 h-16 bg-[#FFFFFF]/95 dark:bg-[#2B241E]/95 backdrop-blur-md border-b border-[#E5E0D5] dark:border-[#463B32] px-4 sm:px-6 flex items-center justify-between gap-3">
      {/* Left: Mobile Menu + Brand + Global Search */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] text-[#756052] dark:text-[#F8F7F1] hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] cursor-pointer shrink-0"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div className="lg:hidden shrink-0">
          <PayEaseLogo size="sm" />
        </div>

        {/* Global Search */}
        <div ref={searchRef} className="relative flex-1 max-w-md hidden sm:block">
          <Search className="w-4 h-4 text-[#82796D] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onFocus={() => setSearchOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setSearchOpen(true);
            }}
            placeholder="Search transactions, actions, UPI ID, or pages..."
            className="w-full pl-10 pr-8 py-2 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] text-xs sm:text-[13px] text-[#343126] dark:text-[#F8F7F1] placeholder:text-[#82796D] focus:outline-none focus:bg-white dark:focus:bg-[#2B241E] focus:border-[#B1C77A] focus:ring-2 focus:ring-[#B1C77A]/30 transition"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {searchOpen && (
            <div className="absolute left-0 right-0 mt-2 bg-[#FFFFFF] dark:bg-[#2B241E] border border-[#E5E0D5] dark:border-[#463B32] rounded-2xl shadow-xl p-2 z-50 max-h-96 overflow-y-auto">
              <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#82796D]">
                {q ? 'Quick Actions & Pages' : 'Suggested Actions'}
              </p>
              {matchedPages.length === 0 && matchedTxns.length === 0 ? (
                <p className="px-3 py-4 text-xs text-[#82796D] text-center">
                  No matching actions or transactions for "{query}"
                </p>
              ) : (
                <div className="space-y-0.5">
                  {matchedPages.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onNavigate(item.id);
                        setSearchOpen(false);
                        setQuery('');
                      }}
                      className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] flex items-center justify-between transition cursor-pointer"
                    >
                      <div>
                        <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                          {item.label}
                        </p>
                        <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">{item.sub}</p>
                      </div>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#A9876D]" />
                    </button>
                  ))}

                  {matchedTxns.length > 0 && (
                    <>
                      <p className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#82796D] border-t border-[#E5E0D5] dark:border-[#463B32] mt-1">
                        Matching Transactions
                      </p>
                      {matchedTxns.map((tx) => {
                        const isCredit = tx.type === 'CREDIT';
                        return (
                          <button
                            key={tx.transactionId}
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              setQuery('');
                              if (onSelectTransaction) onSelectTransaction(tx);
                            }}
                            className="w-full text-left px-3 py-2 rounded-xl hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] flex items-center justify-between transition cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  isCredit
                                    ? 'bg-[#E6E8C7] text-[#343126]'
                                    : 'bg-[#F8F7F1] dark:bg-[#382F27] text-[#756052] dark:text-[#E6E8C7]'
                                }`}
                              >
                                {isCredit ? (
                                  <ArrowDownLeft className="w-3.5 h-3.5" />
                                ) : (
                                  <ArrowUpRight className="w-3.5 h-3.5" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
                                  {tx.remarks || tx.with || tx.transactionId}
                                </p>
                                <p className="text-[10px] font-mono text-[#82796D]">
                                  {tx.transactionId}
                                </p>
                              </div>
                            </div>
                            <span
                              className={`text-xs font-mono font-semibold shrink-0 ${
                                isCredit
                                  ? 'text-[#556B2F] dark:text-[#B1C77A]'
                                  : 'text-[#343126] dark:text-[#F8F7F1]'
                              }`}
                            >
                              {isCredit ? '+' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                            </span>
                          </button>
                        );
                      })}
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Controls */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Live API Status Badge */}
        <div
          className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border ${
            backendStatus === 'online'
              ? 'bg-[#E6E8C7] dark:bg-[#3B4229] border-[#B1C77A] text-[#343126] dark:text-[#E6E8C7]'
              : backendStatus === 'offline'
              ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
              : 'bg-[#F8F7F1] dark:bg-[#382F27] border-[#E5E0D5] dark:border-[#463B32] text-[#82796D]'
          }`}
          title="Spring Boot Gateway & Auth/Ledger API Status"
        >
          {backendStatus === 'offline' ? (
            <WifiOff className="w-3 h-3" />
          ) : (
            <Wifi className="w-3 h-3" />
          )}
          <span>
            {backendStatus === 'online'
              ? 'Live API'
              : backendStatus === 'offline'
              ? 'API Offline'
              : 'Checking...'}
          </span>
        </div>

        {/* AI Assistant Quick Pill */}
        {onOpenAiAssistant && (
          <button
            type="button"
            onClick={onOpenAiAssistant}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#E6E8C7] hover:bg-[#B1C77A]/50 dark:bg-[#3B4229] border border-[#B1C77A]/60 text-[#343126] dark:text-[#E6E8C7] text-xs font-semibold transition cursor-pointer"
            title="AI Finance Assistant"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#756052] dark:text-[#B1C77A]" />
            <span>AI Assist</span>
          </button>
        )}

        {/* Soundbox Voice Alerts Toggle */}
        <button
          type="button"
          onClick={toggleVoiceSoundbox}
          className={`p-2 rounded-xl border transition cursor-pointer ${
            voiceSoundboxEnabled
              ? 'border-[#B1C77A] bg-[#E6E8C7]/75 dark:bg-[#3B4229] text-[#5C732C] dark:text-[#B1C77A] hover:bg-[#E6E8C7]'
              : 'border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] text-[#82796D] hover:bg-[#E6E8C7]/40'
          }`}
          aria-label="Toggle Voice Soundbox"
          title={voiceSoundboxEnabled ? 'Soundbox Voice Alerts: ON' : 'Soundbox Voice Alerts: Muted'}
        >
          {voiceSoundboxEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        {/* Theme Toggle */}
        <button
          type="button"
          onClick={toggleTheme}
          className="p-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] text-[#756052] dark:text-[#E6E8C7] hover:bg-[#E6E8C7]/60 dark:hover:bg-[#463B32] transition cursor-pointer"
          aria-label="Toggle theme"
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? (
            <Sun className="w-4 h-4 text-[#B1C77A]" />
          ) : (
            <Moon className="w-4 h-4 text-[#756052]" />
          )}
        </button>

        {/* Notifications Bell */}
        <button
          type="button"
          onClick={onOpenNotifications}
          className="relative p-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] text-[#756052] dark:text-[#E6E8C7] hover:bg-[#E6E8C7]/60 dark:hover:bg-[#463B32] transition cursor-pointer"
          aria-label="Notifications"
          title="Notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadCount > 0 && (
            <span className="absolute -top-1 -right-1 min-w-4 h-4 px-1 rounded-full bg-[#B1C77A] text-[#343126] text-[10px] font-bold flex items-center justify-center">
              {unreadCount}
            </span>
          )}
        </button>

        {/* User Profile Dropdown */}
        <div ref={profileRef} className="relative">
          <button
            type="button"
            onClick={() => setProfileOpen((v) => !v)}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] hover:bg-[#E6E8C7]/50 dark:hover:bg-[#463B32] transition cursor-pointer"
          >
            <div className="w-7 h-7 rounded-lg bg-[#756052] dark:bg-[#B1C77A] text-[#FFFFFF] dark:text-[#343126] text-xs font-bold flex items-center justify-center">
              {initial}
            </div>
            <span className="hidden md:inline text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] max-w-28 truncate">
              {displayName}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-[#82796D]" />
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-60 rounded-2xl bg-[#FFFFFF] dark:bg-[#2B241E] border border-[#E5E0D5] dark:border-[#463B32] shadow-xl p-2 z-50">
              <div className="px-3 py-2.5 border-b border-[#E5E0D5] dark:border-[#463B32]">
                <p className="text-xs font-bold text-[#343126] dark:text-[#F8F7F1] truncate">
                  {displayName}
                </p>
                <p className="text-[11px] font-mono text-[#82796D] dark:text-[#C8BFB3]">
                  {contactLabel}
                </p>
                <span className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3 text-[#756052] dark:text-[#B1C77A]" />
                  <span>{profile?.status || 'ACTIVE'}</span>
                </span>
              </div>

              <div className="py-1 space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('profile');
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[#343126] dark:text-[#F8F7F1] hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] flex items-center gap-2.5 cursor-pointer"
                >
                  <User className="w-3.5 h-3.5 text-[#A9876D]" />
                  <span>Profile Details</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    onNavigate('settings');
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-medium text-[#343126] dark:text-[#F8F7F1] hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] flex items-center gap-2.5 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-[#A9876D]" />
                  <span>Security Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setProfileOpen(false);
                    logoutUser();
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
