import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, PieChart } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../api/client';
import { transactionApi } from '../../api/transactionApi';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { localStore } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'Analytics'>;

export const AnalyticsScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const { transactions } = useWallet();
  const ownerId = session?.mobileNumber || 'guest';

  const [budget, setBudget] = useState(15000);
  const [budgetInput, setBudgetInput] = useState('15000');
  const [dailyLimit, setDailyLimit] = useState(200000);
  const [dailyLimitInput, setDailyLimitInput] = useState('200000');
  const [spentToday, setSpentToday] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadLimits = useCallback(async () => {
    try {
      const res = await transactionApi.getLimits();
      if (res.data) {
        const mb = Number(res.data.monthlyBudget || 15000);
        const dl = Number(res.data.dailyLimit || 200000);
        setBudget(mb);
        setBudgetInput(String(mb));
        setDailyLimit(dl);
        setDailyLimitInput(String(dl));
        setSpentToday(Number(res.data.spentToday || 0));
        await localStore.saveMonthlyBudget(ownerId, mb);
        return;
      }
    } catch {
      const saved = await localStore.getMonthlyBudget(ownerId);
      setBudget(saved);
      setBudgetInput(String(saved));
    }
  }, [ownerId]);

  useEffect(() => {
    loadLimits();
  }, [loadLimits]);

  const stats = useMemo(() => {
    let totalSpent = 0;
    let totalCredited = 0;
    const byChannel: Record<string, number> = {};

    for (const tx of transactions) {
      if (tx.status !== 'SUCCESS') continue;
      const amt = Number(tx.amount || 0);
      if (tx.type === 'DEBIT') {
        totalSpent += amt;
        byChannel[tx.channel] = (byChannel[tx.channel] || 0) + amt;
      } else {
        totalCredited += amt;
      }
    }

    const breakdown = Object.entries(byChannel)
      .map(([channel, amt]) => ({
        channel,
        amt,
        pct: totalSpent > 0 ? Math.round((amt / totalSpent) * 100) : 0,
      }))
      .sort((a, b) => b.amt - a.amt);

    const budgetRatio = budget > 0 ? Math.min(100, Math.round((totalSpent / budget) * 100)) : 0;

    return { totalSpent, totalCredited, breakdown, budgetRatio };
  }, [transactions, budget]);

  const handleSaveLimits = async () => {
    setError('');
    setSuccess('');
    const nextBudget = Number(budgetInput);
    const nextDaily = Number(dailyLimitInput);
    if (!Number.isFinite(nextBudget) || nextBudget < 500) {
      setError('Monthly budget must be at least ₹500.');
      return;
    }
    if (!Number.isFinite(nextDaily) || nextDaily < 100 || nextDaily > 200000) {
      setError('Daily transfer limit must be between ₹100 and ₹2,00,000.');
      return;
    }

    setSaving(true);
    try {
      const res = await transactionApi.updateLimits({
        monthlyBudget: nextBudget,
        dailyLimit: nextDaily,
      });
      if (res.data) {
        const mb = Number(res.data.monthlyBudget);
        const dl = Number(res.data.dailyLimit);
        setBudget(mb);
        setBudgetInput(String(mb));
        setDailyLimit(dl);
        setDailyLimitInput(String(dl));
        await localStore.saveMonthlyBudget(ownerId, mb);
      }
      setSuccess('Spending limits saved to MySQL.');
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to update spending limits.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Spending Analytics</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Live Ledger</Text>
          </View>
        </View>

        <View style={styles.kpiRow}>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Total Outflow</Text>
            <Text style={styles.kpiValue}>{formatInr(stats.totalSpent)}</Text>
          </View>
          <View style={styles.kpiCard}>
            <Text style={styles.kpiLabel}>Total Inflow</Text>
            <Text style={[styles.kpiValue, { color: COLORS.success }]}>
              {formatInr(stats.totalCredited)}
            </Text>
          </View>
        </View>

        {/* Budget & Daily Limit Controls */}
        <View style={styles.card}>
          <StatusBanner type="error" message={error} />
          <StatusBanner type="success" message={success} />

          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Monthly Spending Guard</Text>
            <Text style={styles.pctBadge}>{stats.budgetRatio}% used</Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${stats.budgetRatio}%`,
                  backgroundColor:
                    stats.budgetRatio >= 90 ? COLORS.danger : COLORS.oliveGreen,
                },
              ]}
            />
          </View>
          <Text style={styles.emptyText}>
            Daily Transfer Used: {formatInr(spentToday)} / {formatInr(dailyLimit)}
          </Text>
          <Text style={styles.chLabel}>Monthly Budget (₹)</Text>
          <TextInput
            style={styles.budgetInput}
            value={budgetInput}
            onChangeText={(v) => setBudgetInput(v.replace(/\D/g, ''))}
            keyboardType="number-pad"
          />
          <Text style={styles.chLabel}>Daily Transfer Limit (₹100 – ₹2,00,000)</Text>
          <View style={styles.budgetEditRow}>
            <TextInput
              style={styles.budgetInput}
              value={dailyLimitInput}
              onChangeText={(v) => setDailyLimitInput(v.replace(/\D/g, ''))}
              keyboardType="number-pad"
            />
            <TouchableOpacity
              onPress={handleSaveLimits}
              disabled={saving}
              style={styles.saveBtn}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save Limits'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Channel Breakdown */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <PieChart size={16} color={COLORS.primaryBrown} />
              <Text style={styles.cardTitle}>Spend by Channel</Text>
            </View>
          </View>

          {stats.breakdown.length === 0 ? (
            <Text style={styles.emptyText}>No outgoing wallet debits recorded yet.</Text>
          ) : (
            stats.breakdown.map((row) => (
              <View key={row.channel} style={styles.barBlock}>
                <View style={styles.rowBetween}>
                  <Text style={styles.chLabel}>{row.channel}</Text>
                  <Text style={styles.chAmt}>
                    {formatInr(row.amt)} ({row.pct}%)
                  </Text>
                </View>
                <View style={styles.barTrack}>
                  <View style={[styles.barFill, { width: `${row.pct}%` }]} />
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primaryText },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: COLORS.secondaryText },
  kpiValue: { fontSize: 18, fontWeight: '800', color: COLORS.primaryText, marginTop: 4 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  pctBadge: { fontSize: 11, fontWeight: '800', color: COLORS.primaryBrown },
  progressTrack: {
    height: 10,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', borderRadius: RADIUS.full },
  budgetEditRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  budgetInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  saveBtn: {
    backgroundColor: COLORS.primaryBrown,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
  },
  saveBtnText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
  emptyText: { fontSize: 12, color: COLORS.secondaryText },
  barBlock: { gap: 4 },
  chLabel: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  chAmt: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  barTrack: {
    height: 7,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  barFill: { height: '100%', backgroundColor: COLORS.primaryBrown, borderRadius: RADIUS.full },
});
