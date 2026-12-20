import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, CheckCircle2, Landmark, Plus, Trash2 } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { DemoBankAccount, localStore } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { sanitizeDigits } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'BankAccounts'>;

export const BankAccountsScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const { addNotification } = useNotifications();
  const ownerId = session?.mobileNumber || 'guest';

  const [banks, setBanks] = useState<DemoBankAccount[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [formError, setFormError] = useState('');

  const loadBanks = useCallback(async () => {
    const saved = await localStore.getDemoBanks(ownerId);
    if (saved.length === 0) {
      const seed: DemoBankAccount[] = [
        {
          id: 'bank_demo_1',
          bankName: 'ApnyPay Sandbox Bank',
          last4: '4821',
          ifsc: 'APNY0000482',
          accountType: 'SAVINGS',
          isPrimary: true,
          createdAt: new Date().toISOString(),
        },
      ];
      await localStore.saveDemoBanks(ownerId, seed);
      setBanks(seed);
    } else {
      setBanks(saved);
    }
  }, [ownerId]);

  useEffect(() => {
    loadBanks();
  }, [loadBanks]);

  const handleAddBank = async () => {
    setFormError('');
    const cleanName = bankName.trim();
    const cleanDigits = sanitizeDigits(accountNumber, 18);
    const cleanIfsc = ifsc.trim().toUpperCase();

    if (cleanName.length < 3) {
      setFormError('Enter a valid bank name (min 3 characters).');
      return;
    }
    if (cleanDigits.length < 8) {
      setFormError('Enter at least 8 digits for the demo account number.');
      return;
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(cleanIfsc)) {
      setFormError('Enter a valid 11-character IFSC code (e.g. SBIN0001234).');
      return;
    }

    const nextItem: DemoBankAccount = {
      id: `bank_${Date.now().toString(36)}`,
      bankName: cleanName,
      last4: cleanDigits.slice(-4),
      ifsc: cleanIfsc,
      accountType: 'SAVINGS',
      isPrimary: banks.length === 0,
      createdAt: new Date().toISOString(),
    };

    const updated = [...banks, nextItem];
    setBanks(updated);
    await localStore.saveDemoBanks(ownerId, updated);
    await addNotification({
      title: 'Demo Bank Linked',
      message: `${cleanName} (••••${nextItem.last4}) added in Demo Mode.`,
      category: 'SYSTEM',
    });

    setBankName('');
    setAccountNumber('');
    setIfsc('');
    setShowAdd(false);
  };

  const handleSetPrimary = async (id: string) => {
    const updated = banks.map((b) => ({ ...b, isPrimary: b.id === id }));
    setBanks(updated);
    await localStore.saveDemoBanks(ownerId, updated);
  };

  const handleRemove = async (id: string) => {
    const remaining = banks.filter((b) => b.id !== id);
    if (remaining.length > 0 && !remaining.some((b) => b.isPrimary)) {
      remaining[0].isPrimary = true;
    }
    setBanks(remaining);
    await localStore.saveDemoBanks(ownerId, remaining);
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
              <Text style={styles.title}>Bank Accounts</Text>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>Demo Mode</Text>
              </View>
            </View>
            <Text style={styles.subtitle}>Only masked last-4 digits are stored locally</Text>
          </View>
          <TouchableOpacity onPress={() => setShowAdd((v) => !v)} style={styles.addChip}>
            <Plus size={16} color={COLORS.primaryText} />
            <Text style={styles.addChipText}>{showAdd ? 'Close' : 'Link'}</Text>
          </TouchableOpacity>
        </View>

        <StatusBanner
          type="info"
          message="Simulated Demo Mode: No real NPCI / bank account linking API is connected. Only bank name, IFSC, and last 4 digits are saved locally."
        />

        {showAdd ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Link Demo Bank Account</Text>
            <StatusBanner type="error" message={formError} />

            <Text style={styles.label}>Bank Name</Text>
            <TextInput
              style={styles.input}
              value={bankName}
              onChangeText={setBankName}
              placeholder="e.g. HDFC Demo Bank"
              placeholderTextColor={COLORS.secondaryText}
            />

            <Text style={[styles.label, styles.mt]}>Account Number (Demo Only — never full PIN)</Text>
            <TextInput
              style={styles.input}
              value={accountNumber}
              onChangeText={(val) => setAccountNumber(sanitizeDigits(val, 18))}
              placeholder="9-18 digit demo account number"
              placeholderTextColor={COLORS.secondaryText}
              keyboardType="number-pad"
              maxLength={18}
            />

            <Text style={[styles.label, styles.mt]}>IFSC Code</Text>
            <TextInput
              style={styles.input}
              value={ifsc}
              onChangeText={(val) =>
                setIfsc(val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11))
              }
              placeholder="e.g. HDFC0001234"
              placeholderTextColor={COLORS.secondaryText}
              autoCapitalize="characters"
              maxLength={11}
            />

            <PrimaryButton
              title="Save Demo Bank Account"
              onPress={handleAddBank}
              style={{ marginTop: 14 }}
            />
          </View>
        ) : null}

        {banks.map((bank) => (
          <View key={bank.id} style={styles.bankCard}>
            <View style={styles.bankTop}>
              <View style={styles.bankIcon}>
                <Landmark size={20} color={COLORS.primaryBrown} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.bankTitleRow}>
                  <Text style={styles.bankName}>{bank.bankName}</Text>
                  {bank.isPrimary ? (
                    <View style={styles.primaryBadge}>
                      <CheckCircle2 size={11} color={COLORS.success} />
                      <Text style={styles.primaryText}>Primary</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.bankMeta}>
                  A/C ••••{bank.last4} • IFSC: {bank.ifsc}
                </Text>
              </View>
              <TouchableOpacity onPress={() => handleRemove(bank.id)} style={styles.trashBtn}>
                <Trash2 size={16} color={COLORS.danger} />
              </TouchableOpacity>
            </View>

            <View style={styles.bankActions}>
              {!bank.isPrimary ? (
                <TouchableOpacity
                  onPress={() => handleSetPrimary(bank.id)}
                  style={styles.secondaryAction}
                >
                  <Text style={styles.secondaryActionText}>Set Primary</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('AddMoney', {
                    presetSource: `${bank.bankName} (••••${bank.last4})`,
                  })
                }
                style={styles.primaryAction}
              >
                <Text style={styles.primaryActionText}>Top-Up Wallet</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => navigation.navigate('SendMoney', { initialMode: 'BANK_SIM' })}
                style={styles.brownAction}
              >
                <Text style={styles.brownActionText}>Demo Payout</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: { fontSize: 23, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: 2 },
  addChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  addChipText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText, marginBottom: 10 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 5 },
  mt: { marginTop: 10 },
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
  bankCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  bankTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bankIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bankTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bankName: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  primaryBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  primaryText: { fontSize: 10, fontWeight: '700', color: COLORS.success },
  bankMeta: { fontSize: 12, color: COLORS.secondaryText, marginTop: 3 },
  trashBtn: { padding: 6 },
  bankActions: { flexDirection: 'row', gap: 8 },
  secondaryAction: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  primaryAction: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.oliveGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryActionText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  brownAction: {
    flex: 1,
    height: 38,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primaryBrown,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brownActionText: { fontSize: 12, fontWeight: '700', color: '#FFFFFF' },
});
