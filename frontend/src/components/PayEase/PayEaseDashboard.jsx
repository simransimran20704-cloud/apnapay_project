import React, { useState, useEffect, useMemo } from 'react';
import {
  Eye,
  EyeOff,
  Send,
  ArrowDownLeft,
  ScanLine,
  Plus,
  Building2,
  Copy,
  Check,
  RefreshCw,
  AlertCircle,
  ArrowUpRight,
  Clock,
  ShieldCheck,
  Bell,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  Wallet,
  Sparkles,
  CheckCircle2,
  Activity,
  Receipt,
  Landmark,
  Users,
  Gift,
  HelpCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import { useApp } from '../../context/AppContext';
import { useNotifications } from '../../context/NotificationContext';
import { authApi } from '../../api/auth';
import { transactionApi } from '../../api/transaction';
import {
  getDemoLinkedBanks,
  computeTransactionStats,
  formatTxnDate,
} from './utils/payeaseHelpers';

export const PayEaseDashboard = ({
  onNavigate,
  onOpenTopUp,
  onSelectTransaction,
  onOpenNotifications,
  onLaunchSuite,
}) => {
  const { auth, profile } = useAuth();
  const { balance, currency, transactions, loading, error, refreshAll } = useWallet();
  const { incognitoMode } = useApp();
  const { notifications, unreadCount } = useNotifications();

  const [showBalance, setShowBalance] = useState(true);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [linkedBanks] = useState(() => getDemoLinkedBanks());
  const [serviceHealth, setServiceHealth] = useState({
    auth: 'checking',
    ledger: 'checking',
  });

  const displayName = profile?.name || 'ApnyPay Member';
  const mobile = auth?.mobileNumber || profile?.mobile || '';
  const upiId = mobile ? `${mobile}@apnypay` : (auth?.email || '');

  const hour = new Date().getHours();
  const greeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  useEffect(() => {
    let active = true;
    const checkHealth = async () => {
      const results = await Promise.allSettled([
        authApi.checkHealth(),
        transactionApi.checkHealth(),
      ]);
      if (!active) return;
      setServiceHealth({
        auth: results[0].status === 'fulfilled' ? 'up' : 'down',
        ledger: results[1].status === 'fulfilled' ? 'up' : 'down',
      });
    };
    checkHealth();
    return () => {
      active = false;
    };
  }, []);

  const stats = useMemo(() => computeTransactionStats(transactions), [transactions]);
  const recentTxns = (transactions || []).slice(0, 5);
  const maxDaily = Math.max(
    100,
    ...stats.dailySeries.map((d) => Math.max(d.debit, d.credit))
  );

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(upiId);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  const balanceVisible = showBalance && !incognitoMode;

  return (
    <div className="space-y-6">
      {/* 1. Welcome Banner (Brown #756052 -> #A9876D + Olive Green CTA) */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#756052] via-[#896D59] to-[#A9876D] text-[#FFFFFF] p-6 sm:p-7 shadow-lg shadow-[#756052]/15">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full bg-white/15 border border-[#E6E8C7]/30 text-[11px] font-medium text-[#E6E8C7]">
              <ShieldCheck className="w-3.5 h-3.5 text-[#B1C77A]" />
              <span>ApnyPay Verified Account • {profile?.customerId || 'Active'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {greeting}, {displayName}
            </h1>
            <p className="text-xs sm:text-sm text-[#F8F7F1]/90 max-w-xl">
              Manage your wallet, transfers, and bills in one place.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold transition shadow-md cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              <span>Scan &amp; Pay</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('receive')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-[#E6E8C7]/35 text-[#FFFFFF] text-xs font-semibold transition cursor-pointer"
            >
              <ArrowDownLeft className="w-4 h-4 text-[#E6E8C7]" />
              <span>Receive QR</span>
            </button>
          </div>
        </div>
        <div className="absolute -right-12 -top-16 w-56 h-56 rounded-full bg-[#B1C77A]/20 blur-3xl pointer-events-none" />
      </section>

      {/* Error banner if live wallet fetch failed */}
      {error && (
        <div className="rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 px-4 py-3 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={refreshAll}
            className="px-3 py-1 rounded-lg bg-[#756052] text-white font-semibold hover:bg-[#A9876D] transition cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* 2. Wallet Balance Card + 4 Quick Action Buttons */}
      <section className="pe-card p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#82796D] dark:text-[#C8BFB3]">
                Available Wallet Balance
              </span>
              <button
                type="button"
                onClick={() => setShowBalance((v) => !v)}
                className="p-1 rounded-lg text-[#82796D] hover:text-[#343126] dark:hover:text-[#F8F7F1] hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] transition cursor-pointer"
                aria-label={balanceVisible ? 'Hide balance' : 'Show balance'}
                title={balanceVisible ? 'Hide balance' : 'Show balance'}
              >
                {balanceVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={refreshAll}
                className="p-1 rounded-lg text-[#82796D] hover:text-[#756052] dark:hover:text-[#B1C77A] hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] transition cursor-pointer"
                title="Refresh live balance"
                aria-label="Refresh live balance"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {loading && balance === 0 ? (
              <div className="h-9 w-48 rounded-xl bg-[#E6E8C7]/60 dark:bg-[#382F27] animate-pulse" />
            ) : (
              <div className="flex items-baseline gap-2.5">
                <span className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#343126] dark:text-[#F8F7F1] font-mono">
                  {balanceVisible
                    ? `₹ ${Number(balance || 0).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                        maximumFractionDigits: 2,
                      })}`
                    : '₹ ••••••'}
                </span>
                <span className="text-xs font-semibold text-[#82796D] uppercase">{currency}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-xs text-[#82796D] dark:text-[#C8BFB3]">
              <span className="inline-flex items-center gap-1.5 font-mono bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] px-2.5 py-1 rounded-lg text-[#343126] dark:text-[#F8F7F1]">
                <span>UPI: {upiId}</span>
                <button
                  type="button"
                  onClick={handleCopyUpi}
                  className="text-[#756052] dark:text-[#B1C77A] hover:opacity-80 cursor-pointer"
                  aria-label="Copy UPI ID"
                >
                  {copiedUpi ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </span>
              <span className="text-[#A9876D]">•</span>
              <span>ApnyPay Wallet</span>
            </div>
          </div>

          {/* 4 Required Quick Actions */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('send')}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>Send Money</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('receive')}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#E6E8C7] hover:bg-[#d9ddb6] dark:bg-[#3B4229] dark:hover:bg-[#495234] border border-[#B1C77A]/50 text-[#343126] dark:text-[#E6E8C7] text-xs font-bold transition cursor-pointer"
            >
              <ArrowDownLeft className="w-4 h-4" />
              <span>Receive Money</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('scan')}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#756052] hover:bg-[#645245] text-[#FFFFFF] text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <ScanLine className="w-4 h-4 text-[#E6E8C7]" />
              <span>Scan &amp; Pay</span>
            </button>

            <button
              type="button"
              onClick={onOpenTopUp}
              className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#A9876D] hover:bg-[#96765d] text-[#FFFFFF] text-xs font-bold transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#E6E8C7]" />
              <span>Add Money</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2B. Essential Services Strip */}
      <section className="pe-card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold text-[#343126] dark:text-[#F8F7F1]">
            Services
          </h2>
          <span className="text-[11px] text-[#82796D] dark:text-[#C8BFB3]">
            Quick access
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {[
            { label: 'Recharge & Bills', icon: Receipt, onClick: () => onNavigate('bills') },
            { label: 'Bank Transfer', icon: Landmark, onClick: () => onNavigate('bank-transfer') },
            { label: 'Request Money', icon: ArrowDownLeft, onClick: () => onNavigate('request') },
            {
              label: 'Split & Goals',
              icon: Users,
              onClick: () => (onLaunchSuite ? onLaunchSuite('social') : onNavigate('analytics')),
            },
            {
              label: 'Rewards & Offers',
              icon: Gift,
              onClick: () => (onLaunchSuite ? onLaunchSuite('merchant') : onNavigate('history')),
            },
            {
              label: 'Help & Disputes',
              icon: HelpCircle,
              onClick: () => (onLaunchSuite ? onLaunchSuite('disputes') : onNavigate('settings')),
            },
          ].map((svc) => {
            const Icon = svc.icon;
            return (
              <button
                key={svc.label}
                type="button"
                onClick={svc.onClick}
                className="flex items-center gap-2.5 px-3 py-2.5 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] hover:bg-[#E6E8C7]/60 dark:hover:bg-[#463B32] border border-[#E5E0D5] dark:border-[#463B32] text-left transition cursor-pointer"
              >
                <span className="w-8 h-8 rounded-lg bg-[#E6E8C7] dark:bg-[#3B4229] flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-[#756052] dark:text-[#B1C77A]" />
                </span>
                <span className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
                  {svc.label}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Main Analytics + Recent Transactions Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Spending Overview Chart (7 cols) */}
        <section className="xl:col-span-7 pe-card pe-card-hover p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <div>
                <h2 className="text-base font-bold text-[#343126] dark:text-[#F8F7F1]">
                  Spending Overview
                </h2>
                <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
                  7-day credit and debit summary
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-[#756052] dark:text-[#B1C77A] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>Full Analytics</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Summary KPIs */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              <div className="p-3.5 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#82796D] dark:text-[#C8BFB3]">
                  <TrendingDown className="w-3.5 h-3.5 text-[#756052] dark:text-[#B1C77A]" />
                  <span>Total Credits</span>
                </div>
                <p className="mt-1 text-sm sm:text-base font-bold font-mono text-[#526328] dark:text-[#B1C77A]">
                  +₹{stats.totalCredit.toLocaleString('en-IN')}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#82796D] dark:text-[#C8BFB3]">
                  <TrendingUp className="w-3.5 h-3.5 text-[#A9876D]" />
                  <span>Total Debits</span>
                </div>
                <p className="mt-1 text-sm sm:text-base font-bold font-mono text-[#343126] dark:text-[#F8F7F1]">
                  -₹{stats.totalDebit.toLocaleString('en-IN')}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32]">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#82796D] dark:text-[#C8BFB3]">
                  <Activity className="w-3.5 h-3.5 text-[#756052] dark:text-[#E6E8C7]" />
                  <span>Ledger Entries</span>
                </div>
                <p className="mt-1 text-sm sm:text-base font-bold font-mono text-[#343126] dark:text-[#F8F7F1]">
                  {transactions.length}
                </p>
              </div>
            </div>

            {/* 7-Day Bar Chart */}
            {loading && transactions.length === 0 ? (
              <div className="h-44 rounded-xl bg-[#E6E8C7]/40 dark:bg-[#382F27] animate-pulse" />
            ) : transactions.length === 0 ? (
              <div className="h-44 rounded-xl border border-dashed border-[#A9876D]/40 flex flex-col items-center justify-center text-center p-4">
                <Sparkles className="w-6 h-6 text-[#A9876D] mb-2" />
                <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                  No spending history yet
                </p>
                <p className="text-[11px] text-[#82796D] mt-0.5">
                  Add money or make a transfer to see your activity.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex items-end justify-between gap-2 h-36 pt-4 px-2 border-b border-[#E5E0D5] dark:border-[#463B32]">
                  {stats.dailySeries.map((day) => {
                    const creditH = Math.max(4, Math.round((day.credit / maxDaily) * 100));
                    const debitH = Math.max(4, Math.round((day.debit / maxDaily) * 100));
                    return (
                      <div key={day.key} className="flex-1 flex flex-col items-center gap-1.5 h-full justify-end">
                        <div className="w-full flex items-end justify-center gap-1 h-24">
                          <div
                            style={{ height: `${day.credit > 0 ? creditH : 4}%` }}
                            className={`w-2.5 sm:w-3 rounded-t-md transition-all ${
                              day.credit > 0
                                ? 'bg-[#B1C77A]'
                                : 'bg-[#E6E8C7]/70 dark:bg-[#382F27]'
                            }`}
                            title={`${day.label} Credits: ₹${day.credit.toLocaleString('en-IN')}`}
                          />
                          <div
                            style={{ height: `${day.debit > 0 ? debitH : 4}%` }}
                            className={`w-2.5 sm:w-3 rounded-t-md transition-all ${
                              day.debit > 0
                                ? 'bg-[#756052]'
                                : 'bg-[#E6E8C7]/70 dark:bg-[#382F27]'
                            }`}
                            title={`${day.label} Debits: ₹${day.debit.toLocaleString('en-IN')}`}
                          />
                        </div>
                        <span className="text-[10px] font-medium text-[#82796D] dark:text-[#C8BFB3] pb-1">
                          {day.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Legend & Top Category */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex items-center gap-4 text-[#82796D] dark:text-[#C8BFB3]">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#B1C77A]" />
                      Credits
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-xs bg-[#756052]" />
                      Debits
                    </span>
                  </div>
                  {stats.categories[0] && (
                    <span className="text-[#82796D] dark:text-[#C8BFB3] font-medium">
                      Top category:{' '}
                      <strong className="text-[#343126] dark:text-[#F8F7F1]">
                        {stats.categories[0].name} ({stats.categories[0].percent}%)
                      </strong>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Recent Transactions (5 cols) */}
        <section className="xl:col-span-5 pe-card pe-card-hover p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-[#343126] dark:text-[#F8F7F1]">
                  Recent Transactions
                </h2>
                <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
                  Your latest wallet transactions
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('history')}
                className="text-xs font-semibold text-[#756052] dark:text-[#B1C77A] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>View All</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {loading && recentTxns.length === 0 ? (
              <div className="space-y-3">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-14 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] animate-pulse"
                  />
                ))}
              </div>
            ) : recentTxns.length === 0 ? (
              <div className="py-12 text-center border border-dashed border-[#A9876D]/40 rounded-xl">
                <Clock className="w-7 h-7 text-[#A9876D] mx-auto mb-2" />
                <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]">
                  No transactions yet
                </p>
                <p className="text-[11px] text-[#82796D] mt-1 mb-3">
                  Your payments and top-ups will appear here.
                </p>
                <button
                  type="button"
                  onClick={onOpenTopUp}
                  className="px-3.5 py-1.5 rounded-lg bg-[#B1C77A] text-[#343126] text-xs font-bold hover:bg-[#a2ba69] transition cursor-pointer"
                >
                  Add Money
                </button>
              </div>
            ) : (
              <div className="divide-y divide-[#E5E0D5] dark:divide-[#463B32]">
                {recentTxns.map((tx) => {
                  const isCredit = tx.type === 'CREDIT';
                  const title = tx.remarks || tx.with || (isCredit ? 'Wallet Credit' : 'Transfer');
                  return (
                    <button
                      key={tx.transactionId}
                      type="button"
                      onClick={() => onSelectTransaction && onSelectTransaction(tx)}
                      className="w-full py-3 px-2 -mx-2 rounded-xl hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] flex items-center justify-between gap-3 text-left transition cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                            isCredit
                              ? 'bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7]'
                              : 'bg-[#F8F7F1] dark:bg-[#382F27] text-[#756052] dark:text-[#E6E8C7] border border-[#E5E0D5] dark:border-[#463B32]'
                          }`}
                        >
                          {isCredit ? (
                            <ArrowDownLeft className="w-4 h-4" />
                          ) : (
                            <ArrowUpRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
                            {title}
                          </p>
                          <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3] truncate">
                            {tx.with ? `${tx.with} • ` : ''}
                            {formatTxnDate(tx.timestamp)}
                          </p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`text-xs font-bold font-mono ${
                            isCredit
                              ? 'text-[#526328] dark:text-[#B1C77A]'
                              : 'text-[#343126] dark:text-[#F8F7F1]'
                          }`}
                        >
                          {isCredit ? '+' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                        </p>
                        <span className="inline-block text-[10px] font-semibold text-[#756052] dark:text-[#B1C77A]">
                          {tx.status || 'SUCCESS'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 4. Linked Bank Accounts + Notifications & Payment Status Indicators */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Linked Bank Accounts Section */}
        <section className="pe-card pe-card-hover p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-[#343126] dark:text-[#F8F7F1]">
                  Linked Bank Accounts
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-[#E6E8C7] dark:bg-[#3B4229] text-[#343126] dark:text-[#E6E8C7] text-[10px] font-semibold">
                  Simulated Demo
                </span>
              </div>
              <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
                Demo accounts for local testing
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('banks')}
              className="text-xs font-semibold text-[#756052] dark:text-[#B1C77A] hover:underline cursor-pointer"
            >
              Manage
            </button>
          </div>

          <div className="space-y-3">
            {linkedBanks.map((bank) => (
              <div
                key={bank.id}
                className="p-3.5 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#756052] text-[#FFFFFF] flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5 text-[#B1C77A]" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-xs font-bold text-[#343126] dark:text-[#F8F7F1]">
                        {bank.bankName}
                      </p>
                      {bank.isPrimary && (
                        <span className="px-2 py-0.5 rounded-full bg-[#B1C77A] text-[#343126] text-[10px] font-bold">
                          Primary
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-mono text-[#82796D] dark:text-[#C8BFB3]">
                      {bank.accountMask} • {bank.ifsc}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('bank-transfer')}
                  className="px-3 py-1.5 rounded-lg bg-[#FFFFFF] dark:bg-[#2B241E] border border-[#E5E0D5] dark:border-[#463B32] text-[11px] font-semibold text-[#343126] dark:text-[#F8F7F1] hover:border-[#B1C77A] transition cursor-pointer"
                >
                  Transfer
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Notifications & Payment Status Indicators */}
        <section className="pe-card pe-card-hover p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-[#343126] dark:text-[#F8F7F1]">
                Notifications &amp; System Status
              </h2>
              <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
                Service status and recent alerts
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNotifications}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#756052] dark:text-[#B1C77A] hover:underline cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>{unreadCount} Unread</span>
            </button>
          </div>

          {/* Payment Service Status Pills */}
          <div className="grid grid-cols-2 gap-2.5 mb-4">
            <div className="p-3 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] flex items-center justify-between">
              <span className="text-xs font-medium text-[#343126] dark:text-[#F8F7F1]">
                Auth &amp; MPIN API
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                  serviceHealth.auth === 'up'
                    ? 'text-[#526328] dark:text-[#B1C77A]'
                    : serviceHealth.auth === 'down'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#82796D]'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {serviceHealth.auth === 'up'
                  ? 'Healthy'
                  : serviceHealth.auth === 'down'
                  ? 'Offline'
                  : '...'}
              </span>
            </div>

            <div className="p-3 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] flex items-center justify-between">
              <span className="text-xs font-medium text-[#343126] dark:text-[#F8F7F1]">
                MySQL Ledger
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                  serviceHealth.ledger === 'up'
                    ? 'text-[#526328] dark:text-[#B1C77A]'
                    : serviceHealth.ledger === 'down'
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-[#82796D]'
                }`}
              >
                <Wallet className="w-3.5 h-3.5" />
                {serviceHealth.ledger === 'up'
                  ? 'Synced'
                  : serviceHealth.ledger === 'down'
                  ? 'Offline'
                  : '...'}
              </span>
            </div>
          </div>

          {/* Latest Notifications */}
          <div className="space-y-2">
            {(notifications || []).slice(0, 2).map((n) => (
              <div
                key={n.id}
                onClick={onOpenNotifications}
                className="p-3 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] hover:bg-[#E6E8C7]/60 dark:hover:bg-[#463B32] border border-[#E5E0D5] dark:border-[#463B32] transition cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
                    {n.title}
                  </p>
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#B1C77A] shrink-0" />}
                </div>
                <p className="text-[11px] text-[#82796D] dark:text-[#C8BFB3] truncate mt-0.5">
                  {n.desc}
                </p>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
