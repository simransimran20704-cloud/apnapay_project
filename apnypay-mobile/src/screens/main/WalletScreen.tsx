import React, { useState } from 'react';
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowRight, Menu, PlusCircle, ShieldAlert } from 'lucide-react-native';
import { BalanceCard } from '../../components/BalanceCard';
import { SideDrawerModal } from '../../components/SideDrawerModal';
import { StatusBanner } from '../../components/StatusBanner';
import { TransactionRow } from '../../components/TransactionRow';
import { useAuth } from '../../context/AuthContext';
import { useWallet } from '../../context/WalletContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';

const PRESET_AMOUNTS = [100, 500, 1000, 2000];

export const WalletScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { session, profile } = useAuth();
  const { balance, transactions, loading, error, refreshWallet } = useWallet();
  const [hideBalance, setHideBalance] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const mobile = profile?.mobile || session?.mobileNumber || '';
  const walletTxns = transactions.slice(0, 6);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshWallet} />}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.menuBtn}>
              <Menu size={18} color={COLORS.primaryBrown} />
            </TouchableOpacity>
            <Text style={styles.title}>My Wallet</Text>
          </View>
          <View style={styles.demoBadge}>
            <Text style={styles.demoBadgeText}>Demo Wallet</Text>
          </View>
        </View>

        <StatusBanner type="error" message={error} />

        <BalanceCard
          balance={balance}
          loading={loading}
          hideBalance={hideBalance}
          onToggleHide={() => setHideBalance((v) => !v)}
          onRefresh={refreshWallet}
          upiHandle={mobile ? `${mobile}@apnypay` : undefined}
          onAddPress={() => navigation.navigate('AddMoney')}
          onSendPress={() => navigation.navigate('SendMoney')}
        />

        {/* Quick Top-Up Presets */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Quick Demo Top-Up</Text>
          <Text style={styles.cardSub}>
            Top up your ApnyPay MySQL wallet (max ₹50,000 per transaction, ₹2,00,000/day)
          </Text>
          <View style={styles.presetRow}>
            {PRESET_AMOUNTS.map((amt) => (
              <TouchableOpacity
                key={amt}
                onPress={() => navigation.navigate('AddMoney', { presetAmount: amt })}
                style={styles.presetBtn}
              >
                <PlusCircle size={13} color={COLORS.primaryBrown} />
                <Text style={styles.presetText}>₹{amt.toLocaleString('en-IN')}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Demo Safeguard Note + Linked Banks Shortcut */}
        <TouchableOpacity
          onPress={() => navigation.navigate('BankAccounts')}
          style={styles.noticeCard}
        >
          <ShieldAlert size={16} color={COLORS.primaryBrown} />
          <Text style={styles.noticeText}>
            Demo Mode Active: Manage demo linked bank accounts or trigger simulated top-ups
            (`DEMO_TOPUP`). Tap here to open Bank Accounts →
          </Text>
        </TouchableOpacity>

        {/* Recent Wallet Activity */}
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>Recent Wallet Activity</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('Tabs', { screen: 'HistoryTab' })}
              style={styles.viewAllRow}
            >
              <Text style={styles.viewAllText}>View All</Text>
              <ArrowRight size={14} color={COLORS.primaryBrown} />
            </TouchableOpacity>
          </View>

          {walletTxns.length === 0 ? (
            <Text style={styles.emptyText}>No wallet activity yet. Try adding demo funds.</Text>
          ) : (
            walletTxns.map((tx) => (
              <TransactionRow
                key={tx.transactionId}
                transaction={tx}
                onPress={() => navigation.navigate('TransactionDetail', { transaction: tx })}
              />
            ))
          )}
        </View>
      </ScrollView>
      <SideDrawerModal
        visible={drawerOpen}
        activeRoute="WalletTab"
        onClose={() => setDrawerOpen(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 28, gap: 14 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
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
  demoBadge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  demoBadgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  cardSub: { fontSize: 12, color: COLORS.secondaryText, marginTop: 3, marginBottom: 12 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  presetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADIUS.md,
  },
  presetText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#F3ECE4',
    borderRadius: RADIUS.md,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  noticeText: { flex: 1, fontSize: 11, lineHeight: 16, color: COLORS.primaryBrown, fontWeight: '600' },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  viewAllRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  viewAllText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  emptyText: { fontSize: 13, color: COLORS.secondaryText, paddingVertical: 8 },
});
