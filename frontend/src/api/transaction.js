import { createApiClient } from './client';

export const transactionApi = {
  // Check health
  async checkHealth() {
    const client = createApiClient();
    const res = await client.get('/transaction/test');
    return res.data;
  },

  // Get Wallet Balance
  async getBalance(customerId) {
    const client = createApiClient();
    const res = await client.get('/transaction/balance', {
      headers: {
        'X-Customer-Id': customerId,
      },
    });
    return res.data;
  },

  // Send Money (atomic backend MPIN + idempotency + P2P / simulated clearing)
  async sendMoney(fromCustomerId, { toMobile, amount, remarks, idempotencyKey, mpin, transferType }) {
    const client = createApiClient();
    const key =
      idempotencyKey ||
      'idemp_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    const res = await client.post(
      '/transaction/send',
      {
        toMobile,
        amount: parseFloat(amount),
        remarks,
        mpin,
        ...(transferType ? { transferType } : {}),
      },
      {
        headers: {
          'X-Customer-Id': fromCustomerId,
          'X-Idempotency-Key': key,
        },
      }
    );
    return res.data;
  },

  // Demo Top-Up Wallet
  async topUp(customerId, { amount, source, idempotencyKey }) {
    const client = createApiClient();
    const key =
      idempotencyKey ||
      'topup_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
    const res = await client.post(
      '/transaction/wallet/topup',
      {
        amount: parseFloat(amount),
        source: source || 'Demo Sandbox Bank',
      },
      {
        headers: {
          'X-Customer-Id': customerId,
          'X-Idempotency-Key': key,
        },
      }
    );
    return res.data;
  },

  // Get Transaction History
  async getHistory(customerId) {
    const client = createApiClient();
    const res = await client.get('/transaction/history', {
      headers: {
        'X-Customer-Id': customerId,
      },
    });
    return res.data;
  },

  // Refund P2P Transaction
  async refund(txnId) {
    const client = createApiClient();
    const res = await client.post(`/transaction/refund/${encodeURIComponent(txnId)}`);
    return res.data;
  },
};
