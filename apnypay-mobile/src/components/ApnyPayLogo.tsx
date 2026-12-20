import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Wallet } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';

interface ApnyPayLogoProps {
  inverted?: boolean;
  subtitle?: string;
}

export const ApnyPayLogo: React.FC<ApnyPayLogoProps> = ({
  inverted = false,
  subtitle = 'Digital Wallet',
}) => {
  return (
    <View style={styles.row}>
      <View
        style={[
          styles.badge,
          { backgroundColor: inverted ? COLORS.oliveGreen : COLORS.primaryBrown },
        ]}
      >
        <Wallet
          size={22}
          color={inverted ? COLORS.primaryText : '#FFFFFF'}
          strokeWidth={2.2}
        />
      </View>
      <View>
        <View style={styles.titleRow}>
          <Text style={[styles.brandMain, { color: inverted ? '#FFFFFF' : COLORS.primaryText }]}>
            Apny
          </Text>
          <Text
            style={[
              styles.brandAccent,
              { color: inverted ? COLORS.oliveGreen : COLORS.primaryBrown },
            ]}
          >
            Pay
          </Text>
        </View>
        {subtitle ? (
          <Text
            style={[
              styles.subtitle,
              { color: inverted ? COLORS.lightSage : COLORS.secondaryText },
            ]}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  badge: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  brandMain: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  brandAccent: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
});
