import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, PauseCircle, PlayCircle, Repeat, Trash2 } from 'lucide-react-native';
import { extractApiErrorMessage, generateIdempotencyKey } from '../../api/client';
import { PinKeypadModal } from '../../components/PinKeypadModal';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { AutopayMandate, localStore } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr, formatTimestamp } from '../../utils/formatters';
import { validateAmount } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'AutoPay'>;

export const AutoPayScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const { balance, sendMoney } = useWallet();
  const { addNotification } = useNotifications();
  const ownerId = session?.mobileNumber || 'guest';

  const [mandates, setMandates] = useState<AutopayMandate[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<'MONTHLY' | 'WEEKLY'>('MONTHLY');

  const [pendingMandate, setPendingMandate] = useState<AutopayMandate | null>(null);
  const [pinError, setPinError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    const saved = await localStore.getAutopayMandates(ownerId);
    if (saved.length === 0) {
      const seed: AutopayMandate[] = [
        {
          id: 'AP-DEMO-1',
          title: 'Fiber Broadband Plan',
          billerTarget: 'BILL-AUTOPAY-FIBER',
          amount: 799,
          frequency: 'MONTHLY',
          status: 'ACTIVE',
          createdAt: new Date().toISOString(),
        },
        {
          id: 'AP-DEMO-2',
          title: 'Cloud Storage Subscription',
          billerTarget: 'BILL-AUTOPAY-CLOUD',
          amount: 199,
          frequency: 'MONTHLY',
          status: 'PAUSED',
          createdAt: new Date().toISOString(),
        },
      ];
      await localStore.saveAutopayMandates(ownerId, seed);
      setMandates(seed);
    } else {
      setMandates(saved);
    }
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleAddMandate = async () => {
    setError('');
    setSuccess('');
    if (title.trim().length < 3) {
      setError('Enter a subscription or biller name (min 3 chars).');
      return;
    }
    const aErr = validateAmount(amount, 1, 25000);
    if (aErr) {
      setError(aErr);
      return;
    }
    const cleanTag = title.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) || 'PLAN';
    const nextItem: AutopayMandate = {
      id: `AP-${Date.now().toString(36).toUpperCase()}`,
      title: title.trim(),
      billerTarget: `BILL-AUTOPAY-${cleanTag}`,
      amount: parseFloat(amount),
      frequency,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    const updated = [nextItem, ...mandates];
    setMandates(updated);
    await localStore.saveAutopayMandates(ownerId, updated);
    setTitle('');
    setAmount('');
    setShowForm(false);
    setSuccess(`Demo AutoPay mandate "${nextItem.title}" created.`);
  };

  const togglePause = async (id: string) => {
    const updated: AutopayMandate[] = mandates.map((m) =>
      m.id === id ? { ...m, status: m.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE' } : m
    );
    setMandates(updated);
    await localStore.saveAutopayMandates(ownerId, updated);
  };

  const removeMandate = async (id: string) => {
    const updated = mandates.filter((m) => m.id !== id);
    setMandates(updated);
    await localStore.saveAutopayMandates(ownerId, updated);
  };

  const triggerExecuteNow = (mandate: AutopayMandate) => {
    setError('');
    setSuccess('');
    if (mandate.amount > balance) {
      setError(`Insufficient balance (${formatInr(balance)}) for AutoPay debit.`);
      return;
    }
    setPinError('');
    setPendingMandate(mandate);
  };

  const handleConfirmExecute = async (mpin: string) => {
    if (!pendingMandate) return;
    setLoading(true);
    setPinError('');
    try {
      const res = await sendMoney({
        toMobile: pendingMandate.billerTarget,
        amount: pendingMandate.amount,
        remarks: `AutoPay (Demo): ${pendingMandate.title}`,
        mpin,
        transferType: 'BILL_SIM',
        idempotencyKey: generateIdempotencyKey('autopay'),
      });
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'AutoPay execution failed.');
      }
      const nowIso = new Date().toISOString();
      const updated = mandates.map((m) =>
        m.id === pendingMandate.id ? { ...m, lastPaidAt: nowIso } : m
      );
      setMandates(updated);
      await localStore.saveAutopayMandates(ownerId, updated);
      await addNotification({
        title: `AutoPay Executed (${formatInr(res.data.amount)})`,
        message: `${pendingMandate.title} debited from MySQL wallet. Ref: ${res.data.transactionId}`,
        category: 'TXN',
      });
      setSuccess(`Paid ${formatInr(res.data.amount)} for ${pendingMandate.title} (${res.data.transactionId}).`);
      setPendingMandate(null);
    } catch (errObj) {
      const msg = extractApiErrorMessage(errObj, 'AutoPay execution failed.');
      if (msg.toLowerCase().includes('mpin')) {
        setPinError(msg);
      } else {
        setPendingMandate(null);
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerRow}>
          <View>
            <View style={styles.titleRow}>
              <Text style={styles.title}>Wallet AutoPay</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Simulated Mandate</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>Balance: {formatInr(balance)}</Text>
          </View>
          <TouchableOpacity onPress={() => setShowForm((v) => !v)} style={styles.newBtn}>
            <Text style={styles.newBtnText}>{showForm ? 'Close' : '+ New'}</Text>
          </TouchableOpacity>
        </View>

        <StatusBanner type="error" message={error} />
        <StatusBanner type="success" message={success} />
        <StatusBanner
          type="info"
          message="Simulated Wallet AutoPay (Not live NPCI UPI AutoPay): Mandates are saved locally and execute real MySQL demo debits (`BILL_SIM`) only when you authorize with MPIN."
        />

        {showForm ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Create Demo AutoPay Mandate</Text>
            <Text style={styles.label}>Merchant / Subscription Name</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. Music Streaming, Gym Plan"
              placeholderTextColor={COLORS.secondaryText}
            />
            <Text style={[styles.label, { marginTop: 10 }]}>Mandate Amount (INR)</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))}
              placeholder="499"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="decimal-pad"
            />
            <View style={styles.freqRow}>
              {(['MONTHLY', 'WEEKLY'] as const).map((f) => (
                <TouchableOpacity
                  key={f}
                  onPress={() => setFrequency(f)}
                  style={[styles.freqChip, frequency === f && styles.freqChipActive]}
                >
                  <Text style={[styles.freqText, frequency === f && styles.freqTextActive]}>{f}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <PrimaryButton title="Save AutoPay Mandate" onPress={handleAddMandate} />
          </View>
        ) : null}

        {mandates.map((m) => (
          <View key={m.id} style={styles.card}>
            <View style={styles.mandateTop}>
              <View style={styles.mandateIcon}>
                <Repeat size={18} color={COLORS.primaryBrown} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mTitle}>{m.title}</Text>
                <Text style={styles.mSub}>
                  {formatInr(m.amount)} • {m.frequency} • {m.status}
                </Text>
                {m.lastPaidAt ? (
                  <Text style={styles.lastPaid}>Last executed: {formatTimestamp(m.lastPaidAt)}</Text>
                ) : null}
              </View>
              <TouchableOpacity onPress={() => removeMandate(m.id)} style={{ padding: 4 }}>
                <Trash2 size={16} color={COLORS.danger} />
              </TouchableOpacity>
            </View>

            <View style={styles.actionRow}>
              <TouchableOpacity onPress={() => togglePause(m.id)} style={styles.pauseBtn}>
                {m.status === 'ACTIVE' ? (
                  <PauseCircle size={15} color={COLORS.primaryBrown} />
                ) : (
                  <PlayCircle size={15} color={COLORS.success} />
                )}
                <Text style={styles.pauseText}>
                  {m.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => triggerExecuteNow(m)}
                disabled={m.status !== 'ACTIVE'}
                style={[styles.payBtn, m.status !== 'ACTIVE' && { opacity: 0.45 }]}
              >
                <Text style={styles.payText}>Pay Cycle Now (Demo)</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>

      <PinKeypadModal
        visible={Boolean(pendingMandate)}
        amount={pendingMandate?.amount || 0}
        recipientLabel={pendingMandate?.title || 'AutoPay'}
        loading={loading}
        error={pinError}
        onClose={() => setPendingMandate(null)}
        onConfirm={handleConfirmExecute}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: 2 },
  newBtn: {
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  newBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  input: {
    height: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontSize: 14,
    fontWeight: '600',
  },
  freqRow: { flexDirection: 'row', gap: 8, marginVertical: 4 },
  freqChip: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  freqChipActive: { backgroundColor: COLORS.oliveGreen, borderColor: COLORS.oliveGreen },
  freqText: { fontSize: 12, fontWeight: '700', color: COLORS.secondaryText },
  freqTextActive: { color: COLORS.primaryText },
  mandateTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  mandateIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primaryText },
  mSub: { fontSize: 11, color: COLORS.secondaryText, marginTop: 2 },
  lastPaid: { fontSize: 10, color: COLORS.success, fontWeight: '600', marginTop: 2 },
  actionRow: { flexDirection: 'row', gap: 8 },
  pauseBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  pauseText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  payBtn: {
    flex: 2,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primaryBrown,
    alignItems: 'center',
    justifyContent: 'center',
  },
  payText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
});
