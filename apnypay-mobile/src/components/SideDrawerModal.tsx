import React from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  ArrowDownLeft,
  Award,
  Bell,
  CalendarClock,
  Disc,
  FileText,
  HelpCircle,
  History,
  Home,
  KeyRound,
  Landmark,
  LogOut,
  PieChart,
  PiggyBank,
  PlusCircle,
  QrCode,
  Repeat,
  ScanLine,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { AppStackParamList } from '../navigation/types';
import { COLORS, RADIUS } from '../theme/tokens';
import { ApnyPayLogo } from './ApnyPayLogo';

interface SideDrawerModalProps {
  visible: boolean;
  activeRoute: string;
  onClose: () => void;
}

export const SideDrawerModal: React.FC<SideDrawerModalProps> = ({
  visible,
  activeRoute,
  onClose,
}) => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { profile, session, logout } = useAuth();

  const navigateItem = (fn: () => void) => {
    onClose();
    fn();
  };

  const groups = [
    {
      title: 'Overview & Payments',
      items: [
        {
          id: 'HomeTab',
          label: 'Dashboard',
          icon: Home,
          action: () => navigation.navigate('Tabs', { screen: 'HomeTab' }),
        },
        {
          id: 'SendMoney',
          label: 'Send Money',
          icon: Send,
          action: () => navigation.navigate('SendMoney'),
        },
        {
          id: 'BankTransfer',
          label: 'Bank Transfer (Demo)',
          icon: Landmark,
          action: () => navigation.navigate('SendMoney', { initialMode: 'BANK_SIM' }),
        },
        {
          id: 'ScanPay',
          label: 'Scan & Pay',
          icon: ScanLine,
          action: () => navigation.navigate('ScanPay'),
        },
        {
          id: 'ReceiveMoney',
          label: 'My QR / Receive',
          icon: QrCode,
          action: () => navigation.navigate('ReceiveMoney'),
        },
        {
          id: 'RequestMoney',
          label: 'Request Money',
          icon: ArrowDownLeft,
          action: () => navigation.navigate('RequestMoney'),
        },
        {
          id: 'Beneficiaries',
          label: 'Saved Payees',
          icon: UserPlus,
          action: () => navigation.navigate('Beneficiaries'),
        },
      ],
    },
    {
      title: 'Accounts & Ledger',
      items: [
        {
          id: 'Wallet',
          label: 'My Wallet',
          icon: Wallet,
          action: () => navigation.navigate('Wallet'),
        },
        {
          id: 'AddMoney',
          label: 'Add Money (Demo)',
          icon: PlusCircle,
          action: () => navigation.navigate('AddMoney'),
        },
        {
          id: 'BankAccounts',
          label: 'Bank Accounts',
          icon: Landmark,
          action: () => navigation.navigate('BankAccounts'),
        },
        {
          id: 'HistoryTab',
          label: 'Transaction History',
          icon: History,
          action: () => navigation.navigate('Tabs', { screen: 'HistoryTab' }),
        },
        {
          id: 'Statements',
          label: 'Account Statement',
          icon: FileText,
          action: () => navigation.navigate('Statements'),
        },
      ],
    },
    {
      title: 'Bills & Services',
      items: [
        {
          id: 'RechargeBills',
          label: 'Recharge & Bills',
          icon: Zap,
          action: () => navigation.navigate('RechargeBills'),
        },
        {
          id: 'BillReminders',
          label: 'Bill Reminders',
          icon: CalendarClock,
          action: () => navigation.navigate('BillReminders'),
        },
        {
          id: 'SavingsGoals',
          label: 'Savings Goals (Demo)',
          icon: PiggyBank,
          action: () => navigation.navigate('SavingsGoals'),
        },
        {
          id: 'AutoPay',
          label: 'Wallet AutoPay (Demo)',
          icon: Repeat,
          action: () => navigation.navigate('AutoPay'),
        },
        {
          id: 'SplitBill',
          label: 'Split Expense',
          icon: Users,
          action: () => navigation.navigate('SplitBill'),
        },
        {
          id: 'SpinWin',
          label: 'Spin & Win (Daily)',
          icon: Disc,
          action: () => navigation.navigate('SpinWin'),
        },
        {
          id: 'ScratchCards',
          label: 'Scratch & Win Cards',
          icon: Sparkles,
          action: () => navigation.navigate('ScratchCards'),
        },
        {
          id: 'RewardsTab',
          label: 'Cashback & Rewards',
          icon: Award,
          action: () => navigation.navigate('Tabs', { screen: 'RewardsTab' }),
        },
        {
          id: 'Analytics',
          label: 'Spending Analytics',
          icon: PieChart,
          action: () => navigation.navigate('Analytics'),
        },
      ],
    },
    {
      title: 'Support & Security',
      items: [
        {
          id: 'SupportDisputes',
          label: 'Help & Disputes',
          icon: HelpCircle,
          action: () => navigation.navigate('SupportDisputes'),
        },
        {
          id: 'Notifications',
          label: 'Notifications',
          icon: Bell,
          action: () => navigation.navigate('Notifications'),
        },
        {
          id: 'ProfileTab',
          label: 'Profile & Sessions',
          icon: User,
          action: () => navigation.navigate('Tabs', { screen: 'ProfileTab' }),
        },
        {
          id: 'ResetMpinInApp',
          label: 'Reset Security MPIN',
          icon: KeyRound,
          action: () => navigation.navigate('ResetMpinInApp'),
        },
        ...(session?.role === 'ADMIN' || session?.role === 'SUPPORT'
          ? [
              {
                id: 'AdminPanel',
                label: 'Admin & Risk Console',
                icon: ShieldCheck,
                action: () => navigation.navigate('AdminPanel'),
              },
            ]
          : []),
      ],
    },
  ];

  const mobile = profile?.mobile || session?.mobileNumber || '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.drawer}>
          {/* Header */}
          <View style={styles.header}>
            <ApnyPayLogo inverted subtitle={mobile ? `+91 ${mobile}` : 'ApnyPay Wallet'} />
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <X size={20} color={COLORS.lightSage} />
            </TouchableOpacity>
          </View>

          {/* Navigation Groups */}
          <ScrollView contentContainerStyle={styles.scroll}>
            {groups.map((group) => (
              <View key={group.title} style={styles.group}>
                <Text style={styles.groupTitle}>{group.title}</Text>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <TouchableOpacity
                      key={item.id}
                      onPress={() => navigateItem(item.action)}
                      style={[styles.navItem, active && styles.navItemActive]}
                      activeOpacity={0.8}
                    >
                      <Icon
                        size={17}
                        color={active ? COLORS.primaryText : COLORS.lightSage}
                      />
                      <Text style={[styles.navLabel, active && styles.navLabelActive]}>
                        {item.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </ScrollView>

          {/* Footer Logout */}
          <View style={styles.footer}>
            <TouchableOpacity
              onPress={() => {
                onClose();
                logout();
              }}
              style={styles.logoutRow}
            >
              <LogOut size={17} color="#FECACA" />
              <Text style={styles.logoutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Tap outside to dismiss */}
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: 'rgba(26, 20, 15, 0.55)',
  },
  drawer: {
    width: '78%',
    maxWidth: 310,
    backgroundColor: COLORS.primaryBrown,
    height: '100%',
    paddingTop: 42,
    borderRightWidth: 1,
    borderRightColor: COLORS.secondaryBrown,
  },
  backdrop: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  closeBtn: {
    padding: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  scroll: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 16,
  },
  group: { gap: 4 },
  groupTitle: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    color: COLORS.lightSage,
    opacity: 0.8,
    paddingHorizontal: 10,
    marginBottom: 4,
  },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
  },
  navItemActive: {
    backgroundColor: COLORS.oliveGreen,
  },
  navLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F8F7F1',
  },
  navLabelActive: {
    color: COLORS.primaryText,
  },
  footer: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.15)',
    padding: 14,
  },
  logoutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(0,0,0,0.18)',
  },
  logoutText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FECACA',
  },
});
