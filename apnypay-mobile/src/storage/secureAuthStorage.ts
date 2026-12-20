import * as SecureStore from 'expo-secure-store';
import { StoredAuthSession } from '../types/api';

const AUTH_SECURE_KEY = 'apnypay_secure_auth_session_v1';

/**
 * Stores ONLY authentication tokens & session metadata in Android Keystore / iOS Keychain.
 * Never persists passwords, MPINs, or raw OTPs.
 */
export const secureAuthStorage = {
  async getSession(): Promise<StoredAuthSession | null> {
    try {
      const raw = await SecureStore.getItemAsync(AUTH_SECURE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StoredAuthSession;
      if (!parsed?.token) {
        await SecureStore.deleteItemAsync(AUTH_SECURE_KEY);
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  },

  async saveSession(session: StoredAuthSession | null): Promise<void> {
    if (!session) {
      await SecureStore.deleteItemAsync(AUTH_SECURE_KEY);
      return;
    }
    await SecureStore.setItemAsync(AUTH_SECURE_KEY, JSON.stringify(session));
  },

  async clearSession(): Promise<void> {
    await SecureStore.deleteItemAsync(AUTH_SECURE_KEY);
  },
};
