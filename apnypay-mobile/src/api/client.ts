import axios, { AxiosError, AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import { ENV } from '../config/env';
import { secureAuthStorage } from '../storage/secureAuthStorage';
import { ApiEnvelope, AuthSessionData, StoredAuthSession } from '../types/api';

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

type UnauthorizedCallback = () => void;

let onUnauthorizedListener: UnauthorizedCallback | null = null;
let refreshInFlight: Promise<StoredAuthSession> | null = null;

export function setUnauthorizedListener(cb: UnauthorizedCallback | null): void {
  onUnauthorizedListener = cb;
}

export function generateIdempotencyKey(prefix = 'mob'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function extractApiErrorMessage(err: unknown, fallback = 'Request failed. Please try again.'): string {
  if (axios.isAxiosError(err)) {
    const axiosErr = err as AxiosError<ApiEnvelope<unknown>>;
    const serverMessage = axiosErr.response?.data?.message;
    if (serverMessage && typeof serverMessage === 'string') {
      return serverMessage;
    }
    if (axiosErr.code === 'ECONNABORTED') {
      return 'Request timed out. Please check your connection to the ApnyPay API Gateway.';
    }
    if (!ENV.IS_API_CONFIGURED) {
      return 'ApnyPay API Gateway URL is not configured. Rebuild the app with EXPO_PUBLIC_API_BASE_URL set to the hosted HTTPS gateway.';
    }
    if (!axiosErr.response) {
      return `Unable to reach ApnyPay Gateway (${ENV.API_BASE_URL}). Verify backend services and network.`;
    }
    return axiosErr.message || fallback;
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}

async function refreshAccessSession(): Promise<StoredAuthSession> {
  const current = await secureAuthStorage.getSession();
  if (!current?.refreshToken) {
    throw new Error('Refresh token missing.');
  }

  const res = await axios.post<ApiEnvelope<AuthSessionData>>(
    `${ENV.API_BASE_URL}/auth/refresh`,
    { refreshToken: current.refreshToken },
    {
      timeout: ENV.REQUEST_TIMEOUT_MS,
      headers: { 'Content-Type': 'application/json' },
    }
  );

  const rotated = res.data?.data;
  if (res.data?.status !== 'SUCCESS' || !rotated?.token) {
    throw new Error(res.data?.message || 'Unable to refresh session.');
  }

  const nextSession: StoredAuthSession = {
    token: rotated.token,
    refreshToken: rotated.refreshToken || current.refreshToken,
    sessionId: rotated.sessionId || current.sessionId,
    mobileNumber: rotated.mobileNumber || current.mobileNumber,
    email: rotated.email ?? current.email,
    role: rotated.role || current.role || 'USER',
    tokenType: rotated.tokenType || 'Bearer',
  };

  await secureAuthStorage.saveSession(nextSession);
  return nextSession;
}

export const apiClient: AxiosInstance = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: ENV.REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use(async (config) => {
  // Preserve explicit Authorization header (e.g. MPIN_SETUP token during registration)
  if (!config.headers.Authorization) {
    const session = await secureAuthStorage.getSession();
    if (session?.token) {
      config.headers.Authorization = `Bearer ${session.token}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableConfig | undefined;
    const reqUrl = String(originalRequest?.url || '');
    const isAuthMutation =
      reqUrl.includes('/auth/login') ||
      reqUrl.includes('/auth/refresh') ||
      reqUrl.includes('/auth/otp/verify') ||
      reqUrl.includes('/auth/mpin/set') ||
      reqUrl.includes('/auth/logout');

    if (error.response?.status === 401 && originalRequest && !originalRequest._retry && !isAuthMutation) {
      const current = await secureAuthStorage.getSession();
      if (current?.refreshToken) {
        originalRequest._retry = true;
        try {
          if (!refreshInFlight) {
            refreshInFlight = refreshAccessSession().finally(() => {
              refreshInFlight = null;
            });
          }
          const updated = await refreshInFlight;
          originalRequest.headers.Authorization = `Bearer ${updated.token}`;
          return apiClient(originalRequest);
        } catch {
          await secureAuthStorage.clearSession();
          onUnauthorizedListener?.();
        }
      } else {
        await secureAuthStorage.clearSession();
        onUnauthorizedListener?.();
      }
    }

    return Promise.reject(error);
  }
);
