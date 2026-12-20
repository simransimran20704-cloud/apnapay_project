import React, { useState, useMemo } from 'react';
import {
  Search,
  Download,
  ArrowDownLeft,
  ArrowUpRight,
  RefreshCw,
  History,
  AlertCircle,
} from 'lucide-react';
import { useWallet } from '../../../context/WalletContext';
import { formatTxnDate, categorizeTransaction } from '../utils/payeaseHelpers';

export const TransactionHistoryPage = ({ onSelectTransaction }) => {
  const { transactions, loading, error, refreshHistory } = useWallet();

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState('newest');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = (transactions || []).filter((tx) => {
      if (typeFilter !== 'ALL' && tx.type !== typeFilter) return false;
      if (statusFilter !== 'ALL' && (tx.status || 'SUCCESS') !== statusFilter) return false;
      if (!q) return true;
      return (
        tx.transactionId?.toLowerCase().includes(q) ||
        tx.with?.toLowerCase().includes(q) ||
        tx.remarks?.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'highest') return Number(b.amount || 0) - Number(a.amount || 0);
      const ta = new Date(a.timestamp || 0).getTime();
      const tb = new Date(b.timestamp || 0).getTime();
      return sortBy === 'oldest' ? ta - tb : tb - ta;
    });
  }, [transactions, search, typeFilter, statusFilter, sortBy]);

  const exportCsv = () => {
    if (!filtered.length) return;
    const headers = ['Transaction ID', 'Type', 'Category', 'Amount (INR)', 'Counterparty', 'Remarks', 'Status', 'Timestamp'];
    const rows = filtered.map((t) => [
      t.transactionId,
      t.type,
      categorizeTransaction(t),
      t.amount,
      t.with || '',
      `"${(t.remarks || '').replace(/"/g, '""')}"`,
      t.status || 'SUCCESS',
      t.timestamp || '',
    ]);
    const csv = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const a = document.createElement('a');
    a.href = encodeURI(csv);
    a.download = `ApnyPay_Ledger_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#343126] dark:text-[#F8F7F1]">
            Transaction History
          </h1>
          <p className="text-xs text-[#82796D] dark:text-[#C8BFB3]">
            Showing {filtered.length} of {transactions.length} MySQL ledger records
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={refreshHistory}
            className="px-3 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#FFFFFF] dark:bg-[#2B241E] text-xs font-semibold text-[#343126] dark:text-[#F8F7F1] flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-[#756052] dark:text-[#B1C77A] ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filtered.length === 0}
            className="px-3.5 py-2 rounded-xl bg-[#B1C77A] hover:bg-[#a2ba69] text-[#343126] text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs text-rose-700 dark:text-rose-300">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="pe-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-52">
          <Search className="w-4 h-4 text-[#82796D] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by ID, mobile, or remarks..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] text-xs text-[#343126] dark:text-[#F8F7F1] focus:outline-none focus:border-[#B1C77A]"
          />
        </div>

        <div className="flex bg-[#F8F7F1] dark:bg-[#382F27] border border-[#E5E0D5] dark:border-[#463B32] p-1 rounded-xl text-xs font-semibold">
          {['ALL', 'CREDIT', 'DEBIT'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#B1C77A] text-[#343126] shadow-xs font-bold'
                  : 'text-[#82796D] dark:text-[#C8BFB3]'
              }`}
            >
              {t === 'ALL' ? 'All' : t === 'CREDIT' ? 'Credits' : 'Debits'}
            </button>
          ))}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]"
        >
          <option value="ALL">All Statuses</option>
          <option value="SUCCESS">Success</option>
          <option value="PENDING">Pending</option>
          <option value="FAILED">Failed</option>
        </select>

        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="px-3 py-2 rounded-xl border border-[#E5E0D5] dark:border-[#463B32] bg-[#F8F7F1] dark:bg-[#382F27] text-xs font-semibold text-[#343126] dark:text-[#F8F7F1]"
        >
          <option value="newest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="highest">Highest Amount</option>
        </select>
      </div>

      {/* Ledger List */}
      <div className="pe-card overflow-hidden">
        {loading && transactions.length === 0 ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-14 rounded-xl bg-[#F8F7F1] dark:bg-[#382F27] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center px-4">
            <History className="w-8 h-8 text-[#A9876D] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#343126] dark:text-[#F8F7F1]">
              No matching transactions
            </p>
            <p className="text-xs text-[#82796D] mt-1">
              Try adjusting your search or filter criteria.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#E5E0D5] dark:divide-[#463B32]">
            {filtered.map((tx) => {
              const isCredit = tx.type === 'CREDIT';
              return (
                <button
                  key={tx.transactionId}
                  type="button"
                  onClick={() => onSelectTransaction && onSelectTransaction(tx)}
                  className="w-full px-5 py-4 hover:bg-[#F8F7F1] dark:hover:bg-[#382F27] flex items-center justify-between gap-4 text-left transition cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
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
                      <p className="text-xs sm:text-sm font-semibold text-[#343126] dark:text-[#F8F7F1] truncate">
                        {tx.remarks || tx.with || (isCredit ? 'Wallet Credit' : 'Transfer')}
                      </p>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#82796D] dark:text-[#C8BFB3] mt-0.5">
                        <span className="font-mono">{tx.transactionId}</span>
                        <span>•</span>
                        <span>{categorizeTransaction(tx)}</span>
                        {tx.with && (
                          <>
                            <span>•</span>
                            <span className="font-mono">{tx.with}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p
                      className={`text-sm font-mono font-bold ${
                        isCredit
                          ? 'text-[#526328] dark:text-[#B1C77A]'
                          : 'text-[#343126] dark:text-[#F8F7F1]'
                      }`}
                    >
                      {isCredit ? '+' : '-'}₹{Number(tx.amount || 0).toLocaleString('en-IN')}
                    </p>
                    <p className="text-[10px] text-[#82796D] mt-0.5">
                      {formatTxnDate(tx.timestamp)}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
