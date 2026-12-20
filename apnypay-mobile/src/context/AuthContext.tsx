import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authApi } from '../api/authApi';
import { extractApiErrorMessage, setUnauthorizedListener } from '../api/client';
import { customerApi } from '../api/customerApi';
import { secureAuthStorage } from '../storage/secureAuthStorage';
import { CustomerProfile, StoredAuthSession } from '../types/api';

interface AuthContextValue {
  session: StoredAuthSession | null;
  profile: CustomerProfile | null;
  isAuthenticated: boolean;
  initializing: boolean;
  gatewayOnline: boolean | null;
  refreshProfile: () => Promise<void>;
  checkGatewayHealth: () => Promise<boolean>;
  loginWithMpin: (mobileNumber: string, mpin: string) => Promise<void>;
  loginWithEmailOtp: (email: string, otp: string) => Promise<void>;
  loginWithGoogle: (idToken: string) => Promise<{
    requiresMpinSetup: boolean;
    setupToken?: string;
    email?: string | null;
    fullName?: string | null;
    mobileNumber?: string | null;
  }>;
  logout: () => Promise<void>;
  logoutAllDevices: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSession] = useState<StoredAuthSession | null>(null);
  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [gatewayOnline, setGatewayOnline] = useState<boolean | null>(null);

  const checkGatewayHealth = useCallback(async (): Promise<boolean> => {
    try {
      const res = await authApi.checkHealth();
      const ok = res?.status === 'SUCCESS';
      setGatewayOnline(ok);
      return ok;
    } catch {
      setGatewayOnline(false);
      return false;
    }
  }, []);

  const refreshProfile = useCallback(async (): Promise<void> => {
    try {
      const res = await customerApi.getProfile();
      if (res?.data) {
        setProfile({
          ...res.data,
          name:
            !res.data.name || res.data.name.toLowerCase().includes('payease')
              ? 'ApnyPay Member'
              : res.data.name,
        });
      }
    } catch {
      // Interceptor handles 401 -> unauthorized listener; transient network errors keep session usable
    }
  }, []);

  useEffect(() => {
    setUnauthorizedListener(() => {
      setSession(null);
      setProfile(null);
    });
    return () => setUnauthorizedListener(null);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      await checkGatewayHealth();
      const saved = await secureAuthStorage.getSession();
      if (!active) return;
      if (saved?.token) {
        setSession(saved);
        await refreshProfile();
      }
      if (active) {
        setInitializing(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [checkGatewayHealth, refreshProfile]);

  const establishSession = useCallback(
    async (next: StoredAuthSession) => {
      await secureAuthStorage.saveSession(next);
      setSession(next);
      await refreshProfile();
    },
    [refreshProfile]
  );

  const loginWithMpin = useCallback(
    async (mobileNumber: string, mpin: string) => {
      const res = await authApi.login(mobileNumber, mpin);
      if (res.status !== 'SUCCESS' || !res.data?.token) {
        throw new Error(res.message || 'Invalid Mobile Number or MPIN.');
      }
      await establishSession({
        token: res.data.token,
        refreshToken: res.data.refreshToken || null,
        sessionId: res.data.sessionId || null,
        mobileNumber: res.data.mobileNumber || mobileNumber,
        email: res.data.email || null,
        role: res.data.role || 'USER',
        tokenType: res.data.tokenType || 'Bearer',
      });
    },
    [establishSession]
  );

  const loginWithEmailOtp = useCallback(
    async (email: string, otp: string) => {
      const res = await authApi.verifyOtp({
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        purpose: 'LOGIN',
      });
      if (res.status !== 'SUCCESS' || !res.data?.token) {
        throw new Error(res.message || 'OTP verification succeeded without an active session token.');
      }
      await establishSession({
        token: res.data.token,
        refreshToken: res.data.refreshToken || null,
        sessionId: res.data.sessionId || null,
        mobileNumber: res.data.mobileNumber || email.trim().toLowerCase(),
        email: res.data.email || email.trim().toLowerCase(),
        role: res.data.role || 'USER',
        tokenType: res.data.tokenType || 'Bearer',
      });
    },
    [establishSession]
  );

  const loginWithGoogle = useCallback(
    async (idToken: string) => {
      const res = await authApi.googleLogin(idToken);
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Google Sign-In failed.');
      }
      if (res.data.requiresMpinSetup) {
        return {
          requiresMpinSetup: true,
          setupToken: res.data.setupToken,
          email: res.data.email,
          fullName: res.data.fullName,
          mobileNumber: res.data.mobileNumber,
        };
      }
      if (!res.data.token) {
        throw new Error(res.message || 'Google Sign-In did not return an active session token.');
      }
      await establishSession({
        token: res.data.token,
        refreshToken: res.data.refreshToken || null,
        sessionId: res.data.sessionId || null,
        mobileNumber: res.data.mobileNumber || res.data.email || '',
        email: res.data.email || null,
        role: res.data.role || 'USER',
        tokenType: res.data.tokenType || 'Bearer',
      });
      return {
        requiresMpinSetup: false,
        email: res.data.email,
        fullName: res.data.fullName,
        mobileNumber: res.data.mobileNumber,
      };
    },
    [establishSession]
  );

  const logout = useCallback(async () => {
    try {
      if (session?.token) {
        await authApi.logout();
      }
    } catch (err) {
      // Best-effort server revocation; always wipe SecureStore locally
      console.warn('Logout server note:', extractApiErrorMessage(err));
    } finally {
      await secureAuthStorage.clearSession();
      setSession(null);
      setProfile(null);
    }
  }, [session?.token]);

  const logoutAllDevices = useCallback(async () => {
    try {
      if (session?.token) {
        await authApi.logoutAll();
      }
    } finally {
      await secureAuthStorage.clearSession();
      setSession(null);
      setProfile(null);
    }
  }, [session?.token]);

  return (
    <AuthContext.Provider
      value={{
        session,
        profile,
        isAuthenticated: Boolean(session?.token),
        initializing,
        gatewayOnline,
        refreshProfile,
        checkGatewayHealth,
        loginWithMpin,
        loginWithEmailOtp,
        loginWithGoogle,
        logout,
        logoutAllDevices,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
