import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, ViewStyle } from 'react-native';
import { COLORS, RADIUS } from '../theme/tokens';

interface PrimaryButtonProps {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  variant?: 'olive' | 'brown' | 'outline';
  style?: ViewStyle;
}

export const PrimaryButton: React.FC<PrimaryButtonProps> = ({
  title,
  onPress,
  disabled = false,
  loading = false,
  variant = 'olive',
  style,
}) => {
  const isDisabled = disabled || loading;

  const containerStyle =
    variant === 'olive'
      ? styles.oliveBtn
      : variant === 'brown'
      ? styles.brownBtn
      : styles.outlineBtn;

  const textStyle =
    variant === 'olive'
      ? styles.oliveText
      : variant === 'brown'
      ? styles.brownText
      : styles.outlineText;

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={onPress}
      disabled={isDisabled}
      style={[styles.base, containerStyle, isDisabled && styles.disabled, style]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'brown' ? '#FFFFFF' : COLORS.primaryText}
        />
      ) : (
        <Text style={[styles.textBase, textStyle]}>{title}</Text>
      )}
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base: {
    height: 50,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  oliveBtn: {
    backgroundColor: COLORS.oliveGreen,
  },
  brownBtn: {
    backgroundColor: COLORS.primaryBrown,
  },
  outlineBtn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  disabled: {
    opacity: 0.45,
  },
  textBase: {
    fontSize: 15,
    fontWeight: '700',
  },
  oliveText: {
    color: COLORS.primaryText,
  },
  brownText: {
    color: '#FFFFFF',
  },
  outlineText: {
    color: COLORS.primaryBrown,
  },
});
