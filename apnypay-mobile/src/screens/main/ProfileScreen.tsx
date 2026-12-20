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
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowDownLeft,
  Bell,
  KeyRound,
  Landmark,
  Menu,
  MonitorSmartphone,
  ShieldCheck,
  Trash2,
  UserCheck,
} from 'lucide-react-native';
import { authApi } from '../../api/authApi';
import { extractApiErrorMessage } from '../../api/client';
import { PrimaryButton } from '../../components/PrimaryButton';
import { SideDrawerModal } from '../../components/SideDrawerModal';
import { StatusBanner } from '../../components/StatusBanner';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { ActiveSessionItem } from '../../types/api';
import { formatTimestamp } from '../../utils/formatters';

export const ProfileScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { session, profile, logout, logoutAllDevices } = useAuth();
  const { unreadCount } = useNotifications();

  const [sessions, setSessions] = useState<ActiveSessionItem[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);
  const [logoutAllLoading, setLogoutAllLoading] = useState(false);
  const [error, setError] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);

  const mobile = profile?.mobile || session?.mobileNumber || '';
  const email = profile?.email || session?.email || '';

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    try {
      const res = await authApi.getSessions();
      if (res.data) {
        setSessions(res.data);
      }
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to load active device sessions.'));
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  const handleRevokeSession = async (sessionId: string) => {
    setError('');
    try {
      await authApi.revokeSession(sessionId);
      setSessions((prev) => prev.filter((s) => s.sessionId !== sessionId));
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to revoke session.'));
    }
  };

  const handleLogoutAll = async () => {
    setError('');
    setLogoutAllLoading(true);
    try {
      await logoutAllDevices();
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to logout from all devices.'));
      setLogoutAllLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.topHeader}>
          <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.menuBtn}>
            <Menu size={18} color={COLORS.primaryBrown} />
          </TouchableOpacity>
          <Text style={styles.title}>Profile & Security</Text>
        </View>

        <StatusBanner type="error" message={error} />

        {/* Profile Hero */}
        <View style={styles.hero}>
          <View style={styles.avatar}>
            <UserCheck size={26} color={COLORS.primaryText} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{profile?.name || 'ApnyPay Member'}</Text>
            <Text style={styles.sub}>{profile?.customerId || 'Customer Account'}</Text>
          </View>
          <View style={styles.statusChip}>
            <Text style={styles.statusChipText}>{profile?.status || 'ACTIVE'}</Text>
          </View>
        </View>

        {/* Identity Card */}
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Mobile Number</Text>
            <Text style={styles.val}>+91 {mobile}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Email Address</Text>
            <Text style={styles.val}>{email}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.label}>Demo UPI Handle</Text>
            <Text style={styles.val}>{mobile ? `${mobile}@apnypay` : '-'}</Text>
          </View>
        </View>

        {/* Quick App Links */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Tools & Preferences</Text>

          <TouchableOpacity
            onPress={() => navigation.navigate('BankAccounts')}
            style={styles.menuRow}
          >
            <Landmark size={18} color={COLORS.primaryBrown} />
            <Text style={styles.menuText}>Bank Accounts (Demo Mode)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('RequestMoney')}
            style={styles.menuRow}
          >
            <ArrowDownLeft size={18} color={COLORS.primaryBrown} />
            <Text style={styles.menuText}>Request Money (Simulated)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('Notifications')}
            style={styles.menuRow}
          >
            <Bell size={18} color={COLORS.primaryBrown} />
            <Text style={styles.menuText}>Notifications ({unreadCount} unread)</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('ResetMpinInApp')}
            style={[styles.menuRow, { borderBottomWidth: 0 }]}
          >
            <KeyRound size={18} color={COLORS.primaryBrown} />
            <Text style={styles.menuText}>Reset 4-Digit Security MPIN</Text>
          </TouchableOpacity>
        </View>

        {/* Active Backend Sessions */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <ShieldCheck size={16} color={COLORS.primaryBrown} />
              <Text style={styles.sectionTitle}>Active Sessions</Text>
            </View>
            <TouchableOpacity onPress={loadSessions}>
              <Text style={styles.refreshText}>Refresh</Text>
            </TouchableOpacity>
          </View>

          {sessionsLoading ? (
            <ActivityIndicator size="small" color={COLORS.primaryBrown} />
          ) : sessions.length === 0 ? (
            <Text style={styles.emptyText}>No active session list returned.</Text>
          ) : (
            sessions.map((sess) => {
              const isCurrent = sess.sessionId === session?.sessionId;
              return (
                <View key={sess.sessionId} style={styles.sessRow}>
                  <MonitorSmartphone size={17} color={COLORS.primaryBrown} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessTitle} numberOfLines={1}>
                      {sess.deviceInfo || 'Mobile / Web Client'} {isCurrent ? '(Current)' : ''}
                    </Text>
                    <Text style={styles.sessSub}>
                      IP: {sess.ipAddress || 'N/A'} • {formatTimestamp(sess.lastActiveAt)}
                    </Text>
                  </View>
                  {!isCurrent ? (
                    <TouchableOpacity
                      onPress={() => handleRevokeSession(sess.sessionId)}
                      style={styles.revokeBtn}
                    >
                      <Trash2 size={14} color={COLORS.danger} />
                    </TouchableOpacity>
                  ) : null}
                </View>
              );
            })
          )}
        </View>

        <View style={styles.actions}>
          <PrimaryButton title="Sign Out (This Device)" variant="brown" onPress={logout} />
          <PrimaryButton
            title="Sign Out From All Devices"
            variant="outline"
            onPress={handleLogoutAll}
            loading={logoutAllLoading}
          />
        </View>
      </ScrollView>
      <SideDrawerModal
        visible={drawerOpen}
        activeRoute="ProfileTab"
        onClose={() => setDrawerOpen(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  topHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuBtn: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 23, fontWeight: '800', color: COLORS.primaryText },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.xl,
    padding: 18,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.oliveGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  sub: { fontSize: 12, color: COLORS.lightSage, marginTop: 2 },
  statusChip: {
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  statusChipText: { fontSize: 10, fontWeight: '800', color: COLORS.primaryText },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  sectionTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
    paddingBottom: 8,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  refreshText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  label: { fontSize: 12, color: COLORS.secondaryText, fontWeight: '600' },
  val: { fontSize: 12, color: COLORS.primaryText, fontWeight: '700' },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
  },
  menuText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  emptyText: { fontSize: 12, color: COLORS.secondaryText },
  sessRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EFE6',
  },
  sessTitle: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  sessSub: { fontSize: 10, color: COLORS.secondaryText, marginTop: 2 },
  revokeBtn: { padding: 6 },
  actions: { gap: 10 },
});
