import React, { useCallback, useEffect, useState } from 'react';
import {
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, CheckCircle2, MessageSquare, Share2, Smartphone, XCircle } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { localStore, SimulatedMoneyRequest } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr, formatTimestamp } from '../../utils/formatters';
import { sanitizeDigits, validateAmount, validateIndianMobile } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'RequestMoney'>;

export const RequestMoneyScreen: React.FC<Props> = ({ navigation }) => {
  const { session, profile } = useAuth();
  const { addNotification } = useNotifications();
  const ownerId = session?.mobileNumber || 'guest';
  const ownMobile = profile?.mobile || session?.mobileNumber || '';

  const [fromMobile, setFromMobile] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [requests, setRequests] = useState<SimulatedMoneyRequest[]>([]);

  const [mobileError, setMobileError] = useState('');
  const [amountError, setAmountError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadRequests = useCallback(async () => {
    const saved = await localStore.getMoneyRequests(ownerId);
    setRequests(saved);
  }, [ownerId]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleCreateRequest = async () => {
    setSuccessMsg('');
    let mErr = validateIndianMobile(fromMobile);
    if (!mErr && fromMobile.trim() === ownMobile) {
      mErr = 'Cannot request money from your own mobile number.';
    }
    const aErr = validateAmount(amount, 1, 100000);
    setMobileError(mErr);
    setAmountError(aErr);
    if (mErr || aErr) return;

    const cleanAmount = parseFloat(amount);
    const nextItem: SimulatedMoneyRequest = {
      id: `REQ-${Date.now().toString(36).toUpperCase()}`,
      fromMobile: fromMobile.trim(),
      amount: cleanAmount,
      note: note.trim(),
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    };

    const updated = [nextItem, ...requests];
    setRequests(updated);
    await localStore.saveMoneyRequests(ownerId, updated);

    await addNotification({
      title: `Collect Request Created (${formatInr(cleanAmount)})`,
      message: `Simulated reminder created for +91 ${nextItem.fromMobile}${
        nextItem.note ? ` — "${nextItem.note}"` : ''
      }.`,
      category: 'REQUEST',
    });

    setSuccessMsg(
      `Local simulated collect reminder created for +91 ${nextItem.fromMobile} (${formatInr(cleanAmount)}).`
    );
    setFromMobile('');
    setAmount('');
    setNote('');
  };

  const handleUpdateStatus = async (id: string, status: 'SETTLED_DEMO' | 'CANCELLED') => {
    const updated = requests.map((r) => (r.id === id ? { ...r, status } : r));
    setRequests(updated);
    await localStore.saveMoneyRequests(ownerId, updated);
  };

  const handleShare = async (item: SimulatedMoneyRequest) => {
    await Share.share({
      message: `ApnyPay Payment Reminder (Demo Mode): Hi, please send ${formatInr(
        item.amount
      )} to ${ownMobile}@apnypay (+91 ${ownMobile})${item.note ? ` for "${item.note}"` : ''}.`,
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Request Money</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Simulated</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Create shareable payment reminders (backend UPI collect API is not enabled)
        </Text>

        <View style={styles.card}>
          <StatusBanner type="success" message={successMsg} />
          <StatusBanner
            type="info"
            message="Simulated Local Mode: Stored on this device only. No automatic UPI collect debit occurs."
          />

          <Text style={styles.label}>Request From (+91 Mobile Number)</Text>
          <View style={[styles.inputBox, mobileError ? styles.inputErrorBorder : null]}>
            <Smartphone size={16} color={COLORS.primaryBrown} />
            <Text style={styles.prefix}>+91</Text>
            <TextInput
              style={styles.input}
              value={fromMobile}
              onChangeText={(val) => {
                setFromMobile(sanitizeDigits(val, 10));
                setMobileError('');
              }}
              placeholder="10-digit payer mobile"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="number-pad"
              maxLength={10}
            />
          </View>
          {mobileError ? <Text style={styles.fieldError}>{mobileError}</Text> : null}

          <Text style={[styles.label, styles.mt]}>Amount (INR)</Text>
          <View style={[styles.inputBox, amountError ? styles.inputErrorBorder : null]}>
            <Text style={styles.rupee}>₹</Text>
            <TextInput
              style={styles.input}
              value={amount}
              onChangeText={(val) => {
                setAmount(val.replace(/[^0-9.]/g, ''));
                setAmountError('');
              }}
              placeholder="500"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="decimal-pad"
            />
          </View>
          {amountError ? <Text style={styles.fieldError}>{amountError}</Text> : null}

          <Text style={[styles.label, styles.mt]}>Reason / Note (Optional)</Text>
          <View style={styles.inputBox}>
            <MessageSquare size={16} color={COLORS.secondaryText} />
            <TextInput
              style={styles.input}
              value={note}
              onChangeText={setNote}
              placeholder="Lunch split, cab fare..."
              placeholderTextColor={COLORS.secondaryText}
              maxLength={60}
            />
          </View>

          <PrimaryButton
            title="Create Payment Request"
            onPress={handleCreateRequest}
            style={{ marginTop: 18 }}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Reminders ({requests.length})</Text>
          {requests.length === 0 ? (
            <Text style={styles.emptyText}>No local payment requests yet.</Text>
          ) : (
            requests.map((item) => (
              <View key={item.id} style={styles.reqRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.reqTitle}>
                    {formatInr(item.amount)} from +91 {item.fromMobile}
                  </Text>
                  <Text style={styles.reqSub}>
                    {item.status} • {formatTimestamp(item.createdAt)}
                  </Text>
                  {item.note ? <Text style={styles.reqNote}>"{item.note}"</Text> : null}
                </View>

                <View style={styles.reqActions}>
                  <TouchableOpacity onPress={() => handleShare(item)} style={styles.iconPill}>
                    <Share2 size={15} color={COLORS.primaryBrown} />
                  </TouchableOpacity>
                  {item.status === 'PENDING' ? (
                    <>
                      <TouchableOpacity
                        onPress={() => handleUpdateStatus(item.id, 'SETTLED_DEMO')}
                        style={styles.iconPill}
                      >
                        <CheckCircle2 size={15} color={COLORS.success} />
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleUpdateStatus(item.id, 'CANCELLED')}
                        style={styles.iconPill}
                      >
                        <XCircle size={15} color={COLORS.danger} />
                      </TouchableOpacity>
                    </>
                  ) : null}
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
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { fontSize: 23, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: -8 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  mt: { marginTop: 12 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 48,
    backgroundColor: COLORS.inputBg,
  },
  inputErrorBorder: { borderColor: COLORS.danger },
  prefix: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingRight: 8,
  },
  rupee: { fontSize: 17, fontWeight: '800', color: COLORS.primaryBrown },
  input: { flex: 1, fontSize: 14, color: COLORS.primaryText, fontWeight: '600' },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: 4 },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText, marginBottom: 10 },
  emptyText: { fontSize: 13, color: COLORS.secondaryText },
  reqRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
  },
  reqTitle: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  reqSub: { fontSize: 11, color: COLORS.secondaryText, marginTop: 2 },
  reqNote: { fontSize: 11, color: COLORS.primaryBrown, marginTop: 2, fontStyle: 'italic' },
  reqActions: { flexDirection: 'row', gap: 6 },
  iconPill: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
});
