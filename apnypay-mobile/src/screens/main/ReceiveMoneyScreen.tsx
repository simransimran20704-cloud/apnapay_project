import React, { useMemo, useState } from 'react';
import { ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Share2, ShieldCheck } from 'lucide-react-native';
import { QrCodeMatrix } from '../../components/QrCodeMatrix';
import { useAuth } from '../../context/AuthContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';

type Props = NativeStackScreenProps<AppStackParamList, 'ReceiveMoney'>;

export const ReceiveMoneyScreen: React.FC<Props> = ({ navigation }) => {
  const { session, profile } = useAuth();
  const mobile = profile?.mobile || session?.mobileNumber || '9876543210';
  const name = profile?.name || 'ApnyPay Member';
  const upiId = `${mobile}@apnypay`;

  const [requestAmount, setRequestAmount] = useState('');

  const qrPayload = useMemo(() => {
    const cleanAmt = requestAmount.trim();
    const base = `apnypay://pay?pa=${upiId}&pn=${encodeURIComponent(name)}&cu=INR&mode=DEMO`;
    return cleanAmt && Number(cleanAmt) > 0 ? `${base}&am=${encodeURIComponent(cleanAmt)}` : base;
  }, [upiId, name, requestAmount]);

  const handleShareQr = async () => {
    await Share.share({
      message: [
        `Pay ${name} on ApnyPay (Demo Mode)`,
        `Demo UPI ID: ${upiId}`,
        `Mobile: +91 ${mobile}`,
        requestAmount && Number(requestAmount) > 0 ? `Requested Amount: ₹${requestAmount}` : '',
        `QR Link: ${qrPayload}`,
      ]
        .filter(Boolean)
        .join('\n'),
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Receive Money / My QR</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Demo QR</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Scan with another ApnyPay demo user or share your wallet handle
        </Text>

        <View style={styles.card}>
          <Text style={styles.holderName}>{name}</Text>
          <Text style={styles.upiText}>{upiId}</Text>

          <View style={{ marginVertical: 14 }}>
            <QrCodeMatrix value={qrPayload} size={200} />
          </View>

          <Text style={styles.label}>Optional Specific Amount (INR)</Text>
          <TextInput
            style={styles.input}
            value={requestAmount}
            onChangeText={(v) => setRequestAmount(v.replace(/[^0-9.]/g, ''))}
            placeholder="Leave empty for any amount"
            placeholderTextColor={COLORS.secondaryText}
            keyboardType="decimal-pad"
          />

          <TouchableOpacity onPress={handleShareQr} style={styles.shareBtn}>
            <Share2 size={16} color={COLORS.primaryText} />
            <Text style={styles.shareText}>Share Payment QR & ID</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.noteBox}>
          <ShieldCheck size={15} color={COLORS.primaryBrown} />
          <Text style={styles.noteText}>
            Demo Handle Only: `{upiId}` works within ApnyPay's internal demo wallet ledger. External
            NPCI UPI QR payments require a licensed PSP integration.
          </Text>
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
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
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
    borderRadius: RADIUS.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  holderName: { fontSize: 18, fontWeight: '800', color: COLORS.primaryText },
  upiText: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    marginTop: 4,
    backgroundColor: COLORS.background,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  label: {
    alignSelf: 'flex-start',
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.primaryText,
    marginBottom: 6,
  },
  input: {
    width: '100%',
    height: 46,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 14,
  },
  shareBtn: {
    width: '100%',
    height: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.oliveGreen,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  shareText: { fontSize: 14, fontWeight: '700', color: COLORS.primaryText },
  noteBox: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#F3ECE4',
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  noteText: { flex: 1, fontSize: 11, lineHeight: 16, color: COLORS.primaryBrown },
});
