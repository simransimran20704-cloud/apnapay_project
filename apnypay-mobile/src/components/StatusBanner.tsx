import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';

interface StatusBannerProps {
  type: 'error' | 'success' | 'info';
  message: string;
}

export const StatusBanner: React.FC<StatusBannerProps> = ({ type, message }) => {
  if (!message) return null;

  const palette =
    type === 'error'
      ? { bg: COLORS.dangerBg, border: COLORS.dangerBorder, text: COLORS.danger }
      : type === 'success'
      ? { bg: COLORS.lightSage, border: COLORS.oliveGreen, text: COLORS.primaryText }
      : { bg: '#F2EFE8', border: COLORS.secondaryBrown, text: COLORS.primaryBrown };

  const Icon = type === 'error' ? AlertCircle : type === 'success' ? CheckCircle2 : Info;

  return (
    <View style={[styles.container, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <Icon size={16} color={palette.text} />
      <Text style={[styles.text, { color: palette.text }]}>{message}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginBottom: 14,
  },
  text: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '600',
  },
});
