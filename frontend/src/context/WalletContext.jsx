import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { transactionApi } from '../api/transaction';
import { extractApiErrorMessage } from '../api/client';
import { useAuth } from './AuthContext';
import { announceTransactionAudio } from '../utils/audio';

const WalletContext = createContext(null);

export const WalletProvider = ({ children }) => {
  const { auth, isAuthenticated } = useAuth();
  const [balance, setBalance] = useState(0);
  const [currency, setCurrency] = useState('INR');
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const knownTxnIdsRef = useRef(new Set());
  const historyInitializedRef = useRef(false);

  const customerId = auth?.mobileNumber || auth?.email || auth?.customerId || '';

  const refreshBalance = useCallback(async () => {
    if (!isAuthenticated || !customerId) return;
    try {
      const res = await transactionApi.getBalance(customerId);
      if (res?.data) {
        setBalance(Number(res.data.balance || 0));
        setCurrency(res.data.currency || 'INR');
        setError(null);
      }
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Unable to connect to Transaction Service');
      console.warn('Could not fetch balance:', msg);
      setError(msg);
    }
  }, [isAuthenticated, customerId]);

  const refreshHistory = useCallback(async () => {
    if (!isAuthenticated || !customerId) return;
    try {
      const res = await transactionApi.getHistory(customerId);
      if (res?.data?.transactions) {
        const list = res.data.transactions;
        if (!historyInitializedRef.current) {
          list.forEach((t) => {
            if (t?.transactionId) knownTxnIdsRef.current.add(t.transactionId);
          });
          historyInitializedRef.current = true;
        } else {
          const unseen = list.find(
            (t) =>
              t?.transactionId &&
              !knownTxnIdsRef.current.has(t.transactionId) &&
              t?.status === 'SUCCESS'
          );
          list.forEach((t) => {
            if (t?.transactionId) knownTxnIdsRef.current.add(t.transactionId);
          });
          if (unseen) {
            announceTransactionAudio({
              type: unseen.type || 'CREDIT',
              amount: unseen.amount,
            });
          }
        }
        setTransactions(list);
        setError(null);
      }
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Unable to fetch transaction history');
      console.warn('Could not fetch history:', msg);
      setError((prev) => prev || msg);
    }
  }, [isAuthenticated, customerId]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    await Promise.allSettled([refreshBalance(), refreshHistory()]);
    setLoading(false);
  }, [refreshBalance, refreshHistory]);

  useEffect(() => {
    knownTxnIdsRef.current = new Set();
    historyInitializedRef.current = false;
    if (isAuthenticated) {
      refreshAll();
    } else {
      setBalance(0);
      setTransactions([]);
    }
  }, [isAuthenticated, customerId, refreshAll]);

  const sendMoney = async ({ toMobile, amount, remarks, idempotencyKey, mpin, transferType }) => {
    const res = await transactionApi.sendMoney(customerId, {
      toMobile,
      amount,
      remarks,
      idempotencyKey,
      mpin,
      transferType,
    });
    const txnId = res?.data?.transactionId;
    if (txnId) knownTxnIdsRef.current.add(txnId);
    announceTransactionAudio({ type: 'DEBIT', amount });
    await refreshAll();
    return res;
  };

  const topUpWallet = async ({ amount, source, idempotencyKey }) => {
    const res = await transactionApi.topUp(customerId, {
      amount,
      source,
      idempotencyKey,
    });
    const txnId = res?.data?.transactionId;
    if (txnId) knownTxnIdsRef.current.add(txnId);
    announceTransactionAudio({ type: 'CREDIT', amount });
    await refreshAll();
    return res;
  };

  return (
    <WalletContext.Provider
      value={{
        balance,
        currency,
        transactions,
        loading,
        error,
        refreshBalance,
        refreshHistory,
        refreshAll,
        sendMoney,
        topUpWallet,
      }}
    >
      {children}
    </WalletContext.Provider>
  );
};

export const useWallet = () => {
  const context = useContext(WalletContext);
  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider');
  }
  return context;
};
