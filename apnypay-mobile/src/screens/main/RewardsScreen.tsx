import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowRight, Award, Disc, Gift, Menu, Sparkles } from 'lucide-react-native';
import { transactionApi } from '../../api/transactionApi';
import { SideDrawerModal } from '../../components/SideDrawerModal';
import { StatusBanner } from '../../components/StatusBanner';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { ScratchCardsResponse, SpinStatusData } from '../../types/api';

export const RewardsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [spinData, setSpinData] = useState<SpinStatusData | null>(null);
  const [scratchData, setScratchData] = useState<ScratchCardsResponse | null>(null);
  const [loading, setLoading] = useState(false);

  const loadRewardsSummary = useCallback(async () => {
    setLoading(true);
    try {
      const [spRes, scRes] = await Promise.all([
        transactionApi.getSpinStatus(),
        transactionApi.getScratchCards(),
      ]);
      if (spRes.data) setSpinData(spRes.data);
      if (scRes.data) setScratchData(scRes.data);
    } catch {
      // Keep UI functional offline
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRewardsSummary();
    }, [loadRewardsSummary])
  );

  const totalCoins = (spinData?.totalSpinPoints ?? 0) + (scratchData?.totalScratchPoints ?? 0);

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadRewardsSummary} />}
      >
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <TouchableOpacity onPress={() => setDrawerOpen(true)} style={styles.menuBtn}>
              <Menu size={18} color={COLORS.primaryBrown} />
            </TouchableOpacity>
            <Text style={styles.title}>Rewards & Cashback</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Demo</Text>
          </View>
        </View>

        <View style={styles.hero}>
          <Award size={28} color={COLORS.oliveGreen} />
          <Text style={styles.points}>{totalCoins} ApnyCoins</Text>
          <Text style={styles.heroSub}>
            {(scratchData?.vouchersUnlocked ?? 0)} Vouchers Unlocked • Synced with MySQL
          </Text>
        </View>

        <StatusBanner
          type="info"
          message="Demo Loyalty Program: Spins and scratch cards award ApnyCoins or demo vouchers (not real bank cashback credits)."
        />

        {/* Spin & Win Tile */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('SpinWin')}
          style={styles.card}
        >
          <View style={styles.cardTop}>
            <View style={styles.giftIcon}>
              <Disc size={20} color={COLORS.primaryBrown} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mTitle}>Daily Spin & Win</Text>
              <Text style={styles.mSub}>
                {spinData?.canSpinToday
                  ? 'Your 1 free daily spin is ready!'
                  : `Already spun today • Next spin ${spinData?.nextSpinDate || 'tomorrow'}`}
              </Text>
            </View>
            <ArrowRight size={17} color={COLORS.primaryBrown} />
          </View>
        </TouchableOpacity>

        {/* Scratch Cards Tile */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => navigation.navigate('ScratchCards')}
          style={styles.card}
        >
          <View style={styles.cardTop}>
            <View style={styles.giftIcon}>
              <Sparkles size={20} color={COLORS.primaryBrown} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mTitle}>Scratch Cards</Text>
              <Text style={styles.mSub}>
                {scratchData?.unscratchedCount
                  ? `${scratchData.unscratchedCount} unscratched card(s) waiting!`
                  : `${scratchData?.cards?.length || 0} total card(s) earned from ₹50+ txns`}
              </Text>
            </View>
            <ArrowRight size={17} color={COLORS.primaryBrown} />
          </View>
        </TouchableOpacity>

        {/* Demo Offers Preview */}
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <View style={styles.giftIcon}>
              <Gift size={20} color={COLORS.primaryBrown} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mTitle}>Featured Demo Offers</Text>
              <Text style={styles.mSub}>
                Pay ₹50+ on P2P or Bills to unlock instant Scratch Cards.
              </Text>
            </View>
          </View>
        </View>
      </ScrollView>

      <SideDrawerModal
        visible={drawerOpen}
        activeRoute="RewardsTab"
        onClose={() => setDrawerOpen(false)}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 12 },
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
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 10, fontWeight: '700', color: COLORS.primaryText },
  hero: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.xl,
    padding: 20,
    alignItems: 'center',
    gap: 6,
  },
  points: { fontSize: 28, fontWeight: '800', color: '#FFFFFF' },
  heroSub: { fontSize: 12, color: COLORS.lightSage, textAlign: 'center' },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  giftIcon: {
    width: 42,
    height: 42,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.lightSage,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mTitle: { fontSize: 15, fontWeight: '800', color: COLORS.primaryText },
  mSub: { fontSize: 12, color: COLORS.secondaryText, marginTop: 2 },
});
