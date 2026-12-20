import React from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApnyPayLogo } from '../components/ApnyPayLogo';
import { COLORS, RADIUS } from '../theme/tokens';

export const SplashScreen: React.FC = () => {
  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.center}>
        <ApnyPayLogo inverted subtitle="Pay Smart • Save Earthy" />
        <View style={styles.loaderBox}>
          <ActivityIndicator size="small" color={COLORS.oliveGreen} />
          <Text style={styles.statusText}>Restoring encrypted session...</Text>
        </View>
      </View>
      <Text style={styles.footerText}>ApnyPay Mobile • Secure API Gateway</Text>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.primaryBrown,
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingVertical: 32,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
  },
  loaderBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
  },
  statusText: {
    color: COLORS.lightSage,
    fontSize: 12,
    fontWeight: '600',
  },
  footerText: {
    textAlign: 'center',
    color: COLORS.lightSage,
    fontSize: 11,
    fontWeight: '500',
    opacity: 0.85,
  },
});
