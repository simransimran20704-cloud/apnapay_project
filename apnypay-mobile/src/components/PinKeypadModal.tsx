import React, { useEffect, useState } from 'react';
import {
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Lock, X } from 'lucide-react-native';
import { COLORS, RADIUS } from '../theme/tokens';
import { formatInr } from '../utils/formatters';
import { sanitizeDigits, validateMpin } from '../utils/validation';
import { PrimaryButton } from './PrimaryButton';
import { StatusBanner } from './StatusBanner';

interface PinKeypadModalProps {
  visible: boolean;
  amount: number;
  recipientLabel: string;
  loading?: boolean;
  error?: string;
  onClose: () => void;
  onConfirm: (mpin: string) => void;
}

export const PinKeypadModal: React.FC<PinKeypadModalProps> = ({
  visible,
  amount,
  recipientLabel,
  loading = false,
  error = '',
  onClose,
  onConfirm,
}) => {
  const [mpin, setMpin] = useState('');
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (!visible) {
      setMpin('');
      setLocalError('');
    }
  }, [visible]);

  const handleConfirm = () => {
    const err = validateMpin(mpin);
    setLocalError(err);
    if (err) return;
    onConfirm(mpin.trim());
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View style={styles.badge}>
              <Lock size={18} color={COLORS.primaryBrown} />
            </View>
            <TouchableOpacity onPress={onClose} disabled={loading} style={styles.closeBtn}>
              <X size={20} color={COLORS.secondaryText} />
            </TouchableOpacity>
          </View>

          <Text style={styles.title}>Authorize Payment</Text>
          <Text style={styles.subtitle}>
            Enter your 4-digit MPIN to transfer{' '}
            <Text style={styles.bold}>{formatInr(amount)}</Text> to{' '}
            <Text style={styles.bold}>{recipientLabel}</Text>.
          </Text>

          <StatusBanner type="error" message={error || localError} />

          <TextInput
            style={styles.pinInput}
            value={mpin}
            onChangeText={(val) => {
              const cleaned = sanitizeDigits(val, 4);
              setMpin(cleaned);
              setLocalError('');
            }}
            placeholder="••••"
            placeholderTextColor={COLORS.secondaryText}
            keyboardType="number-pad"
            secureTextEntry
            maxLength={4}
            autoFocus
            editable={!loading}
          />

          <Text style={styles.securityNote}>
            Verified securely on ApnyPay Auth Service. MPIN is never saved on this device.
          </Text>

          <View style={styles.btnRow}>
            <PrimaryButton
              title="Cancel"
              variant="outline"
              onPress={onClose}
              disabled={loading}
              style={{ flex: 1 }}
            />
            <PrimaryButton
              title="Pay Now"
              onPress={handleConfirm}
              loading={loading}
              disabled={mpin.length !== 4}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(31, 26, 22, 0.58)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  badge: {
    width: 40,
    height: 40,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: { padding: 4 },
  title: { fontSize: 19, fontWeight: '800', color: COLORS.primaryText },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.secondaryText,
    marginTop: 4,
    marginBottom: 14,
  },
  bold: { color: COLORS.primaryText, fontWeight: '700' },
  pinInput: {
    height: 54,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.background,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 12,
    color: COLORS.primaryText,
  },
  securityNote: {
    fontSize: 11,
    color: COLORS.secondaryText,
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 16,
  },
  btnRow: { flexDirection: 'row', gap: 10 },
});
