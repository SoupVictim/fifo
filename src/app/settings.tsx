import React, { useEffect, useRef, useState } from 'react';
import {
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { FifoIcon } from '../components/FifoIcon';
import { FloatingToast, FloatingToastData } from '../components/FloatingToast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useFifo } from '../store/FifoContext';
import { ReminderLeadDays, ThemeMode } from '../types/fifo';
import { getDaysRemaining } from '../utils/dateParser';
import {
  ensureNotificationPermissions,
  sendTestExpiryNotification,
} from '../utils/notifications';
import { useFifoTheme } from '../utils/theme';

const DIGEST_HOUR_OPTIONS = [
  { label: '08:00 AM', hour: 8 },
  { label: '09:00 AM', hour: 9 },
  { label: '05:30 PM', hour: 17 },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const { isDark, colors } = useFifoTheme();
  const {
    items,
    settings,
    viewMode,
    setViewMode,
    updateSettings,
    resetDemoData,
    wipeAllData,
  } = useFifo();
  const [toast, setToast] = useState<FloatingToastData | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showWipeConfirm, setShowWipeConfirm] = useState(false);
  const [isWiping, setIsWiping] = useState(false);
  const [accountDraft, setAccountDraft] = useState(
    settings.accountName || 'My Household'
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const showFeedback = (msg: string, subtitle = 'Settings updated') => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ title: msg, subtitle });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3200);
  };

  const handleToggleNotifications = async (val: boolean) => {
    if (!val) {
      await updateSettings({ notificationsEnabled: false });
      showFeedback('Expiry notifications turned off');
      return;
    }
    const granted = await ensureNotificationPermissions();
    if (granted) {
      await updateSettings({ notificationsEnabled: true });
      showFeedback('Expiry notifications turned on');
    } else {
      await updateSettings({ notificationsEnabled: false });
      showFeedback('Notification permission denied — enable in Android Settings');
      if (Platform.OS !== 'web') {
        Linking.openSettings().catch(() => {});
      }
    }
  };

  const handleTestNotification = async () => {
    const urgentItems = items.filter(
      (i) => getDaysRemaining(i.expiryDate) <= 2
    );
    const ok = await sendTestExpiryNotification(
      urgentItems.length,
      urgentItems[0]?.name
    );
    if (ok) {
      const previewItem = urgentItems[0]?.name || 'Scottish Salmon Fillets';
      showFeedback(
        `🔔 Alert Preview: "${previewItem}" expires soon — Use first or move to Freezer!`
      );
    } else {
      showFeedback('Please allow notifications in system settings.');
    }
  };

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 10) },
      ]}
    >
      {/* Top Bar with Back to Kitchen */}
      <View style={styles.topNav}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: colors.card, borderColor: colors.borderStrong },
            pressed && { opacity: 0.8 },
          ]}
          accessibilityLabel="Back to Kitchen"
        >
          <FifoIcon name="chevron-left" size={20} color={colors.text} />
          <Text style={[styles.backBtnText, { color: colors.text }]}>
            Kitchen
          </Text>
        </Pressable>
        <Text style={[styles.navTitle, { color: colors.text }]}>
          Account & Settings
        </Text>
        <View style={{ width: 82 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Account / Household Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.accountHeroRow}>
            <View
              style={[
                styles.avatarCircle,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              <FifoIcon name="user" size={24} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.kicker, { color: colors.accent }]}>
                ACCOUNT / HOUSEHOLD
              </Text>
              <TextInput
                value={accountDraft}
                onChangeText={setAccountDraft}
                onEndEditing={() => {
                  const trimmed = accountDraft.trim() || 'My Household';
                  setAccountDraft(trimmed);
                  updateSettings({ accountName: trimmed });
                  showFeedback(`Household updated to "${trimmed}"`);
                }}
                placeholder="My Household"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.accountInput,
                  {
                    color: colors.text,
                    backgroundColor: colors.inputBg,
                    borderColor: colors.borderStrong,
                  },
                ]}
              />
              <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
                {items.length} {items.length === 1 ? 'item' : 'items'} tracked
                locally on this device
              </Text>
            </View>
          </View>
        </View>

        {/* Appearance / Theme Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardSectionTitle, { color: colors.text }]}>
            Appearance
          </Text>
          <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
            Choose Light, Dark, or follow your phone's System theme
          </Text>
          <View style={[styles.segmentedRow, { marginTop: 10 }]}>
            {(
              [
                { id: 'light', label: 'Light' },
                { id: 'dark', label: 'Dark' },
                { id: 'system', label: 'System' },
              ] as { id: ThemeMode; label: string }[]
            ).map((opt) => {
              const active = (settings.themeMode ?? 'light') === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    updateSettings({ themeMode: opt.id });
                    showFeedback(`Theme set to ${opt.label}`);
                  }}
                  style={[
                    styles.segmentBtn,
                    {
                      backgroundColor: active
                        ? colors.activePillBg
                        : colors.inputBg,
                      borderColor: active
                        ? colors.activePillBg
                        : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      {
                        color: active
                          ? colors.activePillText
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Expiry Notification Settings Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardSectionTitle, { color: colors.accent }]}>
            Expiry Alerts
          </Text>

          {/* Master Notification Permission Toggle */}
          <View style={styles.settingRowInline}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.settingTitle, { color: colors.text }]}>
                Expiry Notifications
              </Text>
              <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
                Allow phone reminders before food expires
              </Text>
            </View>
            <Switch
              value={settings.notificationsEnabled !== false}
              onValueChange={handleToggleNotifications}
              trackColor={{ false: colors.borderStrong, true: '#A7F3D0' }}
              thumbColor={
                settings.notificationsEnabled !== false
                  ? colors.accent
                  : '#F8FAFC'
              }
            />
          </View>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          {/* Default Lead Time (1, 2, 3 days before) */}
          <View style={styles.settingBlock}>
            <View style={styles.settingLabelCol}>
              <Text style={[styles.settingTitle, { color: colors.text }]}>
                Default Reminder Notice
              </Text>
              <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
                Automatically pre-selected when scanning new items
              </Text>
            </View>
            <View style={styles.segmentedRow}>
              {([1, 2, 3] as ReminderLeadDays[]).map((d) => {
                const active = settings.defaultReminderDays === d;
                return (
                  <Pressable
                    key={d}
                    onPress={() => {
                      updateSettings({ defaultReminderDays: d });
                      showFeedback(`Default reminder set to ${d}d before expiry`);
                    }}
                    style={[
                      styles.segmentBtn,
                      {
                        backgroundColor: active
                          ? colors.activePillBg
                          : colors.inputBg,
                        borderColor: active
                          ? colors.activePillBg
                          : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color: active
                            ? colors.activePillText
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {d} {d === 1 ? 'Day' : 'Days'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          {/* Daily Digest Notification Time */}
          <View style={styles.settingBlock}>
            <View style={styles.settingRowInline}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.settingTitle, { color: colors.text }]}>
                  Daily Summary Digest
                </Text>
                <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
                  Batch expiring items into a single daily reminder
                </Text>
              </View>
              <Switch
                value={settings.dailyDigestEnabled}
                onValueChange={(val) =>
                  updateSettings({ dailyDigestEnabled: val })
                }
                trackColor={{ false: colors.borderStrong, true: '#A7F3D0' }}
                thumbColor={settings.dailyDigestEnabled ? colors.accent : '#F8FAFC'}
              />
            </View>

            {settings.dailyDigestEnabled && (
              <View style={[styles.segmentedRow, { marginTop: 10 }]}>
                {DIGEST_HOUR_OPTIONS.map((opt) => {
                  const active = settings.dailyDigestHour === opt.hour;
                  return (
                    <Pressable
                      key={opt.hour}
                      onPress={() => {
                        updateSettings({ dailyDigestHour: opt.hour });
                        showFeedback(`Daily digest scheduled for ${opt.label}`);
                      }}
                      style={[
                        styles.segmentBtn,
                        {
                          backgroundColor: active
                            ? colors.activePillBg
                            : colors.inputBg,
                          borderColor: active
                            ? colors.activePillBg
                            : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          {
                            color: active
                              ? colors.activePillText
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          {/* Test Notification Action */}
          <Pressable
            onPress={handleTestNotification}
            style={({ pressed }) => [
              styles.testNotifBtn,
              { backgroundColor: colors.accentSoft, borderColor: colors.accent },
              pressed && { opacity: 0.8 },
            ]}
          >
            <FifoIcon name="bell" size={16} color={colors.accent} />
            <Text style={[styles.testNotifText, { color: colors.accentText }]}>
              Send Test Expiry Alert Now
            </Text>
          </Pressable>
        </View>

        {/* Smart Kitchen Rules & Layout Preferences */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.cardSectionTitle, { color: colors.accent }]}>
            Smart Rules & Display
          </Text>

          {/* Opened Cap Rule */}
          <View style={styles.settingBlock}>
            <Text style={[styles.settingTitle, { color: colors.text }]}>
              "Mark as Opened" Shelf-Life
            </Text>
            <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
              When you mark milk, sauces, or packs as opened, cap remaining days to:
            </Text>
            <View style={styles.segmentedRow}>
              {[2, 3, 5].map((days) => {
                const active = settings.openedCapDays === days;
                return (
                  <Pressable
                    key={days}
                    onPress={() => {
                      updateSettings({ openedCapDays: days });
                      showFeedback(`Opened items capped at ${days} days`);
                    }}
                    style={[
                      styles.segmentBtn,
                      {
                        backgroundColor: active
                          ? colors.activePillBg
                          : colors.inputBg,
                        borderColor: active
                          ? colors.activePillBg
                          : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        {
                          color: active
                            ? colors.activePillText
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {days} Days
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          {/* Default View Mode (Tiles vs List) */}
          <View style={styles.settingRowInline}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.settingTitle, { color: colors.text }]}>
                Kitchen Layout Mode
              </Text>
              <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
                Switch between 2-column Tiles and single-column List
              </Text>
            </View>
            <View
              style={[
                styles.miniToggleGroup,
                { backgroundColor: colors.cardAlt },
              ]}
            >
              <Pressable
                onPress={() => setViewMode('tiles')}
                style={[
                  styles.miniToggleBtn,
                  viewMode === 'tiles' && { backgroundColor: colors.card },
                ]}
              >
                <Text
                  style={[
                    styles.miniToggleText,
                    { color: viewMode === 'tiles' ? colors.text : colors.textMuted },
                  ]}
                >
                  Tiles
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setViewMode('list')}
                style={[
                  styles.miniToggleBtn,
                  viewMode === 'list' && { backgroundColor: colors.card },
                ]}
              >
                <Text
                  style={[
                    styles.miniToggleText,
                    { color: viewMode === 'list' ? colors.text : colors.textMuted },
                  ]}
                >
                  List
                </Text>
              </Pressable>
            </View>
          </View>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          {/* OpenFoodFacts Barcode Toggle */}
          <View style={styles.settingRowInline}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.settingTitle, { color: colors.text }]}>
                Barcode Auto-Lookup
              </Text>
              <Text style={[styles.settingDesc, { color: colors.textMuted }]}>
                Auto-fill product name, brand & category via OpenFoodFacts
              </Text>
            </View>
            <Switch
              value={settings.autoBarcodeLookup}
              onValueChange={(val) =>
                updateSettings({ autoBarcodeLookup: val })
              }
              trackColor={{ false: colors.borderStrong, true: '#A7F3D0' }}
              thumbColor={settings.autoBarcodeLookup ? colors.accent : '#F8FAFC'}
            />
          </View>
        </View>

        {/* Replay Onboarding Tour */}
        <Pressable
          onPress={() => router.push('/onboarding')}
          style={({ pressed }) => [
            styles.resetBtn,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              marginBottom: 10,
            },
            pressed && { opacity: 0.75 },
          ]}
        >
          <FifoIcon name="zap" size={14} color={colors.accent} />
          <Text style={[styles.resetBtnText, { color: colors.textSecondary }]}>
            Replay App Tour
          </Text>
        </Pressable>

        {/* Demo Data Reset */}
        <Pressable
          onPress={async () => {
            await resetDemoData();
            showFeedback('Restored sample kitchen inventory!');
          }}
          style={({ pressed }) => [
            styles.resetBtn,
            { backgroundColor: colors.card, borderColor: colors.border },
            pressed && { opacity: 0.75 },
          ]}
        >
          <FifoIcon name="refresh-cw" size={14} color={colors.textMuted} />
          <Text style={[styles.resetBtnText, { color: colors.textMuted }]}>
            Restore Sample Kitchen Items
          </Text>
        </Pressable>

        {/* Wipe All Data to Fresh App State */}
        <Pressable
          onPress={() => {
            if (Platform.OS !== 'web') {
              Haptics.selectionAsync().catch(() => {});
            }
            setShowWipeConfirm(true);
          }}
          style={({ pressed }) => [
            styles.wipeBtn,
            {
              backgroundColor: colors.dangerSoft,
              borderColor: colors.dangerBorder,
            },
            pressed && { opacity: 0.8 },
          ]}
        >
          <FifoIcon name="trash-2" size={15} color={colors.dangerText} />
          <Text style={[styles.wipeBtnText, { color: colors.dangerText }]}>
            Wipe All Kitchen Data
          </Text>
        </Pressable>
      </ScrollView>

      {/* Themed Confirmation Modal for Wiping Data */}
      <Modal
        visible={showWipeConfirm}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => {
          if (!isWiping) setShowWipeConfirm(false);
        }}
      >
        <Pressable
          style={[
            styles.modalBackdrop,
            {
              backgroundColor: isDark
                ? 'rgba(2, 6, 23, 0.76)'
                : 'rgba(15, 23, 42, 0.52)',
            },
          ]}
          onPress={() => {
            if (!isWiping) setShowWipeConfirm(false);
          }}
        >
          <Pressable
            onPress={() => {}}
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.modalIconBadge,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                },
              ]}
            >
              <FifoIcon name="trash-2" size={24} color={colors.dangerText} />
            </View>

            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Wipe All Kitchen Data?
            </Text>
            <Text style={[styles.modalBody, { color: colors.textSecondary }]}>
              This will permanently remove all {items.length}{' '}
              {items.length === 1 ? 'tracked item' : 'tracked items'}, reset your
              Freshness stats to zero, and clear scheduled expiry alerts. Your
              theme and preferences will be kept.
            </Text>

            <View style={styles.modalActions}>
              <Pressable
                disabled={isWiping}
                onPress={() => setShowWipeConfirm(false)}
                style={({ pressed }) => [
                  styles.modalCancelBtn,
                  {
                    backgroundColor: colors.cardAlt,
                    borderColor: colors.borderStrong,
                  },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text
                  style={[
                    styles.modalCancelText,
                    { color: colors.textSecondary },
                  ]}
                >
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                disabled={isWiping}
                onPress={async () => {
                  setIsWiping(true);
                  try {
                    await wipeAllData();
                    if (Platform.OS !== 'web') {
                      Haptics.notificationAsync(
                        Haptics.NotificationFeedbackType.Success
                      ).catch(() => {});
                    }
                    setShowWipeConfirm(false);
                    showFeedback('Kitchen data and stats wiped to a fresh state');
                  } finally {
                    setIsWiping(false);
                  }
                }}
                style={({ pressed }) => [
                  styles.modalConfirmBtn,
                  pressed && { opacity: 0.85 },
                  isWiping && { opacity: 0.65 },
                ]}
              >
                <FifoIcon name="trash-2" size={16} color="#FFFFFF" />
                <Text style={styles.modalConfirmText}>
                  {isWiping ? 'Wiping...' : 'Yes, Wipe Data'}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Bottom Swipe-to-Dismiss Floating Notification */}
      <FloatingToast
        toast={toast}
        bottomOffset={Math.max(insets.bottom, 16)}
        onDismiss={() => {
          if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
          setToast(null);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingBottom: 120,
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
  accountHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatarCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountInput: {
    marginTop: 4,
    marginBottom: 4,
    fontSize: 17,
    fontWeight: '800',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  header: {
    paddingTop: 6,
    paddingBottom: 14,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.6,
    marginTop: 1,
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    marginBottom: 12,
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#047857',
    flex: 1,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  cardSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#059669',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  settingBlock: {
    gap: 8,
  },
  settingLabelCol: {
    gap: 2,
  },
  settingRowInline: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  settingTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  settingDesc: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 17,
  },
  segmentedRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  segmentBtn: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingVertical: 10,
    borderRadius: 13,
    alignItems: 'center',
  },
  segmentBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  segmentText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#475569',
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#F1F5F9',
    marginVertical: 14,
  },
  testNotifBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingVertical: 12,
    borderRadius: 15,
  },
  testNotifText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#047857',
  },
  miniToggleGroup: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 3,
  },
  miniToggleBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  miniToggleBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  miniToggleText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  miniToggleTextActive: {
    color: '#0F172A',
  },
  resetBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#64748B',
  },
  wipeBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  wipeBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    padding: 22,
    borderWidth: 1,
    alignItems: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.18,
    shadowRadius: 24,
    elevation: 16,
  },
  modalIconBadge: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  modalTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
    textAlign: 'center',
    marginBottom: 8,
  },
  modalBody: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    height: 48,
    borderRadius: 15,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    flex: 1.25,
    height: 48,
    borderRadius: 15,
    backgroundColor: '#DC2626',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  modalConfirmText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
