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
import { ArrowLeft, Search, Send, Trash2, UserPlus } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AppStackParamList } from '../../navigation/types';
import { localStore, SavedBeneficiary } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { sanitizeDigits, validateIndianMobile } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'Beneficiaries'>;

export const BeneficiariesScreen: React.FC<Props> = ({ navigation }) => {
  const { session, profile } = useAuth();
  const ownerId = session?.mobileNumber || 'guest';
  const ownMobile = profile?.mobile || session?.mobileNumber || '';

  const [items, setItems] = useState<SavedBeneficiary[]>([]);
  const [search, setSearch] = useState('');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const load = useCallback(async () => {
    const saved = await localStore.getBeneficiaries(ownerId);
    setItems(saved);
  }, [ownerId]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) => i.name.toLowerCase().includes(q) || i.mobileNumber.includes(q)
    );
  }, [items, search]);

  const handleAdd = async () => {
    setError('');
    setInfo('');
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('Please enter a contact name (at least 2 characters).');
      return;
    }
    const mobileErr = validateIndianMobile(mobile);
    if (mobileErr) {
      setError(mobileErr);
      return;
    }
    if (mobile === ownMobile) {
      setError('You cannot save your own mobile number as a payee.');
      return;
    }
    if (items.some((i) => i.mobileNumber === mobile)) {
      setError('This mobile number is already saved.');
      return;
    }

    const next: SavedBeneficiary = {
      id: `payee_${Date.now()}`,
      name: cleanName,
      mobileNumber: mobile,
      createdAt: new Date().toISOString(),
    };
    const updated = [next, ...items];
    setItems(updated);
    await localStore.saveBeneficiaries(ownerId, updated);
    setName('');
    setMobile('');
    setInfo(`${cleanName} saved to your payees.`);
  };

  const handleDelete = async (id: string) => {
    const updated = items.filter((i) => i.id !== id);
    setItems(updated);
    await localStore.saveBeneficiaries(ownerId, updated);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Saved Payees</Text>
        <Text style={styles.subtitle}>Manage frequent contacts for quick transfers.</Text>

        <StatusBanner type="error" message={error} />
        <StatusBanner type="success" message={info} />

        {/* Add Contact Card */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <UserPlus size={16} color={COLORS.primaryBrown} />
            <Text style={styles.cardTitle}>Add New Payee</Text>
          </View>

          <Text style={styles.label}>Full Name</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="e.g. Rahul Sharma"
            placeholderTextColor={COLORS.secondaryText}
          />

          <Text style={styles.label}>Mobile Number</Text>
          <TextInput
            style={styles.input}
            value={mobile}
            onChangeText={(t) => setMobile(sanitizeDigits(t, 10))}
            keyboardType="number-pad"
            maxLength={10}
            placeholder="10-digit mobile number"
            placeholderTextColor={COLORS.secondaryText}
          />

          <PrimaryButton title="Save Payee" onPress={handleAdd} />
        </View>

        {/* Search & List */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Contacts ({items.length})</Text>
          <View style={styles.searchBox}>
            <Search size={15} color={COLORS.secondaryText} />
            <TextInput
              style={styles.searchInput}
              value={search}
              onChangeText={setSearch}
              placeholder="Search by name or number"
              placeholderTextColor={COLORS.secondaryText}
            />
          </View>

          {filtered.length === 0 ? (
            <Text style={styles.empty}>No saved payees yet.</Text>
          ) : (
            filtered.map((item) => (
              <View key={item.id} style={styles.row}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>
                    {item.name.charAt(0).toUpperCase()}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName}>{item.name}</Text>
                  <Text style={styles.rowSub}>+91 {item.mobileNumber}</Text>
                </View>
                <TouchableOpacity
                  onPress={() =>
                    navigation.navigate('SendMoney', {
                      prefilledMobile: item.mobileNumber,
                      initialMode: 'P2P',
                    })
                  }
                  style={styles.payBtn}
                >
                  <Send size={13} color={COLORS.primaryText} />
                  <Text style={styles.payBtnText}>Pay</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleDelete(item.id)}
                  style={styles.delBtn}
                >
                  <Trash2 size={15} color={COLORS.danger} />
                </TouchableOpacity>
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
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  label: { fontSize: 12, fontWeight: '600', color: COLORS.primaryText },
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
  searchBox: {
    height: 40,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.primaryText },
  empty: { fontSize: 13, color: COLORS.secondaryText, textAlign: 'center', paddingVertical: 14 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { fontSize: 15, fontWeight: '800', color: COLORS.primaryBrown },
  rowName: { fontSize: 14, fontWeight: '700', color: COLORS.primaryText },
  rowSub: { fontSize: 12, color: COLORS.secondaryText },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
  },
  payBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  delBtn: { padding: 6 },
});
