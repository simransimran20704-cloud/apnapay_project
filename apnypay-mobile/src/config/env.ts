import { Platform } from 'react-native';

/**
 * Resolves the API Gateway base URL cleanly without exposing any backend secrets.
 * Configure EXPO_PUBLIC_API_BASE_URL in apnypay-mobile/.env (dev) or EAS build environment (APK/prod).
 */
function resolveDefaultGatewayUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_API_BASE_URL?.trim();
  if (fromEnv) {
    return fromEnv.replace(/\/+$/, '');
  }
  if (__DEV__) {
    if (Platform.OS === 'android') {
      // 10.0.2.2 maps to host machine localhost inside Android Studio Emulator.
      return 'http://10.0.2.2:8080';
    }
    return 'http://localhost:8080';
  }
  // Never silently fall back to localhost or a hardcoded LAN IP in production/preview APKs.
  return '';
}

const apiBaseUrl = resolveDefaultGatewayUrl();

export const ENV = {
  API_BASE_URL: apiBaseUrl,
  IS_API_CONFIGURED: Boolean(apiBaseUrl),
  REQUEST_TIMEOUT_MS: 20000,
  GOOGLE_WEB_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID?.trim() || '',
  GOOGLE_ANDROID_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID?.trim() || '',
  GOOGLE_IOS_CLIENT_ID: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim() || '',
} as const;
