import React, { useCallback, useEffect, useState } from 'react';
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
import {
  ArrowLeft,
  CheckCircle2,
  Landmark,
  MessageSquare,
  Smartphone,
  UserPlus,
  X,
} from 'lucide-react-native';
import { extractApiErrorMessage, generateIdempotencyKey } from '../../api/client';
import { PinKeypadModal } from '../../components/PinKeypadModal';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { localStore, SavedBeneficiary } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { SendMoneyResponseData } from '../../types/api';
import { formatInr } from '../../utils/formatters';
import { sanitizeDigits, validateAmount, validateIndianMobile } from '../../utils/validation';

type Props = NativeStackScreenProps<AppStackParamList, 'SendMoney'>;
type TransferMode = 'P2P' | 'BANK_SIM';

export const SendMoneyScreen: React.FC<Props> = ({ navigation, route }) => {
  const { session, profile } = useAuth();
  const { balance, sendMoney } = useWallet();
  const { addNotification } = useNotifications();

  const ownMobile = profile?.mobile || session?.mobileNumber || '';
  const ownerId = session?.mobileNumber || 'guest';

  const [mode, setMode] = useState<TransferMode>(route.params?.initialMode || 'P2P');
  const [toMobile, setToMobile] = useState(route.params?.prefilledMobile || '');
  const [bankAccount, setBankAccount] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [amount, setAmount] = useState(route.params?.prefilledAmount || '');
  const [remarks, setRemarks] = useState('');

  const [savedPayees, setSavedPayees] = useState<SavedBeneficiary[]>([]);
  const [showSavePayee, setShowSavePayee] = useState(false);
  const [payeeNickname, setPayeeNickname] = useState('');

  const [idempotencyKey, setIdempotencyKey] = useState(() => generateIdempotencyKey('send'));
  const [targetError, setTargetError] = useState('');
  const [amountError, setAmountError] = useState('');
  const [serverError, setServerError] = useState('');

  const [showPinModal, setShowPinModal] = useState(false);
  const [pinError, setPinError] = useState('');
  const [loading, setLoading] = useState(false);
  const [receipt, setReceipt] = useState<SendMoneyResponseData | null>(null);

  const loadBeneficiaries = useCallback(async () => {
    const items = await localStore.getBeneficiaries(ownerId);
    setSavedPayees(items);
  }, [ownerId]);

  useEffect(() => {
    loadBeneficiaries();
  }, [loadBeneficiaries]);

  const resetIdempotency = () => {
    setIdempotencyKey(generateIdempotencyKey('send'));
  };

  const handleSavePayee = async () => {
    const mErr = validateIndianMobile(toMobile);
    if (mErr) {
      setTargetError(mErr);
      return;
    }
    if (toMobile.trim() === ownMobile) {
      setTargetError('Cannot save your own number as a beneficiary.');
      return;
    }
    const cleanNick = payeeNickname.trim() || `Contact ${toMobile.slice(-4)}`;
    const nextItem: SavedBeneficiary = {
      id: `ben_${Date.now().toString(36)}`,
      name: cleanNick,
      mobileNumber: toMobile.trim(),
      createdAt: new Date().toISOString(),
    };
    const filtered = savedPayees.filter((p) => p.mobileNumber !== nextItem.mobileNumber);
    const updated = [nextItem, ...filtered];
    setSavedPayees(updated);
    await localStore.saveBeneficiaries(ownerId, updated);
    setPayeeNickname('');
    setShowSavePayee(false);
  };

  const handleRemovePayee = async (id: string) => {
    const updated = savedPayees.filter((p) => p.id !== id);
    setSavedPayees(updated);
    await localStore.saveBeneficiaries(ownerId, updated);
  };

  const validateForm = (): boolean => {
    setServerError('');
    let tErr = '';
    if (mode === 'P2P') {
      tErr = validateIndianMobile(toMobile);
      if (!tErr && toMobile.trim() === ownMobile) {
        tErr = 'Cannot transfer funds to your own ApnyPay mobile number.';
      }
    } else {
      const cleanAcc = sanitizeDigits(bankAccount, 18);
      if (cleanAcc.length < 9) {
        tErr = 'Enter a valid simulated bank account number (9-18 digits).';
      } else if (!/^[A-Za-z]{4}0[A-Za-z0-9]{6}$/.test(ifscCode.trim())) {
        tErr = 'Enter a valid 11-character IFSC code (e.g. HDFC0001234).';
      }
    }

    const aErr = validateAmount(amount, 1, 100000);
    let balanceErr = aErr;
    if (!balanceErr && parseFloat(amount) > balance) {
      balanceErr = 'Insufficient wallet balance. Please add demo funds first.';
    }

    setTargetError(tErr);
    setAmountError(balanceErr);
    return !tErr && !balanceErr;
  };

  const handleOpenPin = () => {
    if (!validateForm()) return;
    setPinError('');
    setShowPinModal(true);
  };

  const handleAuthorizeTransfer = async (mpin: string) => {
    setPinError('');
    setLoading(true);
    try {
      const cleanTarget =
        mode === 'P2P'
          ? toMobile.trim()
          : `BANK-${sanitizeDigits(bankAccount, 18).slice(-4)}-${ifscCode.trim().toUpperCase()}`;

      const res = await sendMoney({
        toMobile: cleanTarget,
        amount: parseFloat(amount),
        remarks:
          remarks.trim() ||
          (mode === 'P2P' ? 'ApnyPay P2P Demo Transfer' : 'ApnyPay Simulated Bank Payout'),
        mpin,
        transferType: mode,
        idempotencyKey,
      });

      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Transfer failed.');
      }

      setShowPinModal(false);
      setReceipt(res.data);
      resetIdempotency();
      await addNotification({
        title: `Sent ${formatInr(res.data.amount)} (${res.data.channel})`,
        message: `Ref: ${res.data.transactionId} • Balance: ${formatInr(res.data.balanceAfter)}`,
        category: 'TXN',
      });
    } catch (errObj) {
      const msg = extractApiErrorMessage(errObj, 'Payment authorization failed.');
      if (msg.toLowerCase().includes('mpin') || msg.toLowerCase().includes('attempt')) {
        setPinError(msg);
      } else {
        setShowPinModal(false);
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
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
            <ArrowLeft size={18} color={COLORS.primaryBrown} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>

          <View style={styles.titleRow}>
            <Text style={styles.title}>Send Money</Text>
            <View style={styles.demoTag}>
              <Text style={styles.demoTagText}>Demo Mode</Text>
            </View>
          </View>
          <Text style={styles.subtitle}>Available Balance: {formatInr(balance)}</Text>

          {receipt ? (
            <View style={styles.receiptCard}>
              <View style={styles.successIcon}>
                <CheckCircle2 size={34} color={COLORS.success} />
              </View>
              <Text style={styles.receiptTitle}>Transfer Confirmed</Text>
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
                  <Text style={styles.metaLabel}>Status</Text>
                  <Text style={styles.metaValue}>{receipt.status}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Balance After</Text>
                  <Text style={styles.metaValue}>{formatInr(receipt.balanceAfter)}</Text>
                </View>
                <View style={styles.metaRow}>
                  <Text style={styles.metaLabel}>Fraud Risk Score</Text>
                  <Text style={styles.metaValue}>{receipt.riskScore}/100</Text>
                </View>
              </View>
              <PrimaryButton title="Back to Dashboard" onPress={() => navigation.goBack()} />
            </View>
          ) : (
            <View style={styles.card}>
              <StatusBanner type="error" message={serverError} />

              <View style={styles.modeRow}>
                <TouchableOpacity
                  onPress={() => {
                    setMode('P2P');
                    setTargetError('');
                    resetIdempotency();
                  }}
                  style={[styles.modeBtn, mode === 'P2P' && styles.modeBtnActive]}
                >
                  <Smartphone
                    size={15}
                    color={mode === 'P2P' ? COLORS.primaryText : COLORS.secondaryText}
                  />
                  <Text style={[styles.modeText, mode === 'P2P' && styles.modeTextActive]}>
                    ApnyPay Mobile
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setMode('BANK_SIM');
                    setTargetError('');
                    resetIdempotency();
                  }}
                  style={[styles.modeBtn, mode === 'BANK_SIM' && styles.modeBtnActive]}
                >
                  <Landmark
                    size={15}
                    color={mode === 'BANK_SIM' ? COLORS.primaryText : COLORS.secondaryText}
                  />
                  <Text style={[styles.modeText, mode === 'BANK_SIM' && styles.modeTextActive]}>
                    Bank (Simulated)
                  </Text>
                </TouchableOpacity>
              </View>

              {mode === 'P2P' ? (
                <View>
                  {/* Saved Quick Contacts */}
                  {savedPayees.length > 0 ? (
                    <View style={{ marginBottom: 12 }}>
                      <Text style={styles.savedHeader}>Saved Contacts (1-Tap Fill)</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                        <View style={styles.payeeRow}>
                          {savedPayees.map((p) => (
                            <View key={p.id} style={styles.payeeChip}>
                              <TouchableOpacity
                                onPress={() => {
                                  setToMobile(p.mobileNumber);
                                  setTargetError('');
                                  resetIdempotency();
                                }}
                              >
                                <Text style={styles.payeeName}>{p.name}</Text>
                                <Text style={styles.payeeNum}>{p.mobileNumber}</Text>
                              </TouchableOpacity>
                              <TouchableOpacity onPress={() => handleRemovePayee(p.id)}>
                                <X size={13} color={COLORS.secondaryText} />
                              </TouchableOpacity>
                            </View>
                          ))}
                        </View>
                      </ScrollView>
                    </View>
                  ) : null}

                  <View style={styles.labelRow}>
                    <Text style={styles.label}>Recipient ApnyPay Mobile Number</Text>
                    <TouchableOpacity
                      onPress={() => setShowSavePayee((v) => !v)}
                      style={styles.saveLink}
                    >
                      <UserPlus size={13} color={COLORS.primaryBrown} />
                      <Text style={styles.saveLinkText}>Save Contact</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={[styles.inputBox, targetError ? styles.inputErrorBorder : null]}>
                    <Text style={styles.prefix}>+91</Text>
                    <TextInput
                      style={styles.input}
                      value={toMobile}
                      onChangeText={(val) => {
                        setToMobile(sanitizeDigits(val, 10));
                        setTargetError('');
                        resetIdempotency();
                      }}
                      placeholder="10-digit registered user mobile"
                      placeholderTextColor={COLORS.secondaryText}
                      keyboardType="number-pad"
                      maxLength={10}
                    />
                  </View>

                  {showSavePayee ? (
                    <View style={styles.saveBox}>
                      <TextInput
                        style={styles.saveInput}
                        value={payeeNickname}
                        onChangeText={setPayeeNickname}
                        placeholder="Nickname (e.g. Rahul)"
                        placeholderTextColor={COLORS.secondaryText}
                      />
                      <TouchableOpacity onPress={handleSavePayee} style={styles.saveBtn}>
                        <Text style={styles.saveBtnText}>Save</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  <Text style={styles.label}>Account Number (Simulated Clearing)</Text>
                  <View style={[styles.inputBox, targetError ? styles.inputErrorBorder : null]}>
                    <TextInput
                      style={styles.input}
                      value={bankAccount}
                      onChangeText={(val) => {
                        setBankAccount(sanitizeDigits(val, 18));
                        setTargetError('');
                        resetIdempotency();
                      }}
                      placeholder="9-18 digit bank account number"
                      placeholderTextColor={COLORS.secondaryText}
                      keyboardType="number-pad"
                      maxLength={18}
                    />
                  </View>
                  <Text style={styles.label}>IFSC Code</Text>
                  <View style={styles.inputBox}>
                    <TextInput
                      style={styles.input}
                      value={ifscCode}
                      onChangeText={(val) => {
                        setIfscCode(val.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 11));
                        setTargetError('');
                        resetIdempotency();
                      }}
                      placeholder="e.g. HDFC0001234"
                      placeholderTextColor={COLORS.secondaryText}
                      autoCapitalize="characters"
                      maxLength={11}
                    />
                  </View>
                </View>
              )}
              {targetError ? <Text style={styles.fieldError}>{targetError}</Text> : null}

              <Text style={[styles.label, styles.mt]}>Amount (INR)</Text>
              <View style={[styles.inputBox, amountError ? styles.inputErrorBorder : null]}>
                <Text style={styles.rupee}>₹</Text>
                <TextInput
                  style={[styles.input, styles.amountText]}
                  value={amount}
                  onChangeText={(val) => {
                    setAmount(val.replace(/[^0-9.]/g, ''));
                    setAmountError('');
                    resetIdempotency();
                  }}
                  placeholder="0.00"
                  placeholderTextColor={COLORS.secondaryText}
                  keyboardType="decimal-pad"
                />
              </View>
              {amountError ? <Text style={styles.fieldError}>{amountError}</Text> : null}

              <Text style={[styles.label, styles.mt]}>Remarks (Optional)</Text>
              <View style={styles.inputBox}>
                <MessageSquare size={16} color={COLORS.secondaryText} />
                <TextInput
                  style={styles.input}
                  value={remarks}
                  onChangeText={setRemarks}
                  placeholder="Dinner split, rent, gift..."
                  placeholderTextColor={COLORS.secondaryText}
                  maxLength={80}
                />
              </View>

              <View style={{ marginTop: 14 }}>
                <StatusBanner
                  type="info"
                  message={
                    mode === 'P2P'
                      ? 'Demo Wallet P2P: Transfers funds atomically between registered ApnyPay demo accounts after backend MPIN verification.'
                      : 'Simulated Bank Payout: Debits your ApnyPay wallet in Demo Mode. Real IMPS/NEFT/UPI bank clearing is not connected.'
                  }
                />
              </View>

              <PrimaryButton title="Proceed to Enter MPIN" onPress={handleOpenPin} />
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      <PinKeypadModal
        visible={showPinModal}
        amount={Number(amount || 0)}
        recipientLabel={
          mode === 'P2P'
            ? `+91 ${toMobile}`
            : `Bank ••••${sanitizeDigits(bankAccount, 18).slice(-4)}`
        }
        loading={loading}
        error={pinError}
        onClose={() => setShowPinModal(false)}
        onConfirm={handleAuthorizeTransfer}
      />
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
  modeRow: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.md,
    padding: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 16,
  },
  modeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: RADIUS.sm,
  },
  modeBtnActive: { backgroundColor: COLORS.oliveGreen },
  modeText: { fontSize: 12, fontWeight: '700', color: COLORS.secondaryText },
  modeTextActive: { color: COLORS.primaryText },
  savedHeader: { fontSize: 11, fontWeight: '700', color: COLORS.secondaryText, marginBottom: 6 },
  payeeRow: { flexDirection: 'row', gap: 8 },
  payeeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
  },
  payeeName: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  payeeNum: { fontSize: 10, color: COLORS.secondaryText },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  saveLink: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  saveLinkText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryBrown },
  saveBox: { flexDirection: 'row', gap: 8, marginTop: 8 },
  saveInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    backgroundColor: COLORS.background,
    fontSize: 12,
    color: COLORS.primaryText,
  },
  saveBtn: {
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 14,
    justifyContent: 'center',
    borderRadius: RADIUS.sm,
  },
  saveBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText, marginBottom: 6 },
  mt: { marginTop: 14 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    height: 50,
    backgroundColor: COLORS.inputBg,
  },
  inputErrorBorder: { borderColor: COLORS.danger },
  prefix: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    borderRightWidth: 1,
    borderRightColor: COLORS.border,
    paddingRight: 8,
  },
  rupee: { fontSize: 18, fontWeight: '800', color: COLORS.primaryBrown },
  input: { flex: 1, fontSize: 14, fontWeight: '600', color: COLORS.primaryText },
  amountText: { fontSize: 18, fontWeight: '800' },
  fieldError: { fontSize: 11, color: COLORS.danger, fontWeight: '600', marginTop: 4 },
  receiptCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 22,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 14,
  },
  successIcon: {
    width: 62,
    height: 62,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  receiptTitle: { fontSize: 19, fontWeight: '800', color: COLORS.primaryText, textAlign: 'center' },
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
