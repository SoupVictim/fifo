import React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { FifoIcon } from '../components/FifoIcon';
import { DayExpiryCircle } from '../components/DayExpiryCircle';
import { FoodThumbnail } from '../components/FoodThumbnail';
import { useFifo } from '../store/FifoContext';
import { formatReadableDate, getDaysRemaining } from '../utils/dateParser';
import { useFifoTheme } from '../utils/theme';

export default function NotificationsScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useFifoTheme();
  const {
    urgentAlerts,
    readAlertKeys,
    unreadAlertCount,
    markAlertRead,
    markAllAlertsRead,
  } = useFifo();

  const handleOpenAlert = async (itemId: string, expiryDate: string) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    await markAlertRead(`${itemId}:${expiryDate}`);
    router.push(`/item/${itemId}`);
  };

  const handleMarkAllRead = async () => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
    await markAllAlertsRead();
  };

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 10) },
      ]}
    >
      {/* Top Bar */}
      <View style={styles.topNav}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: colors.card, borderColor: colors.borderStrong },
            pressed && styles.pressed,
          ]}
          accessibilityLabel="Back to Kitchen"
        >
          <FifoIcon name="chevron-left" size={20} color={colors.text} />
          <Text style={[styles.backBtnText, { color: colors.text }]}>
            Kitchen
          </Text>
        </Pressable>

        <Text style={[styles.navTitle, { color: colors.text }]}>
          Notifications
        </Text>

        <Pressable
          onPress={handleMarkAllRead}
          disabled={unreadAlertCount === 0}
          style={({ pressed }) => [
            styles.markAllBtn,
            {
              backgroundColor:
                unreadAlertCount > 0 ? colors.accentSoft : colors.cardAlt,
              borderColor:
                unreadAlertCount > 0 ? colors.accent : colors.border,
              opacity: unreadAlertCount === 0 ? 0.55 : 1,
            },
            pressed && unreadAlertCount > 0 && styles.pressed,
          ]}
        >
          <Text
            style={[
              styles.markAllText,
              {
                color:
                  unreadAlertCount > 0 ? colors.accentText : colors.textMuted,
              },
            ]}
          >
            Mark all read
          </Text>
        </Pressable>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 20 },
        ]}
      >
        {urgentAlerts.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              <FifoIcon name="check-circle" size={28} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              All Caught Up!
            </Text>
            <Text style={[styles.emptySub, { color: colors.textMuted }]}>
              No food items are expired or expiring within the next 2 days.
            </Text>
          </View>
        ) : (
          <>
            <Text style={[styles.sectionKicker, { color: colors.textMuted }]}>
              {unreadAlertCount > 0
                ? `${unreadAlertCount} UNREAD ${
                    unreadAlertCount === 1 ? 'ALERT' : 'ALERTS'
                  } • TAP TO MANAGE`
                : 'ALL ALERTS READ • TAP TO MANAGE'}
            </Text>

            {urgentAlerts.map((item) => {
              const alertKey = `${item.id}:${item.expiryDate}`;
              const isUnread = !readAlertKeys.includes(alertKey);
              const days = getDaysRemaining(item.expiryDate);
              const qty = item.quantity ?? 1;

              const statusText =
                days < 0
                  ? `Expired ${Math.abs(days)} ${
                      Math.abs(days) === 1 ? 'day' : 'days'
                    } ago`
                  : days === 0
                  ? 'Expires Today!'
                  : days === 1
                  ? 'Expires tomorrow'
                  : `Expires in ${days} days`;

              return (
                <Pressable
                  key={item.id}
                  onPress={() => handleOpenAlert(item.id, item.expiryDate)}
                  style={({ pressed }) => [
                    styles.alertCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: isUnread ? colors.accent : colors.border,
                    },
                    isUnread && { borderWidth: 1.5 },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.dotSlot}>
                    {isUnread ? <View style={styles.unreadDot} /> : null}
                  </View>

                  <FoodThumbnail
                    photoUri={item.photoUri}
                    category={item.category}
                    variant="row"
                  />

                  <View style={styles.alertBody}>
                    <View style={styles.titleRow}>
                      <Text
                        style={[styles.itemName, { color: colors.text }]}
                        numberOfLines={1}
                      >
                        {item.name}
                      </Text>
                      {qty > 1 && (
                        <View
                          style={[
                            styles.qtyPill,
                            {
                              backgroundColor: colors.cardAlt,
                              borderColor: colors.borderStrong,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.qtyText, { color: colors.text }]}
                          >
                            ×{qty}
                          </Text>
                        </View>
                      )}
                    </View>

                    <Text
                      style={[
                        styles.statusLine,
                        {
                          color:
                            days <= 0 ? colors.dangerText : colors.warningText,
                        },
                      ]}
                    >
                      {statusText} • {formatReadableDate(item.expiryDate)}
                    </Text>
                  </View>

                  <DayExpiryCircle
                    daysRemaining={days}
                    isFrozen={item.category === 'Frozen'}
                    size={46}
                    strokeWidth={4}
                  />
                </Pressable>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  navTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  markAllBtn: {
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
  },
  markAllText: {
    fontSize: 12,
    fontWeight: '800',
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 10,
  },
  sectionKicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    marginBottom: 2,
    marginLeft: 2,
  },
  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 20,
    paddingVertical: 12,
    paddingRight: 12,
    paddingLeft: 8,
    borderWidth: 1,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  dotSlot: {
    width: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  alertBody: {
    flex: 1,
    gap: 3,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  itemName: {
    fontSize: 15,
    fontWeight: '800',
    flexShrink: 1,
  },
  qtyPill: {
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
  },
  qtyText: {
    fontSize: 11,
    fontWeight: '800',
  },
  statusLine: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyCard: {
    marginTop: 24,
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyIconCircle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  emptySub: {
    fontSize: 13,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 19,
  },
  pressed: {
    opacity: 0.8,
    transform: [{ scale: 0.98 }],
  },
});
