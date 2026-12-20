import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Car, CheckCircle2, Droplet, Flame, Smartphone, Tv, Zap } from 'lucide-react-native';
import { extractApiErrorMessage, generateIdempotencyKey } from '../../api/client';
import { PinKeypadModal } from '../../components/PinKeypadModal';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useNotifications } from '../../context/NotificationContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { SendMoneyResponseData } from '../../types/api';
import { formatInr } from '../../utils/formatters';
import { validateAmount } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'RechargeBills'>;

const BILL_CATEGORIES = [
  {
    id: 'MOBILE',
    label: 'Mobile',
    icon: Smartphone,
    operators: ['Jio Prepaid', 'Airtel Prepaid', 'Vi Prepaid', 'BSNL'],
    placeholder: '10-digit mobile number',
    plans: [199, 299, 599, 799],
  },
  {
    id: 'ELECTRICITY',
    label: 'Electricity',
    icon: Zap,
    operators: ['Tata Power', 'Adani Electricity', 'BSES Rajdhani', 'MSEDCL'],
    placeholder: 'Consumer / CA Number',
    plans: [650, 1240, 2100],
  },
  {
    id: 'DTH',
    label: 'DTH',
    icon: Tv,
    operators: ['Tata Play', 'Airtel Digital TV', 'Dish TV', 'Sun Direct'],
    placeholder: 'Subscriber ID',
    plans: [250, 399, 550],
  },
  {
    id: 'FASTAG',
    label: 'FASTag',
    icon: Car,
    operators: ['NHAI FASTag', 'ICICI FASTag', 'HDFC FASTag'],
    placeholder: 'Vehicle Number (e.g. DL01AB1234)',
    plans: [300, 500, 1000],
  },
  {
    id: 'GAS',
    label: 'Piped Gas',
    icon: Flame,
    operators: ['Mahanagar Gas', 'IGL Gas', 'Adani Total Gas'],
    placeholder: 'BP / Customer Number',
    plans: [450, 820, 1200],
  },
  {
    id: 'WATER',
    label: 'Water',
    icon: Droplet,
    operators: ['Delhi Jal Board', 'BMC Water', 'BWSSB'],
    placeholder: 'KNO / Consumer Number',
    plans: [280, 540, 900],
  },
] as const;

