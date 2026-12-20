import React, { useMemo, useState } from 'react';
import {
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, FileText } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TransactionRow } from '../../components/TransactionRow';
import { useAuth } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr, formatTimestamp } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'Statements'>;
type FilterType = 'ALL' | 'CREDIT' | 'DEBIT';

export const StatementsScreen: React.FC<Props> = ({ navigation }) => {
  const { profile, session } = useAuth();
  const { balance, transactions } = useWallet();
  const [filter, setFilter] = useState<FilterType>('ALL');
  const [daysRange, setDaysRange] = useState<30 | 90 | 0>(30);

  const filtered = useMemo(() => {
    const cutoff =
      daysRange > 0 ? Date.now() - daysRange * 24 * 60 * 60 * 1000 : 0;

    return transactions.filter((tx) => {
      if (filter !== 'ALL' && tx.type !== filter) return false;
      if (cutoff > 0) {
        const ts = new Date(tx.timestamp).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
      }
      return true;
    });
  }, [transactions, filter, daysRange]);

  const summary = useMemo(() => {
    let credits = 0;
    let debits = 0;
    for (const tx of filtered) {
      if (tx.status !== 'SUCCESS') continue;
      if (tx.type === 'CREDIT') credits += Number(tx.amount || 0);
      else debits += Number(tx.amount || 0);
    }
    return { credits, debits, net: credits - debits };
  }, [filtered]);

  const handleShareCsv = async () => {
    const header = 'Transaction ID,Type,Amount (INR),Counterparty,Channel,Status,Timestamp,Remarks';
    const rows = filtered.map((t) =>
      [
        t.transactionId,
        t.type,
        t.amount,
        `"${String(t.with || '').replace(/"/g, '""')}"`,
        t.channel || 'WALLET',
        t.status,
        `"${formatTimestamp(t.timestamp)}"`,
        `"${String(t.remarks || '').replace(/"/g, '""')}"`,
      ].join(',')
    );
    const body = [
      `ApnyPay Wallet Statement (${profile?.name || 'Member'} | +91 ${session?.mobileNumber || ''})`,
      `Current Balance: ${formatInr(balance)}`,
      '',
      header,
      ...rows,
    ].join('\n');

    await Share.share({
      title: 'ApnyPay Wallet Statement',
      message: body,
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Account Statement</Text>
        <Text style={styles.subtitle}>View your summary and export wallet history.</Text>

        {/* Summary Card */}
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View>
              <Text style={styles.heroLabel}>Closing Balance</Text>
              <Text style={styles.heroBal}>{formatInr(balance)}</Text>
            </View>
            <FileText size={24} color={COLORS.oliveGreen} />
          </View>
          <View style={styles.statsRow}>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Credits</Text>
              <Text style={styles.statVal}>+{formatInr(summary.credits)}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Debits</Text>
              <Text style={styles.statVal}>-{formatInr(summary.debits)}</Text>
            </View>
            <View style={styles.statBox}>
              <Text style={styles.statLabel}>Entries</Text>
              <Text style={styles.statVal}>{filtered.length}</Text>
            </View>
          </View>
        </View>

        {/* Filters */}
        <View style={styles.card}>
          <View style={styles.chipRow}>
            {(['ALL', 'CREDIT', 'DEBIT'] as FilterType[]).map((f) => (
              <TouchableOpacity
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.chip, filter === f && styles.chipActive]}
              >
                <Text style={[styles.chipText, filter === f && styles.chipTextActive]}>
                  {f === 'ALL' ? 'All' : f === 'CREDIT' ? 'Credits' : 'Debits'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.chipRow}>
            {[
              { label: 'Last 30 Days', val: 30 as const },
              { label: 'Last 90 Days', val: 90 as const },
              { label: 'All Time', val: 0 as const },
            ].map((d) => (
              <TouchableOpacity
                key={d.val}
                onPress={() => setDaysRange(d.val)}
                style={[styles.chip, daysRange === d.val && styles.chipActive]}
              >
                <Text style={[styles.chipText, daysRange === d.val && styles.chipTextActive]}>
                  {d.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <PrimaryButton
            title="Share / Export Statement (CSV)"
            onPress={handleShareCsv}
          />
        </View>

        {/* Matching Transactions */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Transactions ({filtered.length})</Text>
          {filtered.length === 0 ? (
            <Text style={styles.empty}>No transactions match the selected filter.</Text>
          ) : (
            filtered.slice(0, 25).map((tx) => (
              <TransactionRow
                key={tx.transactionId}
                transaction={tx}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: tx })}
              />
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '600', color: COLORS.primaryBrown },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  subtitle: { fontSize: 13, color: COLORS.secondaryText, marginTop: -8 },
  heroCard: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.lg,
    padding: 16,
    gap: 14,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  heroLabel: { fontSize: 12, color: COLORS.lightSage, fontWeight: '600' },
  heroBal: { fontSize: 24, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: RADIUS.md,
    padding: 10,
  },
  statLabel: { fontSize: 11, color: COLORS.lightSage },
  statVal: { fontSize: 13, fontWeight: '700', color: '#FFFFFF', marginTop: 2 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  chipRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  chipActive: { backgroundColor: COLORS.primaryBrown, borderColor: COLORS.primaryBrown },
  chipText: { fontSize: 12, fontWeight: '600', color: COLORS.primaryText },
  chipTextActive: { color: '#FFFFFF' },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  empty: { fontSize: 13, color: COLORS.secondaryText, textAlign: 'center', paddingVertical: 14 },
});
