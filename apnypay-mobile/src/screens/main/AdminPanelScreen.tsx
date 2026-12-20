import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { transactionApi } from '../../api/transactionApi';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import {
  AdminUserItem,
  AuditLogItem,
  DisputeTicketData,
  FlaggedTxnItem,
} from '../../types/api';
import { formatInr, formatTimestamp } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'AdminPanel'>;
type AdminTab = 'USERS' | 'FLAGGED' | 'DISPUTES' | 'AUDIT';

export const AdminPanelScreen: React.FC<Props> = ({ navigation }) => {
  const { session } = useAuth();
  const isAdmin = session?.role === 'ADMIN';
  const isElevated = session?.role === 'ADMIN' || session?.role === 'SUPPORT';

  const [tab, setTab] = useState<AdminTab>('USERS');
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [flagged, setFlagged] = useState<FlaggedTxnItem[]>([]);
  const [disputes, setDisputes] = useState<DisputeTicketData[]>([]);
  const [audits, setAudits] = useState<AuditLogItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const loadTab = useCallback(async (target: AdminTab) => {
    setLoading(true);
    setError('');
    try {
      if (target === 'USERS') {
        const res = await authApi.getAdminUsers();
        if (res.data) setUsers(res.data);
      } else if (target === 'FLAGGED') {
        const res = await transactionApi.getFlaggedTransactions(35);
        if (res.data) setFlagged(res.data);
      } else if (target === 'DISPUTES') {
        const res = await transactionApi.getAdminDisputes();
        if (res.data) setDisputes(res.data);
      } else {
        const res = await authApi.getAuditLogs();
        if (res.data) setAudits(res.data);
      }
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to load admin records.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isElevated) {
      loadTab(tab);
    }
  }, [isElevated, tab, loadTab]);

  const handleToggleUserFreeze = async (u: AdminUserItem) => {
    setError('');
    setInfo('');
    const freeze = u.status !== 'FROZEN';
    try {
      await authApi.freezeUser(u.mobileNumber, freeze, 'Updated from Admin Panel');
      await transactionApi.freezeWallet(u.mobileNumber, freeze);
      setInfo(`${u.mobileNumber} ${freeze ? 'frozen' : 'unfrozen'} successfully.`);
      loadTab('USERS');
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Action failed (ADMIN role required).'));
    }
  };

  const handleResolveDispute = async (ticketId: string, status: 'RESOLVED' | 'REJECTED') => {
    setError('');
    setInfo('');
    try {
      await transactionApi.resolveAdminDispute(ticketId, {
        status,
        resolutionNote: `Marked ${status} via ApnyPay Console`,
      });
      setInfo(`Ticket ${ticketId} marked ${status}.`);
      loadTab('DISPUTES');
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to update dispute.'));
    }
  };

  if (!isElevated) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.scroll}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
            <ArrowLeft size={18} color={COLORS.primaryBrown} />
            <Text style={styles.backText}>Back</Text>
          </TouchableOpacity>
          <StatusBanner
            type="error"
            message="Access Denied: ADMIN or SUPPORT role is required to open Governance Console."
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Admin & Risk Console</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{session?.role}</Text>
          </View>
        </View>

        <StatusBanner type="error" message={error} />
        <StatusBanner type="success" message={info} />

        {/* Tabs */}
        <View style={styles.tabRow}>
          {(['USERS', 'FLAGGED', 'DISPUTES', 'AUDIT'] as AdminTab[]).map((t) => (
            <TouchableOpacity
              key={t}
              onPress={() => setTab(t)}
              style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
            >
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>{t}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? (
          <ActivityIndicator size="small" color={COLORS.primaryBrown} style={{ marginTop: 18 }} />
        ) : (
          <>
            {tab === 'USERS' &&
              users.map((u) => (
                <View key={u.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>
                        {u.fullName || 'Member'} ({u.role})
                      </Text>
                      <Text style={styles.meta}>
                        +91 {u.mobileNumber} • {u.email}
                      </Text>
                      <Text style={styles.status}>Status: {u.status}</Text>
                    </View>
                    {isAdmin && u.mobileNumber !== session?.mobileNumber ? (
                      <TouchableOpacity
                        onPress={() => handleToggleUserFreeze(u)}
                        style={[
                          styles.actionBtn,
                          u.status === 'FROZEN' ? styles.unfreezeBtn : styles.freezeBtn,
                        ]}
                      >
                        <Text style={styles.actionText}>
                          {u.status === 'FROZEN' ? 'Unfreeze' : 'Freeze'}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              ))}

            {tab === 'FLAGGED' &&
              (flagged.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.meta}>No high-risk flagged transactions found.</Text>
                </View>
              ) : (
                flagged.map((f) => (
                  <View key={f.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{f.id}</Text>
                      <View style={styles.riskPill}>
                        <ShieldAlert size={12} color={COLORS.danger} />
                        <Text style={styles.riskText}>Risk {f.riskScore}</Text>
                      </View>
                    </View>
                    <Text style={styles.meta}>
                      {f.senderId} → {f.receiverId} • {formatInr(f.amount)} ({f.channel})
                    </Text>
                    <Text style={styles.status}>Flags: {f.riskFlags}</Text>
                  </View>
                ))
              ))}

            {tab === 'DISPUTES' &&
              (disputes.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.meta}>No customer disputes logged yet.</Text>
                </View>
              ) : (
                disputes.map((d) => (
                  <View key={d.id} style={styles.card}>
                    <Text style={styles.cardTitle}>
                      {d.id} • {d.category}
                    </Text>
                    <Text style={styles.meta}>
                      Customer: +91 {d.customerId} • Status: {d.status}
                    </Text>
                    <Text style={styles.desc}>{d.description}</Text>
                    {d.status === 'OPEN' || d.status === 'IN_REVIEW' ? (
                      <View style={styles.actionRow}>
                        <TouchableOpacity
                          onPress={() => handleResolveDispute(d.id, 'RESOLVED')}
                          style={styles.resolveBtn}
                        >
                          <ShieldCheck size={13} color={COLORS.primaryText} />
                          <Text style={styles.resolveText}>Resolve</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleResolveDispute(d.id, 'REJECTED')}
                          style={styles.rejectBtn}
                        >
                          <Text style={styles.actionText}>Reject</Text>
                        </TouchableOpacity>
                      </View>
                    ) : null}
                  </View>
                ))
              ))}

            {tab === 'AUDIT' &&
              audits.slice(0, 30).map((a) => (
                <View key={a.id} style={styles.card}>
                  <Text style={styles.cardTitle}>
                    {a.action} ({a.outcome})
                  </Text>
                  <Text style={styles.meta}>
                    Actor: {a.actorMobile} • IP: {a.ipAddress}
                  </Text>
                  <Text style={styles.meta}>
                    {a.details} • {formatTimestamp(a.createdAt)}
                  </Text>
                </View>
              ))}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 12 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.primaryBrown,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.lightSage },
  tabRow: { flexDirection: 'row', gap: 6 },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: COLORS.primaryBrown, borderColor: COLORS.primaryBrown },
  tabText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  tabTextActive: { color: '#FFFFFF' },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 4,
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  cardTitle: { fontSize: 14, fontWeight: '700', color: COLORS.primaryText },
  meta: { fontSize: 11, color: COLORS.secondaryText },
  status: { fontSize: 11, fontWeight: '700', color: COLORS.primaryBrown },
  desc: { fontSize: 12, color: COLORS.primaryText, marginTop: 2 },
  actionBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: RADIUS.full },
  freezeBtn: { backgroundColor: COLORS.danger },
  unfreezeBtn: { backgroundColor: COLORS.success },
  actionText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
  riskPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.dangerBg,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  riskText: { fontSize: 11, fontWeight: '700', color: COLORS.danger },
  actionRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
  resolveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  resolveText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  rejectBtn: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
});
