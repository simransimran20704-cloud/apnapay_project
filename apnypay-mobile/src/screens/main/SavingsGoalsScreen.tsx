import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, PiggyBank, Plus, Trash2 } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AppStackParamList } from '../../navigation/types';
import { localStore, SavingsGoalItem } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'SavingsGoals'>;

export const SavingsGoalsScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const ownerId = session?.mobileNumber || 'guest';

  const [goals, setGoals] = useState<SavingsGoalItem[]>([]);
  const [title, setTitle] = useState('');
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    const saved = await localStore.getSavingsGoals(ownerId);
    setGoals(saved);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const totalSaved = useMemo(
    () => goals.reduce((sum, g) => sum + Number(g.savedAmount || 0), 0),
    [goals]
  );

  const handleCreate = async () => {
    setError('');
    setInfo('');
    const cleanTitle = title.trim();
    const targetNum = Number(target);
    if (cleanTitle.length < 2) {
      setError('Please enter a goal name.');
      return;
    }
    if (!Number.isFinite(targetNum) || targetNum < 100) {
      setError('Target amount must be at least ₹100.');
      return;
    }

    const next: SavingsGoalItem = {
      id: `goal_${Date.now()}`,
      title: cleanTitle,
      targetAmount: targetNum,
      savedAmount: 0,
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...goals];
    setGoals(updated);
    await localStore.saveSavingsGoals(ownerId, updated);
    setTitle('');
    setTarget('');
    setInfo(`Goal "${cleanTitle}" created.`);
  };

  const handleAddSavings = async (id: string, delta: number) => {
    const updated = goals.map((g) => {
      if (g.id !== id) return g;
      const nextSaved = Math.min(g.targetAmount, Math.max(0, g.savedAmount + delta));
      return { ...g, savedAmount: nextSaved };
    });
    setGoals(updated);
    await localStore.saveSavingsGoals(ownerId, updated);
  };

  const handleDelete = async (id: string) => {
    const updated = goals.filter((g) => g.id !== id);
    setGoals(updated);
    await localStore.saveSavingsGoals(ownerId, updated);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Savings Goals</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Demo Tracker</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Set personal saving targets and track your progress.
        </Text>

        {/* Summary */}
        <View style={styles.hero}>
          <PiggyBank size={26} color={COLORS.oliveGreen} />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroLabel}>Total Goal Savings (Demo)</Text>
            <Text style={styles.heroVal}>{formatInr(totalSaved)}</Text>
          </View>
        </View>

        <StatusBanner type="error" message={error} />
        <StatusBanner type="success" message={info} />

        {/* Create Goal */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>New Savings Goal</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Goal title (e.g. Emergency Fund)"
            placeholderTextColor={COLORS.secondaryText}
          />
          <TextInput
            style={styles.input}
            value={target}
            onChangeText={(t) => setTarget(t.replace(/[^\d]/g, ''))}
            keyboardType="number-pad"
            placeholder="Target amount (₹)"
            placeholderTextColor={COLORS.secondaryText}
          />
          <PrimaryButton title="Create Goal" onPress={handleCreate} />
        </View>

        {/* Goals List */}
        {goals.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.empty}>No savings goals created yet.</Text>
          </View>
        ) : (
          goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.savedAmount / g.targetAmount) * 100)) : 0;
            return (
              <View key={g.id} style={styles.card}>
                <View style={styles.goalHead}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.goalTitle}>{g.title}</Text>
                    <Text style={styles.goalMeta}>
                      {formatInr(g.savedAmount)} of {formatInr(g.targetAmount)} ({pct}%)
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => handleDelete(g.id)}>
                    <Trash2 size={16} color={COLORS.danger} />
                  </TouchableOpacity>
                </View>

                <View style={styles.track}>
                  <View style={[styles.fill, { width: `${pct}%` }]} />
                </View>

                <View style={styles.quickRow}>
                  {[200, 500, 1000].map((amt) => (
                    <TouchableOpacity
                      key={amt}
                      onPress={() => handleAddSavings(g.id, amt)}
                      style={styles.chipBtn}
                    >
                      <Plus size={12} color={COLORS.primaryBrown} />
                      <Text style={styles.chipText}>₹{amt}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 14, fontWeight: '600', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  subtitle: { fontSize: 13, color: COLORS.secondaryText, marginTop: -8 },
  hero: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.lg,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  heroLabel: { fontSize: 12, color: COLORS.lightSage, fontWeight: '600' },
  heroVal: { fontSize: 22, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  input: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.primaryText,
  },
  empty: { fontSize: 13, color: COLORS.secondaryText, textAlign: 'center', paddingVertical: 8 },
  goalHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  goalTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  goalMeta: { fontSize: 12, color: COLORS.secondaryText, marginTop: 2 },
  track: {
    height: 8,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.oliveGreen,
  },
  quickRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  chipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightSage,
  },
  chipText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
});
