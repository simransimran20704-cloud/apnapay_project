import React, { useCallback, useMemo, useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowRight,
  Award,
  Bell,
  CalendarClock,
  Disc,
  FileText,
  HelpCircle,
  History,
  Landmark,
  Menu,
  PieChart,
  PiggyBank,
  QrCode,
  Repeat,
  ScanLine,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react-native';
import { transactionApi } from '../../api/transactionApi';
import { ApnyPayLogo } from '../../components/ApnyPayLogo';
import { BalanceCard } from '../../components/BalanceCard';
import { SideDrawerModal } from '../../components/SideDrawerModal';
import { StatusBanner } from '../../components/StatusBanner';
import { TransactionRow } from '../../components/TransactionRow';
import { useAuth } from '../../context/AuthContext';
import { useNotifications } from '../../context/NotificationContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { localStore, SavedBeneficiary } from '../../storage/localStore';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatInr } from '../../utils/formatters';

export const DashboardScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { session, profile, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const { balance, transactions, loading, error, refreshWallet } = useWallet();

  const [hideBalance, setHideBalance] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const [savedPayees, setSavedPayees] = useState<SavedBeneficiary[]>([]);
  const [monthlyBudget, setMonthlyBudget] = useState(15000);
  const [pendingRequestsCount, setPendingRequestsCount] = useState(0);
  const [activeMandatesCount, setActiveMandatesCount] = useState(0);
  const [canSpinToday, setCanSpinToday] = useState<boolean>(true);
  const [unscratchedCount, setUnscratchedCount] = useState<number>(0);

  const displayName = profile?.name || 'ApnyPay Member';
  const mobile = profile?.mobile || session?.mobileNumber || '';
  const ownerId = session?.mobileNumber || 'guest';

  const loadHomeExtras = useCallback(async () => {
    const [payees, budget, reqs, mandates] = await Promise.all([
      localStore.getBeneficiaries(ownerId),
      localStore.getMonthlyBudget(ownerId),
      localStore.getMoneyRequests(ownerId),
      localStore.getAutopayMandates(ownerId),
    ]);
    setSavedPayees(payees);
    setMonthlyBudget(budget);
    setPendingRequestsCount(reqs.filter((r) => r.status === 'PENDING').length);
    setActiveMandatesCount(mandates.filter((m) => m.status === 'ACTIVE').length);

    try {
      const [limitsRes, spinRes, scratchRes] = await Promise.allSettled([
        transactionApi.getLimits(),
        transactionApi.getSpinStatus(),
        transactionApi.getScratchCards(),
      ]);
      if (limitsRes.status === 'fulfilled' && limitsRes.value.data?.monthlyBudget) {
        const backendBudget = Number(limitsRes.value.data.monthlyBudget);
        setMonthlyBudget(backendBudget);
        await localStore.saveMonthlyBudget(ownerId, backendBudget);
      }
      if (spinRes.status === 'fulfilled' && spinRes.value.data) {
        setCanSpinToday(Boolean(spinRes.value.data.canSpinToday));
      }
      if (scratchRes.status === 'fulfilled' && scratchRes.value.data) {
        setUnscratchedCount(Number(scratchRes.value.data.unscratchedCount || 0));
      }
    } catch {
      // Fallback safely to cached values
    }
  }, [ownerId]);

  useFocusEffect(
    useCallback(() => {
      loadHomeExtras();
    }, [loadHomeExtras])
  );

  const handleRefreshAll = async () => {
    await Promise.all([refreshWallet(), loadHomeExtras()]);
  };

  // Monthly outflow computed strictly from live MySQL transactions
  const monthlyOutflow = useMemo(() => {
    const now = new Date();
    const curMonth = now.getMonth();
    const curYear = now.getFullYear();
    return transactions.reduce((sum, tx) => {
      if (tx.status !== 'SUCCESS' || tx.type !== 'DEBIT') return sum;
      const d = new Date(tx.timestamp);
      if (d.getMonth() === curMonth && d.getFullYear() === curYear) {
        return sum + Number(tx.amount || 0);
      }
      return sum;
    }, 0);
  }, [transactions]);

  const budgetPct = useMemo(
    () => (monthlyBudget > 0 ? Math.min(100, Math.round((monthlyOutflow / monthlyBudget) * 100)) : 0),
    [monthlyOutflow, monthlyBudget]
  );

  // Merge saved contacts + recent P2P ledger counterparties for 1-Tap Quick Pay
  const quickPeople = useMemo(() => {
    const map = new Map<string, { name: string; mobile: string }>();
    for (const p of savedPayees) {
      map.set(p.mobileNumber, { name: p.name, mobile: p.mobileNumber });
    }
    for (const tx of transactions) {
      if (tx.channel === 'P2P' && /^[6-9]\d{9}$/.test(String(tx.with)) && tx.with !== mobile) {
        if (!map.has(tx.with)) {
          map.set(tx.with, { name: `User ${tx.with.slice(-4)}`, mobile: tx.with });
        }
      }
    }
    return Array.from(map.values()).slice(0, 8);
  }, [savedPayees, transactions, mobile]);

  const quickActionsCatalog = useMemo(
    () => [
      { key: 'send', label: 'Send Money', action: () => navigation.navigate('SendMoney') },
      {
        key: 'banktransfer',
        label: 'Bank Transfer',
        action: () => navigation.navigate('SendMoney', { initialMode: 'BANK_SIM' }),
      },
      { key: 'scan', label: 'Scan & Pay', action: () => navigation.navigate('ScanPay') },
      { key: 'qr', label: 'My QR / Receive', action: () => navigation.navigate('ReceiveMoney') },
      { key: 'add', label: 'Add Money (Demo)', action: () => navigation.navigate('AddMoney') },
      { key: 'bills', label: 'Recharge & Bills', action: () => navigation.navigate('RechargeBills') },
      { key: 'reminders', label: 'Bill Reminders', action: () => navigation.navigate('BillReminders') },
      { key: 'payees', label: 'Saved Payees', action: () => navigation.navigate('Beneficiaries') },
      { key: 'goals', label: 'Savings Goals', action: () => navigation.navigate('SavingsGoals') },
      { key: 'statement', label: 'Account Statement', action: () => navigation.navigate('Statements') },
      { key: 'autopay', label: 'Wallet AutoPay', action: () => navigation.navigate('AutoPay') },
      { key: 'split', label: 'Split Bill', action: () => navigation.navigate('SplitBill') },
      { key: 'spin', label: 'Spin & Win', action: () => navigation.navigate('SpinWin') },
      { key: 'scratch', label: 'Scratch Cards', action: () => navigation.navigate('ScratchCards') },
      { key: 'rewards', label: 'Cashback & Offers', action: () => navigation.navigate('Tabs', { screen: 'RewardsTab' }) },
      { key: 'analytics', label: 'Spending Analytics', action: () => navigation.navigate('Analytics') },
      { key: 'banks', label: 'Bank Accounts', action: () => navigation.navigate('BankAccounts') },
      { key: 'request', label: 'Request Money', action: () => navigation.navigate('RequestMoney') },
      { key: 'support', label: 'Help & Disputes', action: () => navigation.navigate('SupportDisputes') },
    ],
    [navigation]
  );

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { features: [], txns: [] };
    return {
      features: quickActionsCatalog
        .filter((f) => f.label.toLowerCase().includes(q) || f.key.includes(q))
        .slice(0, 4),
      txns: transactions
        .filter(
          (t) =>
            t.transactionId.toLowerCase().includes(q) ||
            String(t.with || '').toLowerCase().includes(q) ||
            String(t.remarks || '').toLowerCase().includes(q)
        )
        .slice(0, 3),
    };
  }, [searchQuery, quickActionsCatalog, transactions]);

  const recentTxns = transactions.slice(0, 5);
  const lowBalance = !loading && balance < 500;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={handleRefreshAll} />}
      >
        {/* Top Bar */}
        <View style={styles.topRow}>
          <View style={styles.leftRow}>
            <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.menuBtn}>
              <Menu size={19} color={COLORS.primaryBrown} />
            </TouchableOpacity>
            <ApnyPayLogo subtitle={`+91 ${mobile}`} />
          </View>
          <View style={styles.topActions}>
            <TouchableOpacity
              onPress={() => navigation.navigate('Notifications')}
              style={styles.bellBtn}
            >
              <Bell size={18} color={COLORS.primaryBrown} />
              {unreadCount > 0 ? <View style={styles.unreadDot} /> : null}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => navigation.navigate('Tabs', { screen: 'ProfileTab' })}
              style={styles.bellBtn}
            >
              <User size={18} color={COLORS.primaryBrown} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Home Global Quick Search */}
        <View style={styles.searchWrap}>
          <View style={styles.searchBox}>
            <Search size={16} color={COLORS.secondaryText} />
            <TextInput
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search contacts, bills, or transactions"
              placeholderTextColor={COLORS.secondaryText}
            />
            {searchQuery ? (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <X size={16} color={COLORS.secondaryText} />
              </TouchableOpacity>
            ) : null}
          </View>

          {searchQuery.trim().length > 0 ? (
            <View style={styles.searchResults}>
              {searchMatches.features.length === 0 && searchMatches.txns.length === 0 ? (
                <Text style={styles.searchEmpty}>No matching features or transactions.</Text>
              ) : (
                <>
                  {searchMatches.features.map((f) => (
                    <TouchableOpacity
                      key={f.key}
                      onPress={() => {
                        setSearchQuery('');
                        f.action();
                      }}
                      style={styles.searchItem}
                    >
                      <Text style={styles.searchItemText}>{f.label}</Text>
                      <ArrowRight size={14} color={COLORS.primaryBrown} />
                    </TouchableOpacity>
                  ))}
                  {searchMatches.txns.map((t) => (
                    <TouchableOpacity
                      key={t.transactionId}
                      onPress={() => {
                        setSearchQuery('');
                        navigation.navigate('TransactionDetail', { transaction: t });
                      }}
                      style={styles.searchItem}
                    >
                      <Text style={styles.searchItemText}>
                        {t.transactionId} • {formatInr(t.amount)} ({t.with})
                      </Text>
                      <ArrowRight size={14} color={COLORS.primaryBrown} />
                    </TouchableOpacity>
                  ))}
                </>
              )}
            </View>
          ) : null}
        </View>

        <StatusBanner type="error" message={error} />

        {/* Welcome Banner */}
        <View style={styles.banner}>
          <View style={styles.verifiedPill}>
            <ShieldCheck size={13} color={COLORS.oliveGreen} />
            <Text style={styles.verifiedText}>
              {profile?.customerId ? `${profile.customerId} • Demo Wallet` : 'ApnyPay Demo Wallet'}
            </Text>
          </View>
          <Text style={styles.greeting}>Hello, {displayName}</Text>
          <Text style={styles.greetingSub}>
            Manage your wallet, transfers, and bills in one place.
          </Text>
        </View>

        {/* Balance Card */}
        <BalanceCard
          balance={balance}
          loading={loading}
          hideBalance={hideBalance}
          onToggleHide={() => setHideBalance((v) => !v)}
          onRefresh={handleRefreshAll}
          upiHandle={mobile ? `${mobile}@apnypay` : undefined}
          onSendPress={() => navigation.navigate('SendMoney')}
          onAddPress={() => navigation.navigate('AddMoney')}
        />

        {/* Monthly Spend & Budget Bar right on Home */}
        <TouchableOpacity
          onPress={() => navigation.navigate('Analytics')}
          activeOpacity={0.85}
          style={styles.budgetCard}
        >
          <View style={styles.budgetTop}>
            <Text style={styles.budgetLabel}>Monthly Spending</Text>
            <Text style={styles.budgetVal}>
              {formatInr(monthlyOutflow)} / {formatInr(monthlyBudget)} ({budgetPct}%)
            </Text>
          </View>
          <View style={styles.budgetTrack}>
            <View
              style={[
                styles.budgetFill,
                {
                  width: `${budgetPct}%`,
                  backgroundColor: budgetPct >= 90 ? COLORS.danger : COLORS.oliveGreen,
                },
              ]}
            />
          </View>
        </TouchableOpacity>

        {/* Smart Actionable Alert (only shown when relevant) */}
        {lowBalance || pendingRequestsCount > 0 || activeMandatesCount > 0 ? (
          <View style={styles.alertStrip}>
            <AlertTriangle size={16} color={COLORS.primaryBrown} />
            <View style={{ flex: 1 }}>
              <Text style={styles.alertText}>
                {lowBalance
                  ? 'Low balance (below ₹500). Add money in Demo Mode.'
                  : pendingRequestsCount > 0
                  ? `${pendingRequestsCount} pending payment request(s).`
                  : `${activeMandatesCount} active AutoPay mandate(s).`}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() =>
                navigation.navigate(
                  lowBalance ? 'AddMoney' : pendingRequestsCount > 0 ? 'RequestMoney' : 'AutoPay'
                )
              }
              style={styles.alertCta}
            >
              <Text style={styles.alertCtaText}>Open</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Quick Send Contacts */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.groupTitle}>Quick Send</Text>
            <TouchableOpacity onPress={() => navigation.navigate('SendMoney')}>
              <Text style={styles.viewAllText}>+ New</Text>
            </TouchableOpacity>
          </View>
          {quickPeople.length === 0 ? (
            <Text style={styles.emptySmall}>
              Recent contacts will appear here after your first transfer.
            </Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View style={styles.peopleRow}>
                {quickPeople.map((person) => (
                  <TouchableOpacity
                    key={person.mobile}
                    onPress={() =>
                      navigation.navigate('SendMoney', {
                        prefilledMobile: person.mobile,
                        initialMode: 'P2P',
                      })
                    }
                    style={styles.personTile}
                  >
                    <View style={styles.personAvatar}>
                      <Text style={styles.personInitial}>
                        {person.name.charAt(0).toUpperCase()}
                      </Text>
                    </View>
                    <Text style={styles.personName} numberOfLines={1}>
                      {person.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>
          )}
        </View>

        {/* Money Transfers */}
        <View style={styles.sectionCard}>
          <Text style={styles.groupTitle}>Money Transfers</Text>
          <View style={styles.shortcutsGrid}>
            <TouchableOpacity
              onPress={() => navigation.navigate('ScanPay')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <ScanLine size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Scan & Pay</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('SendMoney')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <Send size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>To Mobile</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('SendMoney', { initialMode: 'BANK_SIM' })}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <Landmark size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>To Bank</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('ReceiveMoney')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <QrCode size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>My QR</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Spin & Win + Scratch Cards Featured Row */}
        <View style={styles.promoRow}>
          <TouchableOpacity
            onPress={() => navigation.navigate('SpinWin')}
            style={styles.promoCard}
            activeOpacity={0.85}
          >
            <View style={styles.promoIcon}>
              <Disc size={18} color={COLORS.primaryBrown} />
            </View>
            <Text style={styles.promoTitle}>Spin & Win</Text>
            <Text style={styles.promoSub}>
              {canSpinToday ? '1 Free Spin Ready' : 'Spun Today'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('ScratchCards')}
            style={styles.promoCard}
            activeOpacity={0.85}
          >
            <View style={[styles.promoIcon, { backgroundColor: COLORS.oliveGreen }]}>
              <Sparkles size={18} color={COLORS.primaryText} />
            </View>
            <Text style={styles.promoTitle}>Scratch Cards</Text>
            <Text style={styles.promoSub}>
              {unscratchedCount > 0 ? `${unscratchedCount} Unscratched` : 'View Rewards'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Cashback & Offers Strip */}
        <TouchableOpacity
          onPress={() => navigation.navigate('Tabs', { screen: 'RewardsTab' })}
          style={styles.offersStrip}
          activeOpacity={0.85}
        >
          <View style={styles.offersLeft}>
            <Award size={18} color={COLORS.oliveGreen} />
            <View>
              <Text style={styles.offersTitle}>Cashback & Offers</Text>
              <Text style={styles.offersSub}>Tap to view daily spins, coupons & vouchers</Text>
            </View>
          </View>
          <ArrowRight size={16} color={COLORS.lightSage} />
        </TouchableOpacity>

        {/* Bills & Services */}
        <View style={styles.sectionCard}>
          <Text style={styles.groupTitle}>Bills & Services</Text>
          <View style={styles.shortcutsGrid}>
            <TouchableOpacity
              onPress={() => navigation.navigate('RechargeBills')}
              style={styles.shortcutTile}
            >
              <View style={[styles.shortcutIcon, styles.softBrownBg]}>
                <Zap size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Bills</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('BillReminders')}
              style={styles.shortcutTile}
            >
              <View style={[styles.shortcutIcon, styles.softBrownBg]}>
                <CalendarClock size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Reminders</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('RequestMoney')}
              style={styles.shortcutTile}
            >
              <View style={[styles.shortcutIcon, styles.softBrownBg]}>
                <ArrowDownLeft size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Request</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('BankAccounts')}
              style={styles.shortcutTile}
            >
              <View style={[styles.shortcutIcon, styles.softBrownBg]}>
                <Landmark size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Banks</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Account & Planning */}
        <View style={styles.sectionCard}>
          <Text style={styles.groupTitle}>Account & Planning</Text>
          <View style={styles.shortcutsGrid}>
            <TouchableOpacity
              onPress={() => navigation.navigate('Tabs', { screen: 'HistoryTab' })}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <History size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Passbook</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('Statements')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <FileText size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Statement</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('Beneficiaries')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <UserPlus size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Payees</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('SavingsGoals')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <PiggyBank size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Goals</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* More Services */}
        <View style={styles.sectionCard}>
          <Text style={styles.groupTitle}>More Services</Text>
          <View style={styles.shortcutsGrid}>
            <TouchableOpacity
              onPress={() => navigation.navigate('AutoPay')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <Repeat size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>AutoPay</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('SplitBill')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <Users size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Split Bill</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('Tabs', { screen: 'RewardsTab' })}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <Award size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Offers</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation.navigate('Analytics')}
              style={styles.shortcutTile}
            >
              <View style={styles.shortcutIcon}>
                <PieChart size={18} color={COLORS.primaryBrown} />
              </View>
              <Text style={styles.shortcutLabel}>Analytics</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Recent Transactions */}
        <View style={styles.sectionCard}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Recent Transactions</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Tabs', { screen: 'HistoryTab' })}
              style={styles.viewAllBtn}
            >
              <Text style={styles.viewAllText}>View All</Text>
              <ArrowRight size={14} color={COLORS.primaryBrown} />
            </TouchableOpacity>
          </View>

          {recentTxns.length === 0 ? (
            <Text style={styles.emptyText}>No transactions yet.</Text>
          ) : (
            recentTxns.map((tx) => (
              <TransactionRow
                key={tx.transactionId}
                transaction={tx}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: tx })}
              />
            ))
          )}
        </View>

        {/* Home Support & Security Footer */}
        <View style={styles.footerRow}>
          <TouchableOpacity
            onPress={() => navigation.navigate('SupportDisputes')}
            style={styles.footerBtn}
          >
            <HelpCircle size={16} color={COLORS.primaryBrown} />
            <Text style={styles.footerBtnText}>Help & Support</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => navigation.navigate('Tabs', { screen: 'ProfileTab' })}
            style={styles.footerBtn}
          >
            <ShieldCheck size={16} color={COLORS.primaryBrown} />
            <Text style={styles.footerBtnText}>Security</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      <SideDrawerModal
        visible={drawerOpen}
        activeRoute="HomeTab"
        onClose={() => setDrawerOpen(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  leftRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  menuBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bellBtn: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  unreadDot: {
    position: 'absolute',
    top: 7,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.oliveGreen,
  },
  logoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
  },
  logoutText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  promoRow: { flexDirection: 'row', gap: 10 },
  promoCard: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 5,
  },
  promoIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  promoTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primaryText },
  promoSub: { fontSize: 11, fontWeight: '700', color: COLORS.primaryBrown },
  offersStrip: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  offersLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  offersTitle: { fontSize: 14, fontWeight: '800', color: '#FFFFFF' },
  offersSub: { fontSize: 11, color: COLORS.lightSage, marginTop: 1 },
  searchWrap: { gap: 6 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 13, color: COLORS.primaryText, fontWeight: '600' },
  searchResults: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 8,
    gap: 4,
  },
  searchEmpty: { fontSize: 12, color: COLORS.secondaryText, padding: 8, textAlign: 'center' },
  searchItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
  },
  searchItemText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryText },
  banner: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.xl,
    padding: 18,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    marginBottom: 10,
  },
  verifiedText: { color: COLORS.lightSage, fontSize: 11, fontWeight: '600' },
  greeting: { color: '#FFFFFF', fontSize: 22, fontWeight: '800' },
  greetingSub: { color: COLORS.lightSage, fontSize: 12, marginTop: 4, lineHeight: 18 },
  budgetCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.md,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 7,
  },
  budgetTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  budgetLabel: { fontSize: 11, fontWeight: '700', color: COLORS.secondaryText },
  budgetVal: { fontSize: 11, fontWeight: '800', color: COLORS.primaryText },
  budgetTrack: {
    height: 7,
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.full,
    overflow: 'hidden',
  },
  budgetFill: { height: '100%', borderRadius: RADIUS.full },
  alertStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F3ECE4',
    borderRadius: RADIUS.md,
    padding: 11,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  alertText: { fontSize: 11, fontWeight: '600', color: COLORS.primaryBrown },
  alertCta: {
    backgroundColor: COLORS.oliveGreen,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
  },
  alertCtaText: { fontSize: 11, fontWeight: '800', color: COLORS.primaryText },
  peopleRow: { flexDirection: 'row', gap: 12, paddingVertical: 4 },
  personTile: { width: 62, alignItems: 'center', gap: 5 },
  personAvatar: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.primaryBrown,
    alignItems: 'center',
    justifyContent: 'center',
  },
  personInitial: { fontSize: 16, fontWeight: '800', color: COLORS.lightSage },
  personName: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  emptySmall: { fontSize: 12, color: COLORS.secondaryText },
  groupTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.primaryText,
    marginBottom: 4,
  },
  shortcutsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  shortcutTile: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  shortcutIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  softBrownBg: {
    backgroundColor: '#F3ECE4',
  },
  shortcutLabel: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText, textAlign: 'center' },
  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.primaryText },
  viewAllBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewAllText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  emptyText: { fontSize: 13, color: COLORS.secondaryText, paddingVertical: 10 },
  footerRow: { flexDirection: 'row', gap: 10 },
  footerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 12,
    borderRadius: RADIUS.md,
  },
  footerBtnText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
});