export const RechargeBillsScreen: React.FC<Props> = ({ navigation }) => {
  const { balance, sendMoney } = useWallet();
  const { addNotification } = useNotifications();

  const [catIdx, setCatIdx] = useState(0);
  const category = BILL_CATEGORIES[catIdx];

  const [operator, setOperator] = useState<string>(category.operators[0]);
  const [consumerId, setConsumerId] = useState('');
  const [amount, setAmount] = useState(String(category.plans[0]));
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('bill'));

  const [fieldError, setFieldError] = useState('');
  const [serverError, setServerError] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [pinError, setPinError] = useState('');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<SendMoneyResponseData | null>(null);

  const handleSelectCategory = (index: number) => {
    const next = BILL_CATEGORIES[index];
    setCatIdx(index);
    setOperator(next.operators[0]);
    setConsumerId('');
    setAmount(String(next.plans[0]));
    setFieldError('');
    setServerError('');
    setIdempotencyKey(generateIdempotencyKey('bill'));
  };

  const handleOpenPin = () => {
    setFieldError('');
    setServerError('');
    if (consumerId.trim().length < 5) {
      setFieldError(`Please enter a valid ${category.placeholder}.`);
      return;
    }
    const amtErr = validateAmount(amount, 1, 50000);
    if (amtErr) {
      setFieldError(amtErr);
      return;
    }
    if (parseFloat(amount) > balance) {
      setFieldError('Insufficient wallet balance. Please add demo funds first.');
      return;
    }
    setPinError('');
    setShowPin(true);
  };

  const handlePayBill = async (mpin: string) => {
    setPinError('');
    setLoading(true);
    try {
      const cleanRef = consumerId.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(-8);
      const target = `BILL-${category.id}-${cleanRef || 'DEMO'}`;
      const res = await sendMoney({
        toMobile: target,
        amount: parseFloat(amount),
        remarks: `${operator} (${category.label}) — ${consumerId.trim()}`,
        mpin,
        transferType: 'BILL_SIM',
        idempotencyKey,
      });

      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Bill payment failed.');
      }

      setShowPin(false);
      setReceipt(res.data);
      setIdempotencyKey(generateIdempotencyKey('bill'));
      await addNotification({
        title: `${category.label} Bill Paid (${formatInr(res.data.amount)})`,
        message: `${operator} payment confirmed (Simulated BBPS). Ref: ${res.data.transactionId}`,
        category: 'TXN',
      });
    } catch (errObj) {
      const msg = extractApiErrorMessage(errObj, 'Unable to process bill payment.');
      if (msg.toLowerCase().includes('mpin')) {
        setPinError(msg);
      } else {
        setShowPin(false);
        setServerError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
            <ArrowLeft size={18} color={COLORS.primaryBrown} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.titleRow}>
            <Text style={styles.title}>Recharge & Bills</Text>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>BBPS Demo</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>Wallet Balance: {formatInr(balance)}</Text>

          {receipt ? (
            <View style={styles.receiptCard}>
              <View style={styles.successIcon}>
                <CheckCircle2 size={32} color={COLORS.success} />
              </View>
              <Text style={styles.receiptTitle}>{category.label} Payment Confirmed</Text>
              <Text style={styles.receiptAmount}>{formatInr(receipt.amount)}</Text>
              <View style={styles.metaBox}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Transaction ID</Text>
                  <Text style={styles.metaValue}>{receipt.transactionId}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Biller</Text>
                  <Text style={styles.metaValue}>{operator}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Channel</Text>
                  <Text style={styles.metaValue}>{receipt.channel}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Balance After</Text>
                  <Text style={styles.metaValue}>{formatInr(receipt.balanceAfter)}</Text>
                </View>
              </View>
              <PrimaryButton title="Done" onPress={() => navigation.goBack()} />
            </View>
          ) : (
            <>
              <View style={styles.catGrid}>
                {BILL_CATEGORIES.map((item, idx) => {
                  const Icon = item.icon;
                  const active = idx === catIdx;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => handleSelectCategory(idx)}
                      style={[styles.catCard, active && styles.catCardActive]}
                    >
                      <Icon size={18} color={active ? COLORS.primaryText : COLORS.primaryBrown} />
                      <Text style={[styles.catText, active && styles.catTextActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={styles.card}>
                <StatusBanner type="error" message={serverError || fieldError} />

                <Text style={styles.label}>Select Operator / Biller</Text>
                <View style={styles.chipRow}>
                  {category.operators.map((op) => {
                    const selected = operator === op;
                    return (
                      <TouchableOpacity
                        key={op}
                        onPress={() => setOperator(op)}
                        style={[styles.chip, selected && styles.chipActive]}
                      >
                        <Text style={[styles.chipText, selected && styles.chipTextActive]}>
                          {op}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={[styles.label, styles.mt]}>{category.placeholder}</Text>
                <TextInput
                  style={styles.input}
                  value={consumerId}
                  onChangeText={(v) => {
                    setConsumerId(v);
                    setFieldError('');
                    setIdempotencyKey(generateIdempotencyKey('bill'));
                  }}
                  placeholder={category.placeholder}
                  placeholderTextColor={COLORS.secondaryText}
                />

                <Text style={[styles.label, styles.mt]}>Plan / Bill Amount (INR)</Text>
                <TextInput
                  style={styles.input}
                  value={amount}
                  onChangeText={(v) => {
                    setAmount(v.replace(/[^0-9.]/g, ''));
                    setFieldError('');
                    setIdempotencyKey(generateIdempotencyKey('bill'));
                  }}
                  keyboardType="decimal-pad"
                  placeholder="Amount"
                  placeholderTextColor={COLORS.secondaryText}
                />

                <View style={[styles.chipRow, { marginTop: 10, marginBottom: 14 }]}>
                  {category.plans.map((p) => (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setAmount(String(p))}
                      style={styles.planChip}
                    >
                      <Text style={styles.planChipText}>₹{p}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <StatusBanner
                  type="info"
                  message="Simulated Bill Payment (`BILL_SIM`): Debits your real MySQL wallet after backend MPIN verification. Real BBPS operator clearing is not connected."
                />

                <PrimaryButton title={`Pay ${formatInr(amount || 0)}`} onPress={handleOpenPin} />
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <PinKeypadModal
        visible={showPin}
        amount={Number(amount || 0)}
        recipientLabel={`${operator} (${consumerId.trim()})`}
        loading={loading}
        error={pinError}
        onClose={() => setShowPin(false)}
        onConfirm={handlePayBill}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: -8 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  catCard: {
    width: '31%',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingVertical: 12,
    alignItems: 'center',
    gap: 5,
  },
  catCardActive: {
    backgroundColor: COLORS.oliveGreen,
    borderColor: COLORS.oliveGreen,
  },
  catText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  catTextActive: { color: COLORS.primaryText },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  mt: { marginTop: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  chipActive: { backgroundColor: COLORS.primaryBrown, borderColor: COLORS.primaryBrown },
  chipText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  chipTextActive: { color: '#FFFFFF' },
  input: {
    height: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontSize: 14,
    fontWeight: '600',
  },
  planChip: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  planChipText: { fontSize: 12, fontWeight: '800', color: COLORS.primaryText },
  receiptCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
  },
  successIcon: {
    width: 60,
    height: 60,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  receiptTitle: { fontSize: 18, fontWeight: '800', color: COLORS.primaryText, textAlign: 'center' },
  receiptAmount: { fontSize: 30, fontWeight: '800', color: COLORS.primaryBrown, textAlign: 'center' },
  metaBox: {
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 14,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  metaLabel: { fontSize: 12, color: COLORS.secondaryText, fontWeight: '600' },
  metaValue: { fontSize: 12, color: COLORS.primaryText, fontWeight: '700' },
});
