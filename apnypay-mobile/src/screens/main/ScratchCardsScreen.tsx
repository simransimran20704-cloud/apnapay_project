import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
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
import { ArrowLeft, Gift, Sparkles, Ticket } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../api/client';
import { transactionApi } from '../../api/transactionApi';
import { StatusBanner } from '../../components/StatusBanner';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { ScratchCardData, ScratchCardsResponse } from '../../types/api';
import { formatTimestamp } from '../../utils/formatters';

export const ScratchCardsScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { addNotification } = useNotifications();

  const [data, setData] = useState<ScratchCardsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [revealingId, setRevealingId] = useState<string | null>(null);
  const [scratchProgress, setScratchProgress] = useState<Record<string, number>>({});
  const [error, setError] = useState('');

  const loadCards = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await transactionApi.getScratchCards();
      if (res.data) {
        setData(res.data);
      }
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to load scratch cards.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCards();
  }, [loadCards]);

  const handleScratchInteraction = async (card: ScratchCardData) => {
    if (card.scratched || revealingId === card.id) return;

    // 2-step swipe/rub feel: first rub reaches 55%, second completes & calls backend reveal
    const currentPct = scratchProgress[card.id] || 0;
    if (currentPct < 50) {
      setScratchProgress((prev) => ({ ...prev, [card.id]: 60 }));
      return;
    }

    setError('');
    setRevealingId(card.id);
    try {
      const res = await transactionApi.revealScratchCard(card.id);
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Unable to reveal scratch card.');
      }
      const revealed = res.data;
      setScratchProgress((prev) => ({ ...prev, [card.id]: 100 }));
      await addNotification({
        title: `Scratch Card Revealed: ${revealed.rewardTitle}`,
        message: `Earned on transaction ${revealed.sourceTxnId}.`,
        category: 'SYSTEM',
      });
      await loadCards();
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to reveal scratch card.'));
    } finally {
      setRevealingId(null);
    }
  };

  const cards = data?.cards || [];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={loadCards} />}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Scratch & Win</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>Demo Rewards</Text>
          </View>
        </View>

        <StatusBanner type="error" message={error} />

        {/* Summary Hero */}
        <View style={styles.hero}>
          <View style={styles.heroItem}>
            <Text style={styles.heroNum}>{data?.unscratchedCount ?? 0}</Text>
            <Text style={styles.heroLbl}>Unscratched</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroItem}>
            <Text style={styles.heroNum}>{data?.totalScratchPoints ?? 0}</Text>
            <Text style={styles.heroLbl}>ApnyCoins</Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroItem}>
            <Text style={styles.heroNum}>{data?.vouchersUnlocked ?? 0}</Text>
            <Text style={styles.heroLbl}>Vouchers</Text>
          </View>
        </View>

        <StatusBanner
          type="info"
          message="Make a successful transfer or top-up of ₹50+ to unlock a new Scratch Card. Tap twice or swipe to scratch!"
        />

        {loading && cards.length === 0 ? (
          <ActivityIndicator size="small" color={COLORS.primaryBrown} style={{ marginTop: 20 }} />
        ) : cards.length === 0 ? (
          <View style={styles.emptyCard}>
            <Gift size={28} color={COLORS.secondaryBrown} />
            <Text style={styles.emptyTitle}>No Scratch Cards Yet</Text>
            <Text style={styles.emptySub}>
              Complete an eligible payment of ₹50 or more to earn your first card.
            </Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {cards.map((c) => {
              const rubPct = scratchProgress[c.id] || 0;
              const isBusy = revealingId === c.id;
              return (
                <TouchableOpacity
                  key={c.id}
                  activeOpacity={0.85}
                  onPress={() => handleScratchInteraction(c)}
                  disabled={c.scratched || isBusy}
                  style={[styles.cardBox, c.scratched ? styles.cardRevealed : styles.cardFoil]}
                >
                  {!c.scratched ? (
                    <View style={styles.foilInner}>
                      <View style={styles.foilIcon}>
                        {isBusy ? (
                          <ActivityIndicator size="small" color={COLORS.primaryText} />
                        ) : (
                          <Sparkles size={22} color={COLORS.primaryText} />
                        )}
                      </View>
                      <Text style={styles.foilTitle}>
                        {rubPct >= 50 ? 'Tap Again to Reveal!' : 'Tap to Scratch'}
                      </Text>
                      <View style={styles.rubTrack}>
                        <View style={[styles.rubFill, { width: `${rubPct}%` }]} />
                      </View>
                      <Text style={styles.foilMeta}>Txn: {c.sourceTxnId}</Text>
                    </View>
                  ) : (
                    <View style={styles.revealedInner}>
                      <Ticket size={20} color={COLORS.primaryBrown} />
                      <Text style={styles.wonTitle}>{c.rewardTitle}</Text>
                      {c.couponCode ? (
                        <Text style={styles.couponBadge}>{c.couponCode}</Text>
                      ) : null}
                      <Text style={styles.revealedMeta}>
                        {c.sourceTxnId} • {formatTimestamp(c.scratchedAt || c.createdAt)}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.background },
  scroll: { padding: 18, paddingBottom: 32, gap: 14 },
  backRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  backText: { fontSize: 13, fontWeight: '700', color: COLORS.primaryBrown },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  hero: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.lg,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
  },
  heroItem: { flex: 1, alignItems: 'center' },
  heroNum: { fontSize: 22, fontWeight: '800', color: '#FFFFFF' },
  heroLbl: { fontSize: 11, color: COLORS.lightSage, fontWeight: '600', marginTop: 2 },
  heroDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.2)' },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 24,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  emptySub: { fontSize: 12, color: COLORS.secondaryText, textAlign: 'center' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  cardBox: {
    width: '48%',
    minHeight: 152,
    borderRadius: RADIUS.lg,
    padding: 14,
    justifyContent: 'center',
  },
  cardFoil: {
    backgroundColor: COLORS.secondaryBrown,
    borderWidth: 2,
    borderColor: COLORS.primaryBrown,
  },
  cardRevealed: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  foilInner: { alignItems: 'center', gap: 8 },
  foilIcon: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.oliveGreen,
    alignItems: 'center',
    justifyContent: 'center',
  },
  foilTitle: { fontSize: 13, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  rubTrack: {
    width: '80%',
    height: 6,
    borderRadius: RADIUS.full,
    backgroundColor: 'rgba(255,255,255,0.25)',
    overflow: 'hidden',
  },
  rubFill: {
    height: '100%',
    backgroundColor: COLORS.oliveGreen,
  },
  foilMeta: { fontSize: 10, color: COLORS.lightSage, fontWeight: '600' },
  revealedInner: { alignItems: 'center', gap: 6 },
  wonTitle: { fontSize: 13, fontWeight: '800', color: COLORS.primaryText, textAlign: 'center' },
  couponBadge: {
    backgroundColor: COLORS.lightSage,
    color: COLORS.primaryBrown,
    fontSize: 10,
    fontWeight: '800',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  revealedMeta: { fontSize: 10, color: COLORS.secondaryText, textAlign: 'center', marginTop: 2 },
});
