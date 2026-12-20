import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { extractApiErrorMessage } from '../api/client';
import { transactionApi } from '../api/transactionApi';
import { TransactionRecord } from '../types/api';
import { useAuth } from './AuthContext';

interface WalletContextValue {
  balance: number;
  currency: string;
  transactions: TransactionRecord[];
  loading: boolean;
  error: string;
  refreshWallet: () => Promise<void>;
  topUpWallet: (params: {
    amount: number;
    source?: string;
    idempotencyKey?: string;
  }) => ReturnType<typeof transactionApi.topUp>;
  sendMoney: (params: {
    toMobile: string;
    amount: number;
    remarks?: string;
    mpin: string;
    transferType?: 'P2P' | 'BANK_SIM' | 'BILL_SIM';
    idempotencyKey?: string;
  }) => ReturnType<typeof transactionApi.sendMoney>;
  refundTransaction: (txnId: string) => ReturnType<typeof transactionApi.refundTransaction>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export const WalletProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();

  const [balance, setBalance] = useState<number>(0);
  const [currency, setCurrency] = useState<string>('INR');
  const [transactions, setTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const refreshWallet = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    setError('');
    try {
      const [balRes, histRes] = await Promise.all([
        transactionApi.getBalance(),
        transactionApi.getHistory(),
      ]);
      if (balRes?.data) {
        setBalance(Number(balRes.data.balance ?? 0));
        setCurrency(balRes.data.currency || 'INR');
      }
      if (histRes?.data?.transactions) {
        setTransactions(histRes.data.transactions);
      }
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to load wallet balance and ledger.'));
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      refreshWallet();
    } else {
      setBalance(0);
      setCurrency('INR');
      setTransactions([]);
      setError('');
    }
  }, [isAuthenticated, refreshWallet]);

  const topUpWallet = useCallback(
    async (params: { amount: number; source?: string; idempotencyKey?: string }) => {
      const res = await transactionApi.topUp(params);
      await refreshWallet();
      return res;
    },
    [refreshWallet]
  );

  const sendMoney = useCallback(
    async (params: {
      toMobile: string;
      amount: number;
      remarks?: string;
      mpin: string;
      transferType?: 'P2P' | 'BANK_SIM' | 'BILL_SIM';
      idempotencyKey?: string;
    }) => {
      const res = await transactionApi.sendMoney(params);
      await refreshWallet();
      return res;
    },
    [refreshWallet]
  );

  const refundTransaction = useCallback(
    async (txnId: string) => {
      const res = await transactionApi.refundTransaction(txnId);
      await refreshWallet();
      return res;
    },
    [refreshWallet]
  );

  return (
    <WalletContext.Provider
      value={{
        balance,
        currency,
        transactions,
        loading,
        error,
        refreshWallet,
        topUpWallet,
        sendMoney,
        refundTransaction,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
};

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) {
    throw new Error('useWallet must be used inside WalletProvider');
  }
  return ctx;
}
