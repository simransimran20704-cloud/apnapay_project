import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Eye, EyeOff, PlusCircle, RefreshCw, Send } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { formatInr } from '../utils/formatters';

interface BalanceCardProps {
  balance: number;
  loading?: boolean;
  hideBalance: boolean;
  onToggleHide: () => void;
  onRefresh: () => void;
  onSendPress?: () => void;
  onAddPress?: () => void;
  upiHandle?: string;
}

export const BalanceCard: React.FC<BalanceCardProps> = ({
  balance,
  loading = false,
  hideBalance,
  onToggleHide,
  onRefresh,
  onSendPress,
  onAddPress,
  upiHandle,
}) => {
  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View>
          <Text style={styles.label}>APNYPAY DEMO WALLET BALANCE</Text>
          {upiHandle ? <Text style={styles.handle}>{upiHandle} (Demo)</Text> : null}
        </View>
        <View style={styles.actions}>
          <TouchableOpacity onPress={onRefresh} style={styles.checkBalBtn}>
            <RefreshCw size={13} color={COLORS.primaryText} />
            <Text style={styles.checkBalText}>Check Balance</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onToggleHide} style={styles.iconBtn}>
            {hideBalance ? (
              <Eye size={16} color={COLORS.primaryBrown} />
            ) : (
              <EyeOff size={16} color={COLORS.primaryBrown} />
            )}
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <ActivityIndicator
          size="small"
          color={COLORS.primaryBrown}
          style={{ alignSelf: 'flex-start', marginVertical: 14 }}
        />
      ) : (
        <Text style={styles.amount}>{hideBalance ? '₹ ••••••' : formatInr(balance)}</Text>
      )}
      <Text style={styles.bankNote}>
        Demo Wallet Ledger • Bank account balance requires partner integration
      </Text>

      {(onSendPress || onAddPress) ? (
        <View style={styles.btnRow}>
          {onSendPress ? (
            <TouchableOpacity onPress={onSendPress} style={styles.sendBtn} activeOpacity={0.85}>
              <Send size={15} color={COLORS.primaryText} />
              <Text style={styles.sendText}>Send Money</Text>
            </TouchableOpacity>
          ) : null}
          {onAddPress ? (
            <TouchableOpacity onPress={onAddPress} style={styles.addBtn} activeOpacity={0.85}>
              <PlusCircle size={15} color="#FFFFFF" />
              <Text style={styles.addText}>Add Money</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.secondaryText,
    letterSpacing: 0.6,
  },
  handle: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primaryBrown,
    marginTop: 2,
  },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkBalBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.lightSage,
  },
  checkBalText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryText,
  },
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  amount: {
    fontSize: 32,
    fontWeight: '800',
    color: COLORS.primaryText,
    marginTop: 10,
    marginBottom: 4,
  },
  bankNote: {
    fontSize: 11,
    color: COLORS.secondaryText,
    marginBottom: 10,
  },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
  sendBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.oliveGreen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  sendText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  addBtn: {
    flex: 1,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryBrown,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  addText: { fontSize: 13, fontWeight: '700', color: '#FFFFFF' },
});
