import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowLeft, QrCode, ScanLine } from 'lucide-react-native';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';

const SAMPLE_QRS = [
  {
    label: 'Demo Merchant • Chai Point',
    payload: 'apnypay://pay?pa=9876543210@apnypay&pn=Demo%20User&am=120&cu=INR&mode=DEMO',
  },
  {
    label: 'Demo Contact • +91 9876500001',
    payload: 'apnypay://pay?pa=9876500001@apnypay&pn=ApnyPay%20Contact&am=250&cu=INR',
  },
];

export const ScanPayScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { session } = useAuth();
  const ownMobile = session?.mobileNumber || '';

  const [qrInput, setQrInput] = useState('');
  const [error, setError] = useState('');

  const parseAndProceed = (raw: string) => {
    setError('');
    const text = raw.trim();
    if (!text) {
      setError('Paste or select a QR payload / 10-digit mobile number first.');
      return;
    }

    const mobileMatch = text.match(/([6-9]\d{9})/);
    if (!mobileMatch) {
      setError('Invalid QR code: no valid 10-digit Indian mobile number found.');
      return;
    }
    const targetMobile = mobileMatch[1];
    if (targetMobile === ownMobile) {
      setError('This QR code belongs to your own ApnyPay account.');
      return;
    }

    const amtMatch = text.match(/[?&]am=([0-9]+(?:\.[0-9]+)?)/i);
    const amount = amtMatch ? amtMatch[1] : undefined;

    navigation.replace('SendMoney', {
      prefilledMobile: targetMobile,
      prefilledAmount: amount,
      initialMode: 'P2P',
    });
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
        <TouchableOpacity
          onPress={() =>
            navigation.canGoBack()
              ? navigation.goBack()
              : navigation.navigate('Tabs', { screen: 'HomeTab' })
          }
          style={styles.backRow}
        >
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Scan & Pay</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>QR Demo Parser</Text>
          </View>
        </View>
        <Text style={styles.subtitle}>
          Decode an ApnyPay QR link or UPI handle and prefill transfer details
        </Text>

        <View style={styles.scannerMock}>
          <ScanLine size={42} color={COLORS.oliveGreen} />
          <Text style={styles.scannerTitle}>ApnyPay QR Scanner Frame</Text>
          <Text style={styles.scannerSub}>
            Paste a scanned QR string (`apnypay://pay?...`) or tap a sample QR below to pay via
            your MySQL wallet.
          </Text>
        </View>

        <View style={styles.card}>
          <StatusBanner type="error" message={error} />

          <Text style={styles.label}>QR String or Mobile Number</Text>
          <TextInput
            style={styles.input}
            value={qrInput}
            onChangeText={(val) => {
              setQrInput(val);
              setError('');
            }}
            placeholder="apnypay://pay?pa=9876543210@apnypay&am=100"
            placeholderTextColor={COLORS.secondaryText}
            multiline
          />

          <PrimaryButton
            title="Decode QR & Continue to Pay"
            onPress={() => parseAndProceed(qrInput)}
            style={{ marginTop: 12 }}
          />
        </View>

        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Quick Demo QR Presets</Text>
          {SAMPLE_QRS.map((sample) => (
            <TouchableOpacity
              key={sample.label}
              onPress={() => {
                setQrInput(sample.payload);
                parseAndProceed(sample.payload);
              }}
              style={styles.sampleRow}
            >
              <QrCode size={18} color={COLORS.primaryBrown} />
              <View style={{ flex: 1 }}>
                <Text style={styles.sampleTitle}>{sample.label}</Text>
                <Text style={styles.sampleSub} numberOfLines={1}>
                  {sample.payload}
                </Text>
              </View>
            </TouchableOpacity>
          ))}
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
  scannerMock: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.xl,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  scannerTitle: { fontSize: 16, fontWeight: '800', color: '#FFFFFF' },
  scannerSub: { fontSize: 12, color: COLORS.lightSage, textAlign: 'center', lineHeight: 18 },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  input: {
    minHeight: 74,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    padding: 12,
    backgroundColor: COLORS.background,
    color: COLORS.primaryText,
    fontSize: 12,
    fontWeight: '600',
    textAlignVertical: 'top',
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText, marginBottom: 10 },
  sampleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
  },
  sampleTitle: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  sampleSub: { fontSize: 11, color: COLORS.secondaryText, marginTop: 2 },
});
