import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { ArrowLeft, Disc, Gift } from 'lucide-react-native';
import { extractApiErrorMessage } from '../../api/client';
import { transactionApi } from '../../api/transactionApi';
import { PrimaryButton } from '../../components/PrimaryButton';
import { StatusBanner } from '../../components/StatusBanner';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { SpinRecordData, SpinSliceData, SpinStatusData } from '../../types/api';
import { formatTimestamp } from '../../utils/formatters';

const WHEEL_SIZE = 276;
const CX = WHEEL_SIZE / 2;
const R = WHEEL_SIZE / 2 - 6;

const SLICE_COLORS = [
  COLORS.primaryBrown,
  COLORS.oliveGreen,
  COLORS.secondaryBrown,
  COLORS.lightSage,
  COLORS.deepBrown,
  COLORS.oliveDark,
  COLORS.primaryBrown,
  COLORS.lightSage,
];

const SLICE_LABELS = ['50 Pts', '10% Off', '100 Pts', '₹15 Vch', '25 Pts', '₹25 Off', '200 Pts', '₹5 Vch'];

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function describeSlice(cx: number, cy: number, radius: number, startAngle: number, endAngle: number) {
  const start = polarToCartesian(cx, cy, radius, endAngle);
  const end = polarToCartesian(cx, cy, radius, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

export const SpinWinScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const { addNotification } = useNotifications();

  const spinAnim = useRef(new Animated.Value(0)).current;
  const currentDeg = useRef(0);

  const [statusData, setStatusData] = useState<SpinStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [spinning, setSpinning] = useState(false);
  const [wonRecord, setWonRecord] = useState<SpinRecordData | null>(null);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await transactionApi.getSpinStatus();
      if (res.data) {
        setStatusData(res.data);
        if (res.data.todaySpin) {
          setWonRecord(res.data.todaySpin);
        }
      }
    } catch (errObj) {
      setError(extractApiErrorMessage(errObj, 'Unable to load daily spin status.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const handleSpin = async () => {
    if (spinning || !statusData?.canSpinToday) return;
    setError('');
    setSpinning(true);

    try {
      // Backend decides the reward atomically and enforces 1 spin/day limit
      const res = await transactionApi.spinDailyWheel();
      if (res.status !== 'SUCCESS' || !res.data) {
        throw new Error(res.message || 'Unable to spin wheel.');
      }
      const { wonSliceIndex, record } = res.data;
      const targetOffset = (360 - (wonSliceIndex * 45 + 22.5)) % 360;
      const baseTurns = Math.floor(currentDeg.current / 360) * 360 + 5 * 360;
      const finalDeg = baseTurns + targetOffset;
      currentDeg.current = finalDeg;

      Animated.timing(spinAnim, {
        toValue: finalDeg,
        duration: 3200,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(async () => {
        setSpinning(false);
        setWonRecord(record);
        await addNotification({
          title: `Spin & Win: ${record.rewardTitle}`,
          message: record.couponCode
            ? `Coupon ${record.couponCode} saved in your Rewards history.`
            : 'Added to your ApnyPay demo rewards history.',
          category: 'SYSTEM',
        });
        loadStatus();
      });
    } catch (errObj) {
      setSpinning(false);
      setError(extractApiErrorMessage(errObj, 'Daily spin limit reached or unavailable.'));
      loadStatus();
    }
  };

  const rotateInterpolate = spinAnim.interpolate({
    inputRange: [0, 3600],
    outputRange: ['0deg', '3600deg'],
  });

  const slices: SpinSliceData[] = statusData?.slices || [];

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.titleRow}>
          <Text style={styles.title}>Spin & Win</Text>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>1 Free Spin / Day</Text>
          </View>
        </View>

        <StatusBanner type="error" message={error} />
        <StatusBanner
          type="info"
          message="Demo Rewards: Rewards are selected server-side in MySQL and include ApnyCoins or demo vouchers (not bank cash)."
        />

        {/* Wheel Card */}
        <View style={styles.wheelCard}>
          {/* Top Pointer */}
          <View style={styles.pointer} />

          <Animated.View style={{ transform: [{ rotate: rotateInterpolate }] }}>
            <Svg width={WHEEL_SIZE} height={WHEEL_SIZE}>
              <G>
                {Array.from({ length: 8 }).map((_, i) => {
                  const startAngle = i * 45;
                  const endAngle = startAngle + 45;
                  const fill = SLICE_COLORS[i % SLICE_COLORS.length];
                  const isDarkSlice =
                    fill === COLORS.primaryBrown ||
                    fill === COLORS.deepBrown ||
                    fill === COLORS.secondaryBrown;
                  const labelPos = polarToCartesian(CX, CX, R * 0.64, startAngle + 22.5);
                  const shortText = slices[i]
                    ? slices[i].rewardType === 'POINTS'
                      ? `${slices[i].rewardValue} Pts`
                      : slices[i].couponCode?.replace('DEMO', '') || SLICE_LABELS[i]
                    : SLICE_LABELS[i];

                  return (
                    <G key={i}>
                      <Path
                        d={describeSlice(CX, CX, R, startAngle, endAngle)}
                        fill={fill}
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                      <SvgText
                        x={labelPos.x}
                        y={labelPos.y + 4}
                        fill={isDarkSlice ? '#FFFFFF' : COLORS.primaryText}
                        fontSize={11}
                        fontWeight="bold"
                        textAnchor="middle"
                      >
                        {shortText}
                      </SvgText>
                    </G>
                  );
                })}
                <Circle cx={CX} cy={CX} r={24} fill="#FFFFFF" stroke={COLORS.primaryBrown} strokeWidth={3} />
                <SvgText
                  x={CX}
                  y={CX + 4}
                  fill={COLORS.primaryBrown}
                  fontSize={10}
                  fontWeight="bold"
                  textAnchor="middle"
                >
                  SPIN
                </SvgText>
              </G>
            </Svg>
          </Animated.View>

          <View style={{ width: '100%', marginTop: 14 }}>
            <PrimaryButton
              title={
                spinning
                  ? 'Spinning...'
                  : statusData?.canSpinToday
                  ? 'Spin Daily Wheel'
                  : `Come Back Tomorrow (${statusData?.nextSpinDate || ''})`
              }
              onPress={handleSpin}
              disabled={loading || spinning || !statusData?.canSpinToday}
              loading={loading}
            />
          </View>
        </View>

        {/* Won Result */}
        {wonRecord ? (
          <View style={styles.winCard}>
            <Gift size={24} color={COLORS.oliveGreen} />
            <View style={{ flex: 1 }}>
              <Text style={styles.winLabel}>Today's Reward Unlocked</Text>
              <Text style={styles.winTitle}>{wonRecord.rewardTitle}</Text>
              {wonRecord.couponCode ? (
                <Text style={styles.couponPill}>Coupon: {wonRecord.couponCode}</Text>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Database Spin History */}
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Disc size={16} color={COLORS.primaryBrown} />
            <Text style={styles.cardTitle}>
              Spin History ({statusData?.history?.length || 0})
            </Text>
          </View>

          {loading ? (
            <ActivityIndicator size="small" color={COLORS.primaryBrown} />
          ) : !statusData?.history?.length ? (
            <Text style={styles.empty}>No spins recorded yet. Spin the wheel above!</Text>
          ) : (
            statusData.history.map((item) => (
              <View key={item.id} style={styles.histRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.histTitle}>{item.rewardTitle}</Text>
                  <Text style={styles.histMeta}>
                    {item.spinDate} • {formatTimestamp(item.createdAt)}
                  </Text>
                </View>
                {item.couponCode ? (
                  <Text style={styles.codeTag}>{item.couponCode}</Text>
                ) : (
                  <Text style={styles.ptsTag}>+{item.rewardValue}</Text>
                )}
              </View>
            ))
          )}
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
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { fontSize: 22, fontWeight: '800', color: COLORS.primaryText },
  badge: {
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  badgeText: { fontSize: 11, fontWeight: '700', color: COLORS.primaryText },
  wheelCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 18,
    alignItems: 'center',
  },
  pointer: {
    width: 0,
    height: 0,
    borderLeftWidth: 10,
    borderRightWidth: 10,
    borderTopWidth: 16,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    borderTopColor: COLORS.primaryBrown,
    marginBottom: -4,
    zIndex: 5,
  },
  winCard: {
    backgroundColor: COLORS.primaryBrown,
    borderRadius: RADIUS.lg,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  winLabel: { fontSize: 11, color: COLORS.lightSage, fontWeight: '700' },
  winTitle: { fontSize: 17, fontWeight: '800', color: '#FFFFFF', marginTop: 2 },
  couponPill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    backgroundColor: COLORS.oliveGreen,
    color: COLORS.primaryText,
    fontSize: 11,
    fontWeight: '800',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: RADIUS.full,
  },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 16,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  cardTitle: { fontSize: 15, fontWeight: '700', color: COLORS.primaryText },
  empty: { fontSize: 13, color: COLORS.secondaryText, textAlign: 'center', paddingVertical: 10 },
  histRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  histTitle: { fontSize: 13, fontWeight: '700', color: COLORS.primaryText },
  histMeta: { fontSize: 11, color: COLORS.secondaryText, marginTop: 2 },
  codeTag: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.primaryBrown,
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.sm,
  },
  ptsTag: { fontSize: 13, fontWeight: '800', color: COLORS.success },
});
