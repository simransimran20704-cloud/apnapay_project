import { createApiClient } from './client';

export const authApi = {
  // Check health
  async checkHealth() {
    const client = createApiClient();
    const res = await client.get('/auth/otp/test');
    return res.data;
  },

  // Check if mobile number is already registered
  async checkMobile(mobileNumber) {
    const client = createApiClient();
    const res = await client.get('/auth/check-mobile', {
      params: { mobileNumber },
    });
    return res.data;
  },

  // Check if email and/or mobile number are already registered
  async checkAccount({ email, mobileNumber }) {
    const client = createApiClient();
    const params = {};
    if (email) params.email = email;
    if (mobileNumber) params.mobileNumber = mobileNumber;
    const res = await client.get('/auth/check-account', { params });
    return res.data;
  },

  // 1. Send OTP (supports Email OTP primary or mobile fallback)
  async sendOtp(arg1, purposeArg = null) {
    const client = createApiClient();
    const payload =
      typeof arg1 === 'object' && arg1 !== null
        ? arg1
        : { mobileNumber: arg1, ...(purposeArg ? { purpose: purposeArg } : {}) };
    const res = await client.post('/auth/otp/send', payload);
    return res.data;
  },

  // 2. Verify OTP (by email or mobileNumber)
  async verifyOtp(arg1, otpArg) {
    const client = createApiClient();
    const payload =
      typeof arg1 === 'object' && arg1 !== null
        ? arg1
        : { mobileNumber: arg1, otp: otpArg };
    const res = await client.post('/auth/otp/verify', payload);
    return res.data;
  },

  // 3. Set MPIN (authenticated via MPIN_SETUP token or active ACCESS token)
  async setMpin(mobileNumber, mpin, confirmMpin, email = null, fullName = null, setupToken = null) {
    const client = createApiClient();
    const headers = setupToken ? { Authorization: `Bearer ${setupToken}` } : undefined;
    const res = await client.post(
      '/auth/mpin/set',
      {
        mobileNumber,
        mpin,
        confirmMpin,
        ...(email ? { email } : {}),
        ...(fullName ? { fullName } : {}),
      },
      headers ? { headers } : undefined
    );
    return res.data;
  },

  // 4. Login with MPIN
  async login(mobileNumber, mpin) {
    const client = createApiClient();
    const res = await client.post('/auth/login', { mobileNumber, mpin });
    return res.data;
  },

  // 4.5 Google Sign-In
  async getGoogleConfig() {
    const client = createApiClient();
    const res = await client.get('/auth/google/config');
    return res.data;
  },

  async googleLogin(idToken) {
    const client = createApiClient();
    const res = await client.post('/auth/google', { idToken });
    return res.data;
  },

  // 5. Session & Token Management
  async refresh(refreshToken) {
    const client = createApiClient();
    const res = await client.post('/auth/refresh', { refreshToken });
    return res.data;
  },

  async logout() {
    const client = createApiClient();
    const res = await client.post('/auth/logout');
    return res.data;
  },

  async logoutAll() {
    const client = createApiClient();
    const res = await client.post('/auth/logout-all');
    return res.data;
  },

  async getSessions() {
    const client = createApiClient();
    const res = await client.get('/auth/sessions');
    return res.data;
  },

  async revokeSession(sessionId) {
    const client = createApiClient();
    const res = await client.delete(`/auth/sessions/${encodeURIComponent(sessionId)}`);
    return res.data;
  },

  async getAuditLogs() {
    const client = createApiClient();
    const res = await client.get('/auth/audit-logs');
    return res.data;
  },
};
