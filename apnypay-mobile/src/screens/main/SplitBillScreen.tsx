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
import { ArrowLeft, CheckCircle2, Send, Share2, Users } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { GroupSplitExpense, localStore } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr, formatTimestamp } from '../../utils/formatters';
import { sanitizeDigits, validateAmount, validateIndianMobile } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'SplitBill'>;

export const SplitBillScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const { addNotification } = useNotifications();
  const ownerId = session?.mobileNumber || 'guest';

  const [splits, setSplits] = useState<GroupSplitExpense[]>([]);
  const [title, setTitle] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [friendName, setFriendName] = useState('');
  const [friendMobile, setFriendMobile] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    const saved = await localStore.getSplitExpenses(ownerId);
    setSplits(saved);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreateSplit = async () => {
    setError('');
    if (title.trim().length < 2) {
      setError('Enter a group or expense title (e.g. Dinner Split).');
      return;
    }
    const amtErr = validateAmount(totalAmount, 2, 100000);
    if (amtErr) {
      setError(amtErr);
      return;
    }
    const mErr = validateIndianMobile(friendMobile);
    if (mErr) {
      setError(mErr);
      return;
    }

    const total = parseFloat(totalAmount);
    const share = Math.round((total / 2) * 100) / 100;
    const nextItem: GroupSplitExpense = {
      id: `SPL-${Date.now().toString(36).toUpperCase()}`,
      title: title.trim(),
      totalAmount: total,
      perShare: share,
      members: [
        {
          mobile: friendMobile.trim(),
          name: friendName.trim() || `Contact ${friendMobile.slice(-4)}`,
          settled: false,
        },
      ],
      createdAt: new Date().toISOString(),
    };

    const updated = [nextItem, ...splits];
    setSplits(updated);
    await localStore.saveSplitExpenses(ownerId, updated);
    await addNotification({
      title: `Bill Split Created (${formatInr(total)})`,
      message: `${nextItem.title}: ${formatInr(share)} share with ${nextItem.members[0].name}.`,
      category: 'REQUEST',
    });

    setTitle('');
    setTotalAmount('');
    setFriendName('');
    setFriendMobile('');
  };

  const toggleSettled = async (splitId: string) => {
    const updated = splits.map((s) =>
      s.id === splitId
        ? { ...s, members: s.members.map((m) => ({ ...m, settled: !m.settled })) }
        : s
    );
    setSplits(updated);
    await localStore.saveSplitExpenses(ownerId, updated);
  };

  const shareSplit = async (s: GroupSplitExpense) => {
    await Share.share({
      message: `ApnyPay Split Bill: "${s.title}" Total ${formatInr(
        s.totalAmount
      )}. Your share is ${formatInr(s.perShare)} — Pay via ${ownerId}@apnypay (Demo Mode).`,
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
          <Text style={styles.title}>Split Expense</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Group Helper</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Split bills 50/50 and pay your share directly via MySQL P2P wallet
        </Text>

        <View style={styles.card}>
          <StatusBanner type="error" message={error} />
          <Text style={styles.label}>Expense Title</Text>
          <TextInput
            style={styles.input}
            value={title}
            onChangeText={setTitle}
            placeholder="e.g. Movie Night, Cab Fare"
            placeholderTextColor={COLORS.secondaryText}
          />
          <Text style={[styles.label, styles.mt]}>Total Amount (INR)</Text>
          <TextInput
            style={styles.input}
            value={totalAmount}
            onChangeText={(v) => setTotalAmount(v.replace(/[^0-9.]/g, ''))}
            placeholder="1000"
            placeholderTextColor={COLORS.secondaryText}
            keyboardType="decimal-pad"
          />
          <Text style={[styles.label, styles.mt]}>Friend Name (Optional)</Text>
          <TextInput
            style={styles.input}
            value={friendName}
            onChangeText={setFriendName}
            placeholder="e.g. Priya"
            placeholderTextColor={COLORS.secondaryText}
          />
          <Text style={[styles.label, styles.mt]}>Friend Mobile (+91)</Text>
          <TextInput
            style={styles.input}
            value={friendMobile}
            onChangeText={(v) => setFriendMobile(sanitizeDigits(v, 10))}
            placeholder="10-digit mobile number"
            placeholderTextColor={COLORS.secondaryText}
            keyboardType="number-pad"
            maxLength={10}
          />
          <PrimaryButton
            title="Calculate Split & Save"
            onPress={handleCreateSplit}
            style={{ marginTop: 14 }}
          />
        </View>

        {splits.map((item) => {
          const friend = item.members[0];
          return (
            <View key={item.id} style={styles.card}>
              <View style={styles.splitTop}>
                <View style={styles.splitIcon}>
                  <Users size={18} color={COLORS.primaryBrown} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.splitTitle}>{item.title}</Text>
                  <Text style={styles.splitSub}>
                    Total {formatInr(item.totalAmount)} • Each {formatInr(item.perShare)}
                  </Text>
                  <Text style={styles.splitSub}>
                    With {friend.name} (+91 {friend.mobile}) • {formatTimestamp(item.createdAt)}
                  </Text>
                </View>
              </View>

              <View style={styles.splitActions}>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('SendMoney', {
                      prefilledMobile: friend.mobile,
                      prefilledAmount: String(item.perShare),
                      initialMode: 'P2P',
                    })
                  }
                  style={styles.payBtn}
                >
                  <Send size={13} color={COLORS.primaryText} />
                  <Text style={styles.payBtnText}>Pay My Share</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => shareSplit(item)} style={styles.secBtn}>
                  <Share2 size={14} color={COLORS.primaryBrown} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => toggleSettled(item.id)} style={styles.secBtn}>
                  <CheckCircle2
                    size={15}
                    color={friend.settled ? COLORS.success : COLORS.secondaryText}
                  />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}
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
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: -6 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  mt: { marginTop: 8 },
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
  splitTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  splitIcon: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splitTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  splitSub: { fontSize: 11, color: COLORS.secondaryText, marginTop: 2 },
  splitActions: { flexDirection: 'row', gap: 8, marginTop: 4 },
  payBtn: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.oliveGreen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  payBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  secBtn: {
    width: 40,
    height: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
