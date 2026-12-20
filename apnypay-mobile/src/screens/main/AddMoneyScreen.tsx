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
import { ArrowLeft, CheckCircle2, Landmark } from 'lucide-react-native';
import { extractApiErrorMessage, generateIdempotencyKey } from '../../api/client';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useNotifications } from '../../context/NotificationContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr } from '../../utils/formatters';
import { validateAmount } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'AddMoney'>;

const DEMO_SOURCES = ['Demo Sandbox Bank', 'Demo UPI Collect', 'Demo Debit Card'];
const PRESETS = [100, 500, 1000, 5000];

export const AddMoneyScreen: React.FC<Props> = ({ navigation, route }) => {
  const { balance, topUpWallet } = useWallet();
  const { addNotification } = useNotifications();

  const [amount, setAmount] = useState(
    route.params?.presetAmount ? String(route.params.presetAmount) : ''
  );
  const [source, setSource] = useState(route.params?.presetSource || DEMO_SOURCES[0]);
  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('topup'));

  const [amountError, setAmountError] = useState('');
  const [serverError, setServerError] = useState('');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<{
    transactionId: string;
    amount: number;
    newBalance: number;
    channel: string;
  } | null>(null);

  const handleAmountChange = (val: string) => {
    const cleaned = val.replace(/[^0-9.]/g, '');
    setAmount(cleaned);
    setAmountError(validateAmount(cleaned, 1, 50000));
    setServerError('');
    setIdempotencyKey(generateIdempotencyKey('topup'));
  };

  const handleAddMoney = async () => {
    setServerError('');
    const err = validateAmount(amount, 1, 50000);
    setAmountError(err);
    if (err) return;

    setLoading(true);
    try {
      const res = await topUpWallet({
        amount: parseFloat(amount),
        source,
        idempotencyKey,
      });
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Top-up failed.');
      }
      setReceipt(res.data);
      setIdempotencyKey(generateIdempotencyKey('topup'));
      await addNotification({
        title: `Added ${formatInr(res.data.amount)} (Demo)`,
        message: `Wallet credited via ${source}. Ref: ${res.data.transactionId}`,
        category: 'TXN',
      });
    } catch (errObj) {
      setServerError(extractApiErrorMessage(errObj, 'Unable to process demo wallet top-up.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
            <ArrowLeft size={18} color={COLORS.primaryBrown} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.titleRow}>
            <Text style={styles.title}>Add Money</Text>
            <View style={styles.demoTag}>
              <Text style={styles.demoTagText}>Demo Mode</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>
            Current Balance: {formatInr(balance)} • Credits real MySQL wallet via simulated bank
          </Text>

          {receipt ? (
            <View style={styles.receiptCard}>
              <View style={styles.successIcon}>
                <CheckCircle2 size={32} color={COLORS.success} />
              </View>
              <Text style={styles.receiptTitle}>Demo Top-Up Successful</Text>
              <Text style={styles.receiptAmount}>{formatInr(receipt.amount)}</Text>
              <View style={styles.metaBox}>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Transaction ID</Text>
                  <Text style={styles.metaValue}>{receipt.transactionId}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Channel</Text>
                  <Text style={styles.metaValue}>{receipt.channel}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Updated Balance</Text>
                  <Text style={styles.metaValue}>{formatInr(receipt.newBalance)}</Text>
                </View>
              </View>
              <PrimaryButton title="Done" onPress={() => navigation.goBack()} />
            </View>
          ) : (
            <View style={styles.card}>
              <StatusBanner type="error" message={serverError} />

              <Text style={styles.label}>Amount (INR ₹1 – ₹50,000)</Text>
              <View style={[styles.amountBox, amountError ? styles.inputErrorBorder : null]}>
                <Text style={styles.rupee}>₹</Text>
                <TextInput
                  style={styles.amountInput}
                  value={amount}
                  onChangeText={handleAmountChange}
                  placeholder="0.00"
                  placeholderTextColor={COLORS.secondaryText}
                  keyboardType="decimal-pad"
                />
              </View>
              {amountError ? <Text style={styles.fieldError}>{amountError}</Text> : null}

              <View style={styles.presetRow}>
                {PRESETS.map((p) => (
                  <TouchableOpacity
                    key={p}
                    onPress={() => handleAmountChange(String(p))}
                    style={styles.presetChip}
                  >
                    <Text style={styles.presetText}>+₹{p.toLocaleString('en-IN')}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.label, styles.mt]}>Simulated Funding Source</Text>
              <View style={styles.sourceList}>
                {DEMO_SOURCES.map((item) => {
                  const selected = source === item;
                  return (
                    <TouchableOpacity
                      key={item}
                      onPress={() => setSource(item)}
                      style={[styles.sourceItem, selected && styles.sourceItemActive]}
                    >
                      <Landmark
                        size={16}
                        color={selected ? COLORS.primaryText : COLORS.secondaryText}
                      />
                      <Text style={[styles.sourceText, selected && styles.sourceTextActive]}>
                        {item}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <StatusBanner
                type="info"
                message="Simulated Demo Mode: No real bank or UPI debit occurs. A single X-Idempotency-Key protects retries against duplicate credits."
              />

              <PrimaryButton
                title={`Add ${amount && !amountError ? formatInr(amount) : 'Money'} (Demo)`}
                onPress={handleAddMoney}
                loading={loading}
                disabled={Boolean(validateAmount(amount, 1, 50000))}
              />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  flex: { flex: 1 },
  scroll: { padding: 18, paddingBottom: 32 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 14 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 23, fontWeight: '800', color: COLORS.primaryText },
  demoTag: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  demoTagText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: 4, marginBottom: 16 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  mt: { marginTop: 16 },
  amountBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 58,
    backgroundColor: COLORS.background,
  },
  inputErrorBorder: { borderColor: COLORS.danger },
  rupee: { fontSize: 24, fontWeight: '800', color: COLORS.primaryBrown, marginRight: 6 },
  amountInput: { flex: 1, fontSize: 26, fontWeight: '800', color: COLORS.primaryText },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: 4 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  presetChip: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  presetText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  sourceList: { gap: 8, marginBottom: 16 },
  sourceItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
  },
  sourceItemActive: {
    borderColor: COLORS.oliveGreen,
    backgroundColor: COLORS.lightSage,
  },
  sourceText: { fontSize: 13, fontWeight: '600', color: COLORS.secondaryText },
  sourceTextActive: { color: COLORS.primaryText, fontWeight: '700' },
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
  receiptAmount: { fontSize: 30, fontWeight: '800', color: COLORS.success, textAlign: 'center' },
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
