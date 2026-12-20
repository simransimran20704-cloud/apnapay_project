import React, { useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  RotateCcw,
  Share2,
  ShieldCheck,
} from 'lucide-react-native';
import { extractApiErrorMessage } from '../../api/client';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useNotifications } from '../../context/NotificationContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr, formatTimestamp } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'TransactionDetail'>;

export const TransactionDetailScreen: React.FC<Props> = ({ navigation, route }) => {
  const { refundTransaction } = useWallet();
  const { addNotification } = useNotifications();
  const [tx, setTx] = useState(route.params.transaction);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const isCredit = tx.type === 'CREDIT';
  const canReceiverRefund =
    tx.channel === 'P2P' &&
    tx.type === 'CREDIT' &&
    tx.status === 'SUCCESS' &&
    !tx.refunded;

  const handleShareReceipt = async () => {
    await Share.share({
      message: [
        'ApnyPay Digital Wallet Receipt (Demo Mode)',
        `Transaction ID: ${tx.transactionId}`,
        `Amount: ${formatInr(tx.amount)} (${tx.type})`,
        `Status: ${tx.status}`,
        `Channel: ${tx.channel}`,
        `Counterparty: ${tx.with}`,
        `Remarks: ${tx.remarks}`,
        `Date: ${formatTimestamp(tx.timestamp)}`,
      ].join('\n'),
    });
  };

  const handleRefund = async () => {
    setError('');
    setSuccess('');
    setLoading(true);
    try {
      const res = await refundTransaction(tx.transactionId);
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Refund failed.');
      }
      setTx((prev) => ({ ...prev, refunded: true }));
      setSuccess(
        `Refund processed (${res.data.refundTransactionId}). Funds returned to original sender.`
      );
      await addNotification({
        title: `Refund Issued (${formatInr(res.data.amount)})`,
        message: `Refund ${res.data.refundTransactionId} completed for ${tx.transactionId}.`,
        category: 'TXN',
      });
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to process refund.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.heroCard}>
          <View style={styles.heroIcon}>
            {isCredit ? (
              <ArrowDownLeft size={26} color={COLORS.primaryText} />
            ) : (
              <ArrowUpRight size={26} color={COLORS.primaryText} />
            )}
          </View>
          <Text style={styles.heroStatus}>{tx.status}</Text>
          <Text style={styles.heroAmount}>
            {isCredit ? '+' : '-'}
            {formatInr(tx.amount)}
          </Text>
          <Text style={styles.heroRemarks}>{tx.remarks || tx.channel}</Text>
        </View>

        <StatusBanner type="error" message={error} />
        <StatusBanner type="success" message={success} />

        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Transaction ID</Text>
            <Text style={styles.value}>{tx.transactionId}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Type</Text>
            <Text style={styles.value}>{tx.type}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Channel</Text>
            <Text style={styles.value}>{tx.channel}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>{isCredit ? 'From' : 'To'}</Text>
            <Text style={styles.value}>{tx.with}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Timestamp</Text>
            <Text style={styles.value}>{formatTimestamp(tx.timestamp)}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Risk Score</Text>
            <Text style={styles.value}>{tx.riskScore}/100</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Refund Status</Text>
            <Text style={styles.value}>{tx.refunded ? 'Refunded' : 'Not Refunded'}</Text>
          </View>
        </View>

        <View style={styles.securityNote}>
          <ShieldCheck size={15} color={COLORS.primaryBrown} />
          <Text style={styles.securityNoteText}>
            Backend-verified ledger record from MySQL (`txn_db`). P2P refunds can only be initiated
            by the receiving account or support/admin.
          </Text>
        </View>

        <View style={styles.actionStack}>
          <TouchableOpacity onPress={handleShareReceipt} style={styles.shareBtn}>
            <Share2 size={16} color={COLORS.primaryBrown} />
            <Text style={styles.shareText}>Share Receipt</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() =>
              navigation.navigate('SupportDisputes', { preselectedTxnId: tx.transactionId })
            }
            style={styles.shareBtn}
          >
            <Text style={styles.shareText}>Report Issue / Raise Dispute</Text>
          </TouchableOpacity>

          {canReceiverRefund ? (
            <PrimaryButton
              title="Issue P2P Refund to Sender"
              variant="brown"
              onPress={handleRefund}
              loading={loading}
            />
          ) : null}

          {tx.refunded ? (
            <View style={styles.refundedPill}>
              <RotateCcw size={14} color={COLORS.warning} />
              <Text style={styles.refundedText}>This transaction has already been refunded.</Text>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  heroCard: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.xl,
    padding: 22,
    alignItems: 'center',
    gap: 6,
  },
  heroIcon: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.oliveGreen,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  heroStatus: { fontSize: 11, fontWeight: '800', color: COLORS.lightSage, letterSpacing: 1 },
  heroAmount: { fontSize: 32, fontWeight: '800', color: '#FFFFFF' },
  heroRemarks: { fontSize: 13, color: COLORS.lightSage, textAlign: 'center' },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
    paddingBottom: 8,
  },
  label: { fontSize: 12, color: COLORS.secondaryText, fontWeight: '600' },
  value: { fontSize: 12, color: COLORS.primaryText, fontWeight: '700', maxWidth: '62%' },
  securityNote: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#F3ECE4',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  securityNoteText: { flex: 1, fontSize: 11, lineHeight: 16, color: COLORS.primaryBrown },
  actionStack: { gap: 10 },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  shareText: { fontSize: 14, fontWeight: '700', color: COLORS.primaryBrown },
  refundedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.warningBg,
    padding: 12,
    borderRadius: RADIUS.md,
  },
  refundedText: { fontSize: 12, fontWeight: '700', color: COLORS.warning },
});
