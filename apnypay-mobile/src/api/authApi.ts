import { apiClient } from './client';
import {
  ActiveSessionItem,
  AdminUserItem,
  ApiEnvelope,
  AuditLogItem,
  AuthSessionData,
  CheckAccountData,
  GoogleConfigData,
  OtpPurpose,
  SendOtpData,
} from '../types/api';

export const authApi = {
  async checkHealth(): Promise<ApiEnvelope<null>> {
    const res = await apiClient.get<ApiEnvelope<null>>('/auth/otp/test');
    return res.data;
  },

  async checkAccount(params: {
    email?: string;
    mobileNumber?: string;
  }): Promise<ApiEnvelope<CheckAccountData>> {
    const res = await apiClient.get<ApiEnvelope<CheckAccountData>>('/auth/check-account', {
      params,
    });
    return res.data;
  },

  async sendOtp(payload: {
    email: string;
    mobileNumber?: string;
    fullName?: string;
    purpose: OtpPurpose;
  }): Promise<ApiEnvelope<SendOtpData>> {
    const res = await apiClient.post<ApiEnvelope<SendOtpData>>('/auth/otp/send', payload);
    return res.data;
  },

  async verifyOtp(payload: {
    email: string;
    otp: string;
    purpose: OtpPurpose;
    mobileNumber?: string;
    fullName?: string;
  }): Promise<ApiEnvelope<AuthSessionData>> {
    const res = await apiClient.post<ApiEnvelope<AuthSessionData>>('/auth/otp/verify', payload);
    return res.data;
  },

  async setMpin(
    payload: {
      mobileNumber: string;
      email?: string;
      fullName?: string;
      mpin: string;
      confirmMpin: string;
    },
    setupToken?: string | null
  ): Promise<ApiEnvelope<{ mobileNumber: string; accountStatus: string }>> {
    const res = await apiClient.post<ApiEnvelope<{ mobileNumber: string; accountStatus: string }>>(
      '/auth/mpin/set',
      payload,
      setupToken ? { headers: { Authorization: `Bearer ${setupToken}` } } : undefined
    );
    return res.data;
  },

  async login(mobileNumber: string, mpin: string): Promise<ApiEnvelope<AuthSessionData>> {
    const res = await apiClient.post<ApiEnvelope<AuthSessionData>>('/auth/login', {
      mobileNumber,
      mpin,
    });
    return res.data;
  },

  async getGoogleConfig(): Promise<ApiEnvelope<GoogleConfigData>> {
    const res = await apiClient.get<ApiEnvelope<GoogleConfigData>>('/auth/google/config');
    return res.data;
  },

  async googleLogin(idToken: string): Promise<ApiEnvelope<AuthSessionData>> {
    const res = await apiClient.post<ApiEnvelope<AuthSessionData>>('/auth/google', {
      idToken,
    });
    return res.data;
  },

  async logout(): Promise<ApiEnvelope<null>> {
    const res = await apiClient.post<ApiEnvelope<null>>('/auth/logout');
    return res.data;
  },

  async logoutAll(): Promise<ApiEnvelope<null>> {
    const res = await apiClient.post<ApiEnvelope<null>>('/auth/logout-all');
    return res.data;
  },

  async getSessions(): Promise<ApiEnvelope<ActiveSessionItem[]>> {
    const res = await apiClient.get<ApiEnvelope<ActiveSessionItem[]>>('/auth/sessions');
    return res.data;
  },

  async revokeSession(sessionId: string): Promise<ApiEnvelope<null>> {
    const res = await apiClient.delete<ApiEnvelope<null>>(
      `/auth/sessions/${encodeURIComponent(sessionId)}`
    );
    return res.data;
  },

  async getAuditLogs(): Promise<ApiEnvelope<AuditLogItem[]>> {
    const res = await apiClient.get<ApiEnvelope<AuditLogItem[]>>('/auth/audit-logs');
    return res.data;
  },

  async getAdminUsers(): Promise<ApiEnvelope<AdminUserItem[]>> {
    const res = await apiClient.get<ApiEnvelope<AdminUserItem[]>>('/auth/admin/users');
    return res.data;
  },

  async freezeUser(
    mobileNumber: string,
    freeze: boolean,
    reason?: string
  ): Promise<ApiEnvelope<{ mobileNumber: string; status: string }>> {
    const res = await apiClient.post<ApiEnvelope<{ mobileNumber: string; status: string }>>(
      `/auth/admin/users/${encodeURIComponent(mobileNumber)}/freeze`,
      null,
      { params: { freeze, ...(reason ? { reason } : {}) } }
    );
    return res.data;
  },
};
