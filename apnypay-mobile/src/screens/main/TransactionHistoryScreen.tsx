import React, { useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Menu, Search, TrendingDown, TrendingUp } from 'lucide-react-native';
import { SideDrawerModal } from '../../components/SideDrawerModal';
import { StatusBanner } from '../../components/StatusBanner';
import { TransactionRow } from '../../components/TransactionRow';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr } from '../../utils/formatters';

type TypeFilter = 'ALL' | 'CREDIT' | 'DEBIT' | 'REFUNDED';
type StatusFilter = 'ALL' | 'SUCCESS' | 'PENDING' | 'FAILED';

export const TransactionHistoryScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { transactions, loading, error, refreshWallet } = useWallet();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const summary = useMemo(() => {
    let totalIn = 0;
    let totalOut = 0;
    for (const tx of transactions) {
      if (tx.status !== 'SUCCESS') continue;
      if (tx.type === 'CREDIT') totalIn += Number(tx.amount || 0);
      else totalOut += Number(tx.amount || 0);
    }
    return { totalIn, totalOut };
  }, [transactions]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter === 'REFUNDED') {
        if (!tx.refunded && tx.channel !== 'REFUND') return false;
      } else if (typeFilter !== 'ALL' && tx.type !== typeFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && String(tx.status || '').toUpperCase() !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        tx.transactionId.toLowerCase().includes(q) ||
        String(tx.with || '').toLowerCase().includes(q) ||
        String(tx.remarks || '').toLowerCase().includes(q) ||
        String(tx.channel || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, query, typeFilter, statusFilter]);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshWallet} />}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.menuBtn}>
              <Menu size={18} color={COLORS.primaryBrown} />
            </TouchableOpacity>
            <Text style={styles.title}>Passbook & History</Text>
          </View>
          <Text style={styles.countBadge}>{filtered.length} records</Text>
        </View>

        <StatusBanner type="error" message={error} />

        {/* Real Ledger Summary */}
        <View style={styles.summaryRow}>
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <TrendingUp size={15} color={COLORS.success} />
              <Text style={styles.summaryLabel}>Money In</Text>
            </View>
            <Text style={[styles.summaryVal, { color: COLORS.success }]}>
              {formatInr(summary.totalIn)}
            </Text>
          </View>
          <View style={styles.summaryCard}>
            <View style={styles.summaryTop}>
              <TrendingDown size={15} color={COLORS.primaryBrown} />
              <Text style={styles.summaryLabel}>Money Out</Text>
            </View>
            <Text style={styles.summaryVal}>{formatInr(summary.totalOut)}</Text>
          </View>
        </View>

        {/* Search Input */}
        <View style={styles.searchBox}>
          <Search size={17} color={COLORS.secondaryText} />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Search ID, mobile, channel, remarks..."
            placeholderTextColor={COLORS.secondaryText}
          />
        </View>

        {/* Type Filter Chips */}
        <View style={styles.chipRow}>
          {(['ALL', 'CREDIT', 'DEBIT', 'REFUNDED'] as TypeFilter[]).map((item) => (
            <TouchableOpacity
              key={item}
              onPress={() => setTypeFilter(item)}
              style={[styles.chip, typeFilter === item && styles.chipActive]}
            >
              <Text style={[styles.chipText, typeFilter === item && styles.chipTextActive]}>
                {item === 'ALL'
                  ? 'All'
                  : item === 'CREDIT'
                  ? 'Credits'
                  : item === 'DEBIT'
                  ? 'Debits'
                  : 'Refunds'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Status Filter Chips */}
        <View style={styles.chipRow}>
          {(['ALL', 'SUCCESS', 'PENDING', 'FAILED'] as StatusFilter[]).map((st) => (
            <TouchableOpacity
              key={st}
              onPress={() => setStatusFilter(st)}
              style={[styles.chip, statusFilter === st && styles.statusChipActive]}
            >
              <Text style={[styles.chipText, statusFilter === st && styles.statusChipTextActive]}>
                {st === 'ALL'
                  ? 'All Status'
                  : st === 'SUCCESS'
                  ? 'Successful'
                  : st === 'PENDING'
                  ? 'Pending'
                  : 'Failed'}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={styles.card}>
          {filtered.length === 0 ? (
            <Text style={styles.emptyText}>
              {transactions.length === 0
                ? 'No transactions found in your MySQL wallet ledger yet.'
                : 'No transactions match your search filter.'}
            </Text>
          ) : (
            filtered.map((tx) => (
              <TransactionRow
                key={tx.transactionId}
                transaction={tx}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: tx })}
              />
            ))
          )}
        </View>
      </ScrollView>
      <SideDrawerModal
        visible={drawerOpen}
        activeRoute="HistoryTab"
        onClose={() => setDrawerOpen(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 28, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 23, fontWeight: '800', color: COLORS.primaryText },
  countBadge: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryText,
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  summaryRow: { flexDirection: 'row', gap: 10 },
  summaryCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summaryLabel: { fontSize: 11, fontWeight: '700', color: COLORS.secondaryText },
  summaryVal: { fontSize: 16, fontWeight: '800', color: COLORS.primaryText, marginTop: 4 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 46,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.primaryText, fontWeight: '600' },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  chipActive: { backgroundColor: COLORS.oliveGreen, borderColor: COLORS.oliveGreen },
  statusChipActive: { backgroundColor: COLORS.primaryBrown, borderColor: COLORS.primaryBrown },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.secondaryText },
  chipTextActive: { color: COLORS.primaryText },
  statusChipTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  emptyText: {
    fontSize: 13,
    color: COLORS.secondaryText,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
