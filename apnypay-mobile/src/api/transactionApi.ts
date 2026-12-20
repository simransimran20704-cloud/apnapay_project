import { apiClient, generateIdempotencyKey } from './client';
import {
  ApiEnvelope,
  DisputeTicketData,
  FlaggedTxnItem,
  ScratchCardData,
  ScratchCardsResponse,
  SendMoneyResponseData,
  SpinRecordData,
  SpinStatusData,
  TopUpResponseData,
  TransactionHistoryData,
  WalletBalanceData,
  WalletLimitsData,
} from '../types/api';

export const transactionApi = {
  async getBalance(): Promise<ApiEnvelope<WalletBalanceData>> {
    const res = await apiClient.get<ApiEnvelope<WalletBalanceData>>('/transaction/balance');
    return res.data;
  },

  async getHistory(): Promise<ApiEnvelope<TransactionHistoryData>> {
    const res = await apiClient.get<ApiEnvelope<TransactionHistoryData>>('/transaction/history');
    return res.data;
  },

  async topUp(payload: {
    amount: number;
    source?: string;
    idempotencyKey?: string;
  }): Promise<ApiEnvelope<TopUpResponseData>> {
    const key = payload.idempotencyKey || generateIdempotencyKey('topup');
    const res = await apiClient.post<ApiEnvelope<TopUpResponseData>>(
      '/transaction/wallet/topup',
      {
        amount: payload.amount,
        source: payload.source || 'Demo Sandbox Bank',
      },
      {
        headers: {
          'X-Idempotency-Key': key,
        },
      }
    );
    return res.data;
  },

  async sendMoney(payload: {
    toMobile: string;
    amount: number;
    remarks?: string;
    mpin: string;
    transferType?: 'P2P' | 'BANK_SIM' | 'BILL_SIM';
    idempotencyKey?: string;
  }): Promise<ApiEnvelope<SendMoneyResponseData>> {
    const key = payload.idempotencyKey || generateIdempotencyKey('send');
    const res = await apiClient.post<ApiEnvelope<SendMoneyResponseData>>(
      '/transaction/send',
      {
        toMobile: payload.toMobile,
        amount: payload.amount,
        remarks: payload.remarks,
        mpin: payload.mpin,
        ...(payload.transferType ? { transferType: payload.transferType } : {}),
      },
      {
        headers: {
          'X-Idempotency-Key': key,
        },
      }
    );
    return res.data;
  },

  async refundTransaction(txnId: string): Promise<
    ApiEnvelope<{
      refundTransactionId: string;
      parentTransactionId: string;
      amount: number;
      status: string;
    }>
  > {
    const res = await apiClient.post(`/transaction/refund/${encodeURIComponent(txnId)}`);
    return res.data;
  },

  async getLimits(): Promise<ApiEnvelope<WalletLimitsData>> {
    const res = await apiClient.get<ApiEnvelope<WalletLimitsData>>('/transaction/limits');
    return res.data;
  },

  async updateLimits(payload: {
    dailyLimit?: number;
    monthlyBudget?: number;
  }): Promise<ApiEnvelope<WalletLimitsData>> {
    const res = await apiClient.put<ApiEnvelope<WalletLimitsData>>('/transaction/limits', payload);
    return res.data;
  },

  async getDisputes(): Promise<ApiEnvelope<DisputeTicketData[]>> {
    const res = await apiClient.get<ApiEnvelope<DisputeTicketData[]>>('/transaction/disputes');
    return res.data;
  },

  async createDispute(payload: {
    transactionId?: string;
    category: string;
    description: string;
  }): Promise<ApiEnvelope<DisputeTicketData>> {
    const res = await apiClient.post<ApiEnvelope<DisputeTicketData>>(
      '/transaction/disputes',
      payload
    );
    return res.data;
  },

  async getAdminDisputes(): Promise<ApiEnvelope<DisputeTicketData[]>> {
    const res = await apiClient.get<ApiEnvelope<DisputeTicketData[]>>(
      '/transaction/admin/disputes'
    );
    return res.data;
  },

  async resolveAdminDispute(
    ticketId: string,
    payload: { status: 'IN_REVIEW' | 'RESOLVED' | 'REJECTED'; resolutionNote?: string }
  ): Promise<ApiEnvelope<DisputeTicketData>> {
    const res = await apiClient.post<ApiEnvelope<DisputeTicketData>>(
      `/transaction/admin/disputes/${encodeURIComponent(ticketId)}/resolve`,
      payload
    );
    return res.data;
  },

  async getFlaggedTransactions(minRiskScore = 35): Promise<ApiEnvelope<FlaggedTxnItem[]>> {
    const res = await apiClient.get<ApiEnvelope<FlaggedTxnItem[]>>(
      '/transaction/admin/flagged',
      { params: { minRiskScore } }
    );
    return res.data;
  },

  async freezeWallet(
    customerId: string,
    freeze: boolean
  ): Promise<ApiEnvelope<{ customerId: string; frozen: boolean }>> {
    const res = await apiClient.post<ApiEnvelope<{ customerId: string; frozen: boolean }>>(
      `/transaction/admin/wallet/${encodeURIComponent(customerId)}/freeze`,
      null,
      { params: { freeze } }
    );
    return res.data;
  },

  async getSpinStatus(): Promise<ApiEnvelope<SpinStatusData>> {
    const res = await apiClient.get<ApiEnvelope<SpinStatusData>>('/transaction/rewards/spin/status');
    return res.data;
  },

  async spinDailyWheel(): Promise<
    ApiEnvelope<{ wonSliceIndex: number; record: SpinRecordData }>
  > {
    const res = await apiClient.post<
      ApiEnvelope<{ wonSliceIndex: number; record: SpinRecordData }>
    >('/transaction/rewards/spin');
    return res.data;
  },

  async getScratchCards(): Promise<ApiEnvelope<ScratchCardsResponse>> {
    const res = await apiClient.get<ApiEnvelope<ScratchCardsResponse>>(
      '/transaction/rewards/scratch'
    );
    return res.data;
  },

  async revealScratchCard(cardId: string): Promise<ApiEnvelope<ScratchCardData>> {
    const res = await apiClient.post<ApiEnvelope<ScratchCardData>>(
      `/transaction/rewards/scratch/${encodeURIComponent(cardId)}/reveal`
    );
    return res.data;
  },
};
