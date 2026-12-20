import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { authApi } from '../api/auth';
import { customerApi } from '../api/customer';
import { getAuthData, saveAuthData, extractApiErrorMessage } from '../api/client';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [auth, setAuth] = useState(() => getAuthData());
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = useCallback(async (mobileOrId, fallbackHint = null) => {
    try {
      const res = await customerApi.getProfile(mobileOrId);
      if (res?.data) {
        const data = { ...res.data };
        if (!data.name || data.name === 'ApnyPay Member') {
          data.name = fallbackHint?.fullName || data.name || 'ApnyPay Member';
        }
        if (!data.email) {
          data.email =
            fallbackHint?.email ||
            (mobileOrId && String(mobileOrId).includes('@') ? mobileOrId : '');
        }
        setProfile(data);
        setProfileError(null);
      }
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Unable to load customer profile.');
      console.warn('Profile load note:', msg);
      setProfileError(msg);
      setProfile((prev) =>
        prev || {
          name: fallbackHint?.fullName || 'ApnyPay Member',
          mobile: mobileOrId && !String(mobileOrId).includes('@') ? mobileOrId : '',
          email:
            fallbackHint?.email ||
            (mobileOrId && String(mobileOrId).includes('@') ? mobileOrId : ''),
          customerId: '',
          status: 'ACTIVE',
        }
      );
    }
  }, []);

  const logoutUser = useCallback(async () => {
    try {
      if (getAuthData()?.token) {
        await authApi.logout();
      }
    } catch {
      // Best-effort server revocation even if offline
    }
    saveAuthData(null);
    setAuth(null);
    setProfile(null);
    setProfileError(null);
    if (typeof window !== 'undefined') {
      window.location.hash = '#/login';
    }
  }, []);

  useEffect(() => {
    if (auth?.mobileNumber || auth?.email || auth?.customerId) {
      loadProfile(auth.mobileNumber || auth.email || auth.customerId, auth);
    } else {
      setProfile(null);
      setProfileError(null);
    }
    setLoading(false);
  }, [auth, loadProfile]);

  useEffect(() => {
    const onUnauthorized = () => {
      saveAuthData(null);
      setAuth(null);
      setProfile(null);
      setProfileError(null);
      if (typeof window !== 'undefined') {
        window.location.hash = '#/login';
      }
    };
    window.addEventListener('payease:unauthorized', onUnauthorized);
    return () => window.removeEventListener('payease:unauthorized', onUnauthorized);
  }, []);

  const loginUser = async (mobileNumber, mpin) => {
    const res = await authApi.login(mobileNumber, mpin);
    if (res.status === 'SUCCESS' && res.data?.token) {
      const authData = {
        token: res.data.token,
        refreshToken: res.data.refreshToken || null,
        sessionId: res.data.sessionId || null,
        mobileNumber: res.data.mobileNumber || mobileNumber,
        email: res.data.email || null,
        role: res.data.role || 'USER',
        tokenType: res.data.tokenType || 'Bearer',
      };
      saveAuthData(authData);
      setAuth(authData);
      await loadProfile(authData.mobileNumber);
      return res;
    }
    throw new Error(res.message || 'Invalid Mobile Number or MPIN');
  };

  const loginWithOtp = async (mobileNumber, otp) => {
    const res = await authApi.verifyOtp(mobileNumber, otp);
    if (res.status === 'SUCCESS' && res.data?.token) {
      const authData = {
        token: res.data.token,
        refreshToken: res.data.refreshToken || null,
        sessionId: res.data.sessionId || null,
        mobileNumber: res.data.mobileNumber || mobileNumber,
        email: res.data.email || null,
        role: res.data.role || 'USER',
        tokenType: res.data.tokenType || 'Bearer',
      };
      saveAuthData(authData);
      setAuth(authData);
      await loadProfile(authData.mobileNumber);
      return res;
    }
    throw new Error(res.message || 'Invalid OTP. Please try again.');
  };

  const loginWithEmailOtp = async (email, otp) => {
    const res = await authApi.verifyOtp({ email, otp, purpose: 'LOGIN' });
    if (res.status === 'SUCCESS' && res.data?.token) {
      const authData = {
        token: res.data.token,
        refreshToken: res.data.refreshToken || null,
        sessionId: res.data.sessionId || null,
        mobileNumber: res.data.mobileNumber,
        email: res.data.email || email,
        role: res.data.role || 'USER',
        tokenType: res.data.tokenType || 'Bearer',
      };
      saveAuthData(authData);
      setAuth(authData);
      await loadProfile(authData.mobileNumber || email);
      return res;
    }
    throw new Error(res.message || 'Invalid OTP. Please try again.');
  };

  const loginWithGoogle = async (idToken) => {
    const res = await authApi.googleLogin(idToken);
    if (res.status !== 'SUCCESS' || !res.data) {
      throw new Error(res.message || 'Google Sign-In failed.');
    }
    if (res.data.requiresMpinSetup) {
      return res.data;
    }
    if (!res.data.token) {
      throw new Error(res.message || 'Google Sign-In did not return a session token.');
    }
    const authData = {
      token: res.data.token,
      refreshToken: res.data.refreshToken || null,
      sessionId: res.data.sessionId || null,
      mobileNumber: res.data.mobileNumber || null,
      email: res.data.email || null,
      fullName: res.data.fullName || null,
      hasMpin: Boolean(res.data.hasMpin),
      role: res.data.role || 'USER',
      tokenType: res.data.tokenType || 'Bearer',
    };
    saveAuthData(authData);
    setAuth(authData);
    await loadProfile(authData.mobileNumber || authData.email, authData);
    return res.data;
  };

  return (
    <AuthContext.Provider
      value={{
        auth,
        profile,
        profileError,
        isAuthenticated: !!auth?.token,
        loading,
        loginUser,
        loginWithOtp,
        loginWithEmailOtp,
        loginWithGoogle,
        logoutUser,
        loadProfile,
        setAuthDirect: (data) => {
          saveAuthData(data);
          setAuth(data);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
