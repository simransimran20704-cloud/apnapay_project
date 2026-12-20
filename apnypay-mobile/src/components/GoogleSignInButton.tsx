import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import Svg, { Path } from 'react-native-svg';
import { authApi } from '../api/authApi';
import { ENV } from '../config/env';
import { COLORS, RADIUS } from '../theme/tokens';

WebBrowser.maybeCompleteAuthSession();

interface ClientIds {
  webClientId: string;
  androidClientId: string;
  iosClientId: string;
}

interface GoogleSignInButtonProps {
  disabled?: boolean;
  onIdToken: (idToken: string) => Promise<void> | void;
  onCancel?: () => void;
  onError: (message: string) => void;
}

const GoogleMark: React.FC = () => (
  <Svg width={18} height={18} viewBox="0 0 24 24">
    <Path
      fill="#EA4335"
      d="M12 10.2v3.9h5.5c-.24 1.25-.96 2.31-2.04 3.02l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.48 0-.72-.06-1.42-.19-2.1H12z"
    />
    <Path
      fill="#34A853"
      d="M12 22c2.75 0 5.06-.91 6.75-2.47l-3.3-2.56c-.91.61-2.08.97-3.45.97-2.65 0-4.9-1.79-5.7-4.2H2.89v2.64C4.57 19.72 8.01 22 12 22z"
    />
    <Path
      fill="#FBBC05"
      d="M6.3 13.74c-.2-.61-.32-1.26-.32-1.94s.12-1.33.32-1.94V7.22H2.89A9.98 9.98 0 0 0 1.8 11.8c0 1.61.39 3.13 1.09 4.58l3.41-2.64z"
    />
    <Path
      fill="#4285F4"
      d="M12 5.66c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.63 14.74 1.8 12 1.8 8.01 1.8 4.57 4.08 2.89 7.22l3.41 2.64c.8-2.41 3.05-4.2 5.7-4.2z"
    />
  </Svg>
);

const ConfiguredGoogleRunner: React.FC<{
  clientIds: ClientIds;
  disabled?: boolean;
  onIdToken: (idToken: string) => Promise<void> | void;
  onCancel?: () => void;
  onError: (message: string) => void;
}> = ({ clientIds, disabled, onIdToken, onCancel, onError }) => {
  const [busy, setBusy] = useState(false);
  const handledTokenRef = useRef<string | null>(null);

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: clientIds.webClientId || undefined,
    androidClientId: clientIds.androidClientId || undefined,
    iosClientId: clientIds.iosClientId || undefined,
  });

  useEffect(() => {
    if (!response) return;

    if (response.type === 'success') {
      const idToken =
        response.authentication?.idToken ||
        (typeof response.params?.id_token === 'string' ? response.params.id_token : undefined);

      if (!idToken) {
        setBusy(false);
        onError('Google sign-in succeeded without an ID token.');
        return;
      }

      if (handledTokenRef.current === idToken) {
        return;
      }
      handledTokenRef.current = idToken;

      Promise.resolve(onIdToken(idToken)).finally(() => setBusy(false));
    } else if (response.type === 'cancel' || response.type === 'dismiss') {
      setBusy(false);
      onCancel?.();
    } else if (response.type === 'error') {
      setBusy(false);
      onError(response.error?.message || 'Google authentication failed.');
    }
  }, [response, onIdToken, onCancel, onError]);

  const handlePress = async () => {
    if (disabled || busy || !request) return;
    handledTokenRef.current = null;
    setBusy(true);
    try {
      await promptAsync();
    } catch (err: any) {
      setBusy(false);
      onError(err?.message || 'Unable to launch Google Sign-In.');
    }
  };

  return (
    <TouchableOpacity
      activeOpacity={0.85}
      disabled={disabled || busy || !request}
      onPress={handlePress}
      style={[styles.btn, (disabled || busy || !request) && styles.btnDisabled]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={COLORS.primaryBrown} />
      ) : (
        <View style={styles.row}>
          <GoogleMark />
          <Text style={styles.btnText}>Continue with Google</Text>
        </View>
      )}
    </TouchableOpacity>
  );
};

export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({
  disabled,
  onIdToken,
  onCancel,
  onError,
}) => {
  const [clientIds, setClientIds] = useState<ClientIds>({
    webClientId: ENV.GOOGLE_WEB_CLIENT_ID,
    androidClientId: ENV.GOOGLE_ANDROID_CLIENT_ID,
    iosClientId: ENV.GOOGLE_IOS_CLIENT_ID,
  });

  useEffect(() => {
    if (clientIds.webClientId || clientIds.androidClientId || clientIds.iosClientId) {
      return;
    }
    let mounted = true;
    authApi
      .getGoogleConfig()
      .then((res) => {
        if (!mounted || !res?.data) return;
        if (res.data.webClientId || res.data.androidClientId || res.data.iosClientId) {
          setClientIds({
            webClientId: res.data.webClientId || '',
            androidClientId: res.data.androidClientId || '',
            iosClientId: res.data.iosClientId || '',
          });
        }
      })
      .catch(() => {
        // Configuration check falls back gracefully to env values
      });
    return () => {
      mounted = false;
    };
  }, [clientIds.androidClientId, clientIds.iosClientId, clientIds.webClientId]);

  const hasConfiguredClientId = Boolean(
    clientIds.webClientId || clientIds.androidClientId || clientIds.iosClientId
  );

  if (!hasConfiguredClientId) {
    return (
      <TouchableOpacity
        activeOpacity={0.85}
        disabled={disabled}
        onPress={() =>
          onError(
            'Google Sign-In Client ID is not configured. Set EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID / EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID in apnypay-mobile/.env and GOOGLE_WEB_CLIENT_ID on auth-service.'
          )
        }
        style={[styles.btn, disabled && styles.btnDisabled]}
      >
        <View style={styles.row}>
          <GoogleMark />
          <Text style={styles.btnText}>Continue with Google</Text>
        </View>
      </TouchableOpacity>
    );
  }

  return (
    <ConfiguredGoogleRunner
      clientIds={clientIds}
      disabled={disabled}
      onIdToken={onIdToken}
      onCancel={onCancel}
      onError={onError}
    />
  );
};

const styles = StyleSheet.create({
  btn: {
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  btnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: COLORS.primaryText,
  },
});
