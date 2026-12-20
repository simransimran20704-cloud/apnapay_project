import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ArrowDownLeft, ArrowUpRight, RotateCcw } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { TransactionRecord } from '../types/api';
import { formatInr, formatTimestamp } from '../utils/formatters';

interface TransactionRowProps {
  transaction: TransactionRecord;
  onPress: () => void;
}

export const TransactionRow: React.FC<TransactionRowProps> = ({ transaction, onPress }) => {
  const isCredit = transaction.type === 'CREDIT';
  const isRefund = transaction.channel === 'REFUND' || transaction.refunded;

  const statusColor =
    transaction.status === 'SUCCESS'
      ? COLORS.success
      : transaction.status === 'PENDING'
      ? COLORS.warning
      : COLORS.danger;

  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.78}>
      <View
        style={[
          styles.iconBox,
          { backgroundColor: isCredit ? COLORS.lightSage : '#F3ECE4' },
        ]}
      >
        {isRefund ? (
          <RotateCcw size={16} color={COLORS.primaryBrown} />
        ) : isCredit ? (
          <ArrowDownLeft size={17} color={COLORS.success} />
        ) : (
          <ArrowUpRight size={17} color={COLORS.primaryBrown} />
        )}
      </View>

      <View style={styles.meta}>
        <Text style={styles.title} numberOfLines={1}>
          {transaction.remarks || transaction.channel}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {transaction.with} • {formatTimestamp(transaction.timestamp)}
        </Text>
        <View style={styles.tagRow}>
          <Text style={styles.channelTag}>{transaction.channel}</Text>
          {transaction.refunded ? <Text style={styles.refundedTag}>REFUNDED</Text> : null}
        </View>
      </View>

      <View style={styles.right}>
        <Text
          style={[
            styles.amount,
            { color: isCredit ? COLORS.success : COLORS.primaryText },
          ]}
        >
          {isCredit ? '+' : '-'}
          {formatInr(transaction.amount)}
        </Text>
        <Text style={[styles.status, { color: statusColor }]}>{transaction.status}</Text>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: '#F2EFE8',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: { flex: 1 },
  title: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  sub: { fontSize: 11, color: COLORS.secondaryText, marginTop: 2 },
  tagRow: { flexDirection: 'row', gap: 6, marginTop: 4 },
  channelTag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    backgroundColor: '#F4EFE8',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  refundedTag: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.warning,
    backgroundColor: COLORS.warningBg,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  right: { alignItems: 'flex-end' },
  amount: { fontSize: 14, fontWeight: '800' },
  status: { fontSize: 10, fontWeight: '700', marginTop: 3 },
});
