import axios from 'axios';

const STORAGE_KEY_AUTH = 'payease_auth_data';
const LEGACY_KEY_AUTH = 'apnapay_auth_data';

// Empty in local dev (uses Vite proxy). Set VITE_API_BASE_URL to the hosted API Gateway URL for shared/cloud testing.
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');

let refreshPromise = null;

function isJwtExpired(token) {
  if (!token || typeof token !== 'string') return true;
  const parts = token.split('.');
  if (parts.length !== 3) return true;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64));
    if (payload.exp && Date.now() >= payload.exp * 1000) {
      return true;
    }
    return false;
  } catch {
    return true;
  }
}

export const getAuthData = () => {
  if (typeof window === 'undefined') return null;

  const saved =
    localStorage.getItem(STORAGE_KEY_AUTH) || localStorage.getItem(LEGACY_KEY_AUTH);

  if (!saved) return null;

  try {
    const parsed = JSON.parse(saved);
    if (!parsed?.token) {
      localStorage.removeItem(STORAGE_KEY_AUTH);
      localStorage.removeItem(LEGACY_KEY_AUTH);
      return null;
    }
    // Keep entry if a refreshToken exists so interceptor can rotate transparently on 401
    if (isJwtExpired(parsed.token) && !parsed?.refreshToken) {
      localStorage.removeItem(STORAGE_KEY_AUTH);
      localStorage.removeItem(LEGACY_KEY_AUTH);
      return null;
    }
    return parsed;
  } catch (e) {
    console.error('Failed to parse stored auth data');
    localStorage.removeItem(STORAGE_KEY_AUTH);
    localStorage.removeItem(LEGACY_KEY_AUTH);
    return null;
  }
};

export const saveAuthData = (data) => {
  if (typeof window === 'undefined') return;
  if (!data) {
    localStorage.removeItem(STORAGE_KEY_AUTH);
    localStorage.removeItem(LEGACY_KEY_AUTH);
    localStorage.setItem('apnapay_logged_out', 'true');
  } else {
    localStorage.removeItem('apnapay_logged_out');
    localStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(data));
  }
};

async function performRefreshToken() {
  const current = getAuthData();
  if (!current?.refreshToken) {
    throw new Error('No refresh token available');
  }
  const res = await axios.post(`${API_BASE_URL}/auth/refresh`, {
    refreshToken: current.refreshToken,
  });
  const rotated = res?.data?.data;
  if (res?.data?.status !== 'SUCCESS' || !rotated?.token) {
    throw new Error('Session refresh failed');
  }
  const nextAuth = {
    ...current,
    token: rotated.token,
    refreshToken: rotated.refreshToken || current.refreshToken,
    sessionId: rotated.sessionId || current.sessionId,
    mobileNumber: rotated.mobileNumber || current.mobileNumber,
    email: rotated.email || current.email,
    role: rotated.role || current.role,
    tokenType: rotated.tokenType || 'Bearer',
  };
  saveAuthData(nextAuth);
  return nextAuth;
}

export const extractApiErrorMessage = (err, fallback = 'Something went wrong. Please try again.') => {
  const serverMessage = err?.response?.data?.message;
  if (serverMessage) return serverMessage;
  if (err?.code === 'ECONNABORTED') {
    return 'Request timed out. Please check your connection and try again.';
  }
  const status = err?.response?.status;
  if (!err?.response) {
    return 'Unable to reach ApnyPay servers. Please check your internet connection and try again.';
  }
  if (status === 401) {
    return 'Your session has expired. Please sign in again.';
  }
  if (status === 429) {
    return 'Too many requests. Please wait a moment and try again.';
  }
  if (status === 502 || status === 503 || status === 504) {
    return 'ApnyPay service is temporarily unavailable. Please try again in a moment.';
  }
  return err?.message || fallback;
};

// Create Axios client using VITE_API_BASE_URL (or relative URLs for local Vite proxy when unset)
export const createApiClient = () => {
  const client = axios.create({
    baseURL: API_BASE_URL,
    headers: {
      'Content-Type': 'application/json',
    },
    timeout: 20000,
  });

  client.interceptors.request.use((reqConfig) => {
    // Allow explicit per-request Authorization (e.g. MPIN_SETUP token) without overwriting
    if (!reqConfig.headers['Authorization']) {
      const authData = getAuthData();
      if (authData?.token) {
        reqConfig.headers['Authorization'] = `Bearer ${authData.token}`;
      }
    }
    const authData = getAuthData();
    if (!reqConfig.headers['X-Customer-Id'] && (authData?.mobileNumber || authData?.email || authData?.customerId)) {
      reqConfig.headers['X-Customer-Id'] = authData.mobileNumber || authData.email || authData.customerId;
    }
    return reqConfig;
  });

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const originalReq = error.config || {};
      const url = String(originalReq.url || '');
      const isAuthEndpoint =
        url.includes('/auth/login') ||
        url.includes('/auth/refresh') ||
        url.includes('/auth/otp/verify') ||
        url.includes('/auth/logout');

      if (
        error.response?.status === 401 &&
        !originalReq._retry &&
        !isAuthEndpoint &&
        typeof window !== 'undefined'
      ) {
        const current = getAuthData();
        if (current?.refreshToken) {
          originalReq._retry = true;
          try {
            if (!refreshPromise) {
              refreshPromise = performRefreshToken().finally(() => {
                refreshPromise = null;
              });
            }
            const nextAuth = await refreshPromise;
            originalReq.headers = {
              ...(originalReq.headers || {}),
              Authorization: `Bearer ${nextAuth.token}`,
            };
            return client(originalReq);
          } catch {
            saveAuthData(null);
            window.dispatchEvent(new Event('payease:unauthorized'));
          }
        } else if (current?.token) {
          saveAuthData(null);
          window.dispatchEvent(new Event('payease:unauthorized'));
        }
      }
      return Promise.reject(error);
    }
  );

  return client;
};
