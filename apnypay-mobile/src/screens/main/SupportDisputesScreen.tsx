import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, HelpCircle } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../api/client';
import { transactionApi } from '../../api/transactionApi';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { DisputeTicketData } from '../../types/api';
import { formatTimestamp } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'SupportDisputes'>;

const CATEGORIES = [
  'Debited but not received',
  'Unauthorized / Fraud alert',
  'Recharge / Bill issue',
  'Account / MPIN help',
];

export const SupportDisputesScreen: React.FC<Props> = ({ navigation, route }) => {
  const { addNotification } = useNotifications();

  const [tickets, setTickets] = useState<DisputeTicketData[]>([]);
  const [txnId, setTxnId] = useState(route.params?.preselectedTxnId || '');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [desc, setDesc] = useState('');
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const load = useCallback(async () => {
    setLoadingList(true);
    try {
      const res = await transactionApi.getDisputes();
      if (res.data) {
        setTickets(res.data);
      }
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to load support tickets.'));
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSubmitTicket = async () => {
    setError('');
    setSuccess('');
    if (desc.trim().length < 8) {
      setError('Please describe your issue (at least 8 characters).');
      return;
    }
    setSubmitting(true);
    try {
      const res = await transactionApi.createDispute({
        ...(txnId.trim() ? { transactionId: txnId.trim() } : {}),
        category,
        description: desc.trim(),
      });
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Unable to log dispute.');
      }
      setTickets((prev) => [res.data, ...prev]);
      await addNotification({
        title: `Support Ticket Logged (${res.data.id})`,
        message: `${category}${res.data.transactionId ? ` for ${res.data.transactionId}` : ''}.`,
        category: 'SYSTEM',
      });
      setTxnId('');
      setDesc('');
      setSuccess(`Ticket ${res.data.id} saved to ApnyPay support queue.`);
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to submit support ticket.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Help & Disputes</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Live MySQL</Text>
          </View>
        </View>

        <StatusBanner
          type="info"
          message="Raise transaction disputes or account complaints directly to the backend support queue. Receivers can also trigger P2P refunds from Transaction Details."
        />

        <View style={styles.card}>
          <StatusBanner type="error" message={error} />
          <StatusBanner type="success" message={success} />

          <Text style={styles.label}>Issue Category</Text>
          <View style={styles.chipRow}>
            {CATEGORIES.map((c) => (
              <TouchableOpacity
                key={c}
                onPress={() => setCategory(c)}
                style={[styles.chip, category === c && styles.chipActive]}
              >
                <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={[styles.label, { marginTop: 10 }]}>Transaction ID (Optional)</Text>
          <TextInput
            style={styles.input}
            value={txnId}
            onChangeText={setTxnId}
            placeholder="e.g. TXN-A1B2C3D4"
            placeholderTextColor={COLORS.secondaryText}
          />

          <Text style={[styles.label, { marginTop: 10 }]}>Describe Issue</Text>
          <TextInput
            style={styles.textArea}
            value={desc}
            onChangeText={setDesc}
            placeholder="Describe what happened..."
            placeholderTextColor={COLORS.secondaryText}
            multiline
          />

          <PrimaryButton
            title="Submit Support Ticket"
            onPress={handleSubmitTicket}
            loading={submitting}
            style={{ marginTop: 12 }}
          />
        </View>

        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <HelpCircle size={16} color={COLORS.primaryBrown} />
            <Text style={styles.cardTitle}>My Tickets ({tickets.length})</Text>
          </View>
          {loadingList ? (
            <ActivityIndicator size="small" color={COLORS.primaryBrown} />
          ) : tickets.length === 0 ? (
            <Text style={styles.emptyText}>No support tickets raised yet.</Text>
          ) : (
            tickets.map((t) => (
              <View key={t.id} style={styles.tRow}>
                <Text style={styles.tTitle}>
                  {t.id} • {t.category}
                </Text>
                <Text style={styles.tMeta}>
                  {t.status} {t.transactionId ? `• ${t.transactionId}` : ''} •{' '}
                  {formatTimestamp(t.createdAt)}
                </Text>
                <Text style={styles.tDesc}>{t.description}</Text>
                {t.resolutionNote ? (
                  <Text style={styles.tResolution}>Note: {t.resolutionNote}</Text>
                ) : null}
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
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  chipActive: { backgroundColor: COLORS.oliveGreen, borderColor: COLORS.oliveGreen },
  chipText: { fontSize: 11, fontWeight: '700', color: COLORS.secondaryText },
  chipTextActive: { color: COLORS.primaryText },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontSize: 13,
    fontWeight: '600',
  },
  textArea: {
    minHeight: 74,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontSize: 13,
    textAlignVertical: 'top',
  },
  emptyText: { fontSize: 12, color: COLORS.secondaryText },
  tRow: {
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
    gap: 2,
  },
  tTitle: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  tMeta: { fontSize: 10, color: COLORS.primaryBrown, fontWeight: '600' },
  tDesc: { fontSize: 12, color: COLORS.secondaryText },
  tResolution: { fontSize: 11, color: COLORS.success, fontWeight: '700', marginTop: 2 },
});
