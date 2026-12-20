// Shared ApnyPay helpers for ledger analytics and simulated linked-bank storage

export const DEMO_BANKS_KEY = 'payease_demo_linked_banks_v1';

const DEFAULT_DEMO_BANKS = [
  {
    id: 'bank-hdfc-4321',
    bankName: 'HDFC Bank',
    accountMask: '•••• 4321',
    ifsc: 'HDFC0001234',
    accountType: 'Savings Account',
    isPrimary: true,
  },
  {
    id: 'bank-sbi-8890',
    bankName: 'State Bank of India',
    accountMask: '•••• 8890',
    ifsc: 'SBIN0004521',
    accountType: 'Savings Account',
    isPrimary: false,
  },
];

export function getDemoLinkedBanks() {
  if (typeof window === 'undefined') return DEFAULT_DEMO_BANKS;
  try {
    const raw = localStorage.getItem(DEMO_BANKS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {
    // ignore storage parse failure
  }
  localStorage.setItem(DEMO_BANKS_KEY, JSON.stringify(DEFAULT_DEMO_BANKS));
  return DEFAULT_DEMO_BANKS;
}

export function saveDemoLinkedBanks(banks) {
  if (typeof window === 'undefined') return;
  localStorage.setItem(DEMO_BANKS_KEY, JSON.stringify(banks));
}

export function categorizeTransaction(tx) {
  const text = `${tx.remarks || ''} ${tx.with || ''}`.toLowerCase();
  if (tx.type === 'CREDIT') {
    if (text.includes('top up') || text.includes('bank')) return 'Wallet Top-Up';
    if (text.includes('refund')) return 'Refunds';
    return 'Money Received';
  }
  if (text.includes('bill') || text.includes('electric') || text.includes('water') || text.includes('gas')) {
    return 'Utilities & Bills';
  }
  if (text.includes('recharge') || text.includes('jio') || text.includes('airtel') || text.includes('dth')) {
    return 'Recharge & Telecom';
  }
  if (text.includes('bank-') || text.includes('withdraw')) {
    return 'Bank Transfers';
  }
  if (text.includes('food') || text.includes('dinner') || text.includes('lunch') || text.includes('cafe') || text.includes('swiggy')) {
    return 'Food & Dining';
  }
  if (text.includes('shop') || text.includes('amazon') || text.includes('flipkart')) {
    return 'Shopping';
  }
  return 'Peer Transfers';
}

export function computeTransactionStats(transactions = []) {
  let totalCredit = 0;
  let totalDebit = 0;
  const categoryMap = {};
  const dailyMap = {};

  const now = new Date();
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-IN', { weekday: 'short' });
    dailyMap[key] = { key, label, debit: 0, credit: 0 };
    days.push(dailyMap[key]);
  }

  for (const tx of transactions) {
    const amt = Number(tx.amount || 0);
    if (tx.type === 'CREDIT') {
      totalCredit += amt;
    } else {
      totalDebit += amt;
      const cat = categorizeTransaction(tx);
      categoryMap[cat] = (categoryMap[cat] || 0) + amt;
    }

    if (tx.timestamp) {
      const parsed = new Date(tx.timestamp);
      if (!Number.isNaN(parsed.getTime())) {
        const key = parsed.toISOString().slice(0, 10);
        if (dailyMap[key]) {
          if (tx.type === 'CREDIT') dailyMap[key].credit += amt;
          else dailyMap[key].debit += amt;
        }
      }
    }
  }

  const categories = Object.entries(categoryMap)
    .map(([name, amount]) => ({
      name,
      amount,
      percent: totalDebit > 0 ? Math.round((amount / totalDebit) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    totalCredit,
    totalDebit,
    netFlow: totalCredit - totalDebit,
    categories,
    dailySeries: days,
  };
}

export function formatTxnDate(timestamp) {
  if (!timestamp) return 'Recent';
  const d = new Date(timestamp);
  if (Number.isNaN(d.getTime())) return String(timestamp);
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
