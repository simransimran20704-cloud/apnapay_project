import React, { useCallback, useEffect, useState } from 'react';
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
import { ArrowLeft, CalendarClock, CheckCircle2, Trash2 } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AppStackParamList } from '../../navigation/types';
import { BillReminderItem, localStore } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'BillReminders'>;

const CATEGORIES: BillReminderItem['category'][] = [
  'Mobile',
  'Electricity',
  'DTH',
  'Broadband',
  'Rent',
];

export const BillRemindersScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const ownerId = session?.mobileNumber || 'guest';

  const [reminders, setReminders] = useState<BillReminderItem[]>([]);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<BillReminderItem['category']>('Electricity');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    const saved = await localStore.getBillReminders(ownerId);
    setReminders(saved);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async () => {
    setError('');
    setInfo('');
    const amt = Number(amount);
    if (title.trim().length < 2) {
      setError('Please enter a bill title.');
      return;
    }
    if (!Number.isFinite(amt) || amt <= 0) {
      setError('Please enter a valid bill amount.');
      return;
    }
    const cleanDue = dueDate.trim() || '25th of Month';

    const next: BillReminderItem = {
      id: `rem_${Date.now()}`,
      title: title.trim(),
      category,
      amount: amt,
      dueDate: cleanDue,
      paid: false,
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...reminders];
    setReminders(updated);
    await localStore.saveBillReminders(ownerId, updated);
    setTitle('');
    setAmount('');
    setDueDate('');
    setInfo('Bill reminder added.');
  };

  const togglePaid = async (id: string) => {
    const updated = reminders.map((r) => (r.id === id ? { ...r, paid: !r.paid } : r));
    setReminders(updated);
    await localStore.saveBillReminders(ownerId, updated);
  };

  const handleDelete = async (id: string) => {
    const updated = reminders.filter((r) => r.id !== id);
    setReminders(updated);
    await localStore.saveBillReminders(ownerId, updated);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Bill Reminders</Text>
        <Text style={styles.subtitle}>Keep track of upcoming utility and recharge dates.</Text>

        <StatusBanner type="error" message={error} />
        <StatusBanner type="success" message={info} />

        {/* Create Reminder */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <CalendarClock size={16} color={COLORS.primaryBrown} />
            <Text style={styles.cardTitle}>Add Reminder</Text>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.catRow}>
              {CATEGORIES.map((c) => {
                const active = category === c;
                return (
                  <TouchableOpacity
                    key={c}
                    onPress={() => setCategory(c)}
                    style={[styles.catChip, active && styles.catChipActive]}
                  >
                    <Text style={[styles.catText, active && styles.catTextActive]}>{c}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>

          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="Title (e.g. Home Electricity)"
            placeholderTextColor={COLORS.secondaryText}
          />
          <View style={styles.twoCol}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={amount}
              onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ''))}
              keyboardType="decimal-pad"
              placeholder="Amount (₹)"
              placeholderTextColor={COLORS.secondaryText}
            />
            <TextInput
              style={[styles.input, { flex: 1 }]}
              value={dueDate}
              onChangeText={setDueDate}
              placeholder="Due (e.g. 25 Dec)"
              placeholderTextColor={COLORS.secondaryText}
            />
          </View>

          <PrimaryButton title="Save Reminder" onPress={handleAdd} />
        </View>

        {/* Reminders List */}
        {reminders.length === 0 ? (
          <View style={styles.card}>
            <Text style={styles.empty}>No bill reminders saved.</Text>
          </View>
        ) : (
          reminders.map((r) => (
            <View key={r.id} style={styles.card}>
              <View style={styles.itemHead}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemTitle}>{r.title}</Text>
                  <Text style={styles.itemMeta}>
                    {r.category} • Due {r.dueDate}
                  </Text>
                </View>
                <Text style={styles.itemAmt}>{formatInr(r.amount)}</Text>
              </View>

              <View style={styles.actions}>
                <TouchableOpacity
                  onPress={() => togglePaid(r.id)}
                  style={[styles.statusBtn, r.paid && styles.statusBtnPaid]}
                >
                  <CheckCircle2
                    size={14}
                    color={r.paid ? COLORS.success : COLORS.primaryBrown}
                  />
                  <Text style={[styles.statusText, r.paid && styles.statusTextPaid]}>
                    {r.paid ? 'Paid' : 'Mark Paid'}
                  </Text>
                </TouchableOpacity>

                {!r.paid ? (
                  <TouchableOpacity
                    onPress={() => navigation.navigate('RechargeBills')}
                    style={styles.payNowBtn}
                  >
                    <Text style={styles.payNowText}>Pay Now</Text>
                  </TouchableOpacity>
                ) : null}

                <TouchableOpacity onPress={() => handleDelete(r.id)} style={{ marginLeft: 'auto' }}>
                  <Trash2 size={16} color={COLORS.danger} />
                </TouchableOpacity>
              </View>
            </View>
          ))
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
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  subtitle: { fontSize: 13, color: COLORS.secondaryText, marginTop: -8 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  catRow: { flexDirection: 'row', gap: 8 },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catChipActive: { backgroundColor: COLORS.primaryBrown, borderColor: COLORS.primaryBrown },
  catText: { fontSize: 12, fontWeight: '600', color: COLORS.primaryText },
  catTextActive: { color: '#FFFFFF' },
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
  twoCol: { flexDirection: 'row', gap: 10 },
  empty: { fontSize: 13, color: COLORS.secondaryText, textAlign: 'center', paddingVertical: 8 },
  itemHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  itemTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  itemMeta: { fontSize: 12, color: COLORS.secondaryText, marginTop: 2 },
  itemAmt: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statusBtnPaid: { backgroundColor: COLORS.lightSage, borderColor: COLORS.oliveGreen },
  statusText: { fontSize: 12, fontWeight: '600', color: COLORS.primaryBrown },
  statusTextPaid: { color: COLORS.success, fontWeight: '700' },
  payNowBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.oliveGreen,
  },
  payNowText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
});
