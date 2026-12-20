import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ArrowLeft, Bell, CheckCheck, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useNotifications } from '../../context/NotificationContext';
import { AppStackParamList } from '../../navigation/types';
import { COLORS, RADIUS } from '../../theme/tokens';
import { formatTimestamp } from '../../utils/formatters';

type Props = NativeStackScreenProps<AppStackParamList, 'Notifications'>;

export const NotificationsScreen: React.FC<Props> = ({ navigation }) => {
  const { notifications, unreadCount, markRead, markAllRead, clearAll } = useNotifications();

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backRow}>
          <ArrowLeft size={18} color={COLORS.primaryBrown} />
          <Text style={styles.backText}>Back</Text>
        </TouchableOpacity>

        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>Notifications</Text>
            <Text style={styles.subtitle}>{unreadCount} unread alerts</Text>
          </View>
          <View style={styles.topActions}>
            <TouchableOpacity onPress={markAllRead} style={styles.actionBtn}>
              <CheckCheck size={15} color={COLORS.primaryBrown} />
              <Text style={styles.actionText}>Read all</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={clearAll} style={styles.actionBtn}>
              <Trash2 size={15} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.infoNote}>
          <ShieldCheck size={14} color={COLORS.primaryBrown} />
          <Text style={styles.infoText}>
            In-app feed generated from confirmed wallet top-ups, transfers, refunds, and local
            activity (push notifications are not connected to backend).
          </Text>
        </View>

        {notifications.length === 0 ? (
          <View style={styles.emptyCard}>
            <Bell size={28} color={COLORS.secondaryText} />
            <Text style={styles.emptyTitle}>All caught up</Text>
            <Text style={styles.emptySub}>
              Payment confirmations and security activity will appear here.
            </Text>
          </View>
        ) : (
          notifications.map((item) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => markRead(item.id)}
              activeOpacity={0.85}
              style={[styles.card, !item.read && styles.unreadCard]}
            >
              <View style={styles.cardTop}>
                <Text style={styles.catTag}>{item.category}</Text>
                <Text style={styles.timeText}>{formatTimestamp(item.createdAt)}</Text>
              </View>
              <Text style={styles.notifTitle}>{item.title}</Text>
              <Text style={styles.notifBody}>{item.message}</Text>
            </TouchableOpacity>
          ))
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
  headerRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 23, fontWeight: '800', color: COLORS.primaryText },
  subtitle: { fontSize: 12, color: COLORS.secondaryText, marginTop: 2 },
  topActions: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: RADIUS.md,
  },
  actionText: { fontSize: 12, fontWeight: '700', color: COLORS.primaryBrown },
  infoNote: {
    flexDirection: 'row',
    gap: 8,
    backgroundColor: '#F3ECE4',
    padding: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  infoText: { flex: 1, fontSize: 11, lineHeight: 16, color: COLORS.primaryBrown },
  emptyCard: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800', color: COLORS.primaryText },
  emptySub: { fontSize: 12, color: COLORS.secondaryText, textAlign: 'center' },
  card: {
    backgroundColor: COLORS.card,
    borderRadius: RADIUS.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 5,
  },
  unreadCard: {
    borderColor: COLORS.oliveGreen,
    backgroundColor: '#FAFBF2',
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catTag: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.primaryText,
    backgroundColor: COLORS.lightSage,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.full,
  },
  timeText: { fontSize: 10, color: COLORS.secondaryText },
  notifTitle: { fontSize: 14, fontWeight: '800', color: COLORS.primaryText, marginTop: 2 },
  notifBody: { fontSize: 12, color: COLORS.secondaryText, lineHeight: 17 },
});
