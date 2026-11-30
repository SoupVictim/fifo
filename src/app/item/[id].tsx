import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { FifoIcon } from '../../components/FifoIcon';
import { DayExpiryCircle } from '../../components/DayExpiryCircle';
import { FoodThumbnail } from '../../components/FoodThumbnail';
import { useFifo } from '../../store/FifoContext';
import { FoodCategory, FoodHistoryEntry, ReminderLeadDays } from '../../types/fifo';
import { CATEGORIES } from '../../utils/categories';
import {
  addDaysToIso,
  formatReadableDate,
  getDaysRemaining,
} from '../../utils/dateParser';
import { lookupBarcodeOpenFoodFacts } from '../../utils/openFoodFacts';
import { useFifoTheme } from '../../utils/theme';
import { useSafeCameraPermission } from '../../utils/cameraPermission';
import type { VisionPhotoCameraHandle } from '../../components/VisionPhotoCamera';

const VisionBarcodeCamera =
  Platform.OS !== 'web'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('../../components/VisionBarcodeCamera').VisionBarcodeCamera
    : null;

const VisionPhotoCamera =
  Platform.OS !== 'web'
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('../../components/VisionPhotoCamera').VisionPhotoCamera
    : null;

function formatHistoryTimestamp(iso: string): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${day} • ${time}`;
}

export default function ItemDetailScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useFifoTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const {
    items,
    settings,
    updateItem,
    markItemOpened,
    moveItemToFreezer,
    consumeItem,
    tossExpiredItem,
    resolveMultiItem,
  } = useFifo();

  const item = items.find((i) => i.id === id);

  const [name, setName] = useState(item?.name ?? '');
  const [brand, setBrand] = useState(item?.brand ?? '');
  const [barcode, setBarcode] = useState(item?.barcode ?? '');
  const [photoUri, setPhotoUri] = useState<string | undefined>(item?.photoUri);
  const [quantity, setQuantity] = useState<number>(item?.quantity ?? 1);
  const [category, setCategory] = useState<FoodCategory>(
    item?.category ?? 'Fresh'
  );
  const [expiryDate, setExpiryDate] = useState(item?.expiryDate ?? '');
  const [reminderDays, setReminderDays] = useState<ReminderLeadDays>(
    item?.reminderDaysBefore ?? 2
  );

  // Camera Modals (Re-scan Barcode & Update Photo)
  const permission = useSafeCameraPermission();
  const photoCameraRef = useRef<VisionPhotoCameraHandle | null>(null);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const [showPhotoModal, setShowPhotoModal] = useState(false);
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [lastBarcode, setLastBarcode] = useState<string | null>(null);
  const barcodeModalOpacity = useRef(new Animated.Value(0)).current;
  const barcodeModalScale = useRef(new Animated.Value(0.95)).current;

  // Multi-item Toss / Used Split State
  const [showTossSplit, setShowTossSplit] = useState(false);
  const [tossedCount, setTossedCount] = useState(1);
  const isLeavingRef = useRef(false);

  useEffect(() => {
    if (item) {
      setName(item.name);
      setBrand(item.brand ?? '');
      setBarcode(item.barcode ?? '');
      setPhotoUri(item.photoUri);
      const q = item.quantity ?? 1;
      setQuantity(q);
      setCategory(item.category);
      setExpiryDate(item.expiryDate);
      setReminderDays(item.reminderDaysBefore);
      setTossedCount(q);
    }
  }, [item?.id]);

  if (!item) {
    if (isLeavingRef.current) {
      return <View style={styles.screen} />;
    }
    return (
      <View
        style={[
          styles.screen,
          styles.notFoundWrap,
          { paddingTop: Math.max(insets.top, 14) },
        ]}
      >
        <Text style={styles.notFoundTitle}>Item not found</Text>
        <Pressable
          onPress={() => router.replace('/')}
          style={styles.notFoundBtn}
        >
          <Text style={styles.notFoundBtnText}>Back to My Kitchen</Text>
        </Pressable>
      </View>
    );
  }

  const savedQty = item.quantity ?? 1;
  const daysRemaining = getDaysRemaining(expiryDate);
  const isFrozen = category === 'Frozen';

  const navigateHomeWithToast = (toastTitle: string, toastSub: string) => {
    isLeavingRef.current = true;
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
    router.replace({
      pathname: '/',
      params: { toastTitle, toastSub },
    });
  };

  const adjustExpiryByDays = (delta: number) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setExpiryDate((prev) => addDaysToIso(prev, delta));
  };

  const handleSaveChanges = async () => {
    const cleanName = name.trim() || item.name;
    const cleanQty = Math.max(1, quantity);
    await updateItem(item.id, {
      name: cleanName,
      brand: brand.trim() || undefined,
      barcode: barcode || undefined,
      photoUri,
      quantity: cleanQty,
      category,
      expiryDate,
      reminderDaysBefore: reminderDays,
    });
    const qtyLabel = cleanQty > 1 ? ` (×${cleanQty})` : '';
    navigateHomeWithToast(
      `Updated ${cleanName}${qtyLabel}`,
      `Expires ${formatReadableDate(expiryDate)}`
    );
  };

  const ensureCameraOrOpen = async (onReady: () => void) => {
    if (Platform.OS === 'web' || permission.granted) {
      onReady();
      return;
    }
    if (!permission.canAskAgain) {
      Linking.openSettings().catch(() => {});
      return;
    }
    const ok = await permission.requestPermission().catch(() => false);
    if (ok) {
      onReady();
    }
  };

  const openBarcodeModal = () => {
    ensureCameraOrOpen(() => {
      setLastBarcode(null);
      barcodeModalOpacity.setValue(0);
      barcodeModalScale.setValue(0.95);
      setShowBarcodeModal(true);
      Animated.parallel([
        Animated.timing(barcodeModalOpacity, {
          toValue: 1,
          duration: 130,
          useNativeDriver: true,
        }),
        Animated.timing(barcodeModalScale, {
          toValue: 1,
          duration: 130,
          useNativeDriver: true,
        }),
      ]).start();
    });
  };

  const handleBarcodeScanned = async (data: string) => {
    if (!showBarcodeModal || isLookingUpBarcode || data === lastBarcode) {
      return;
    }
    setLastBarcode(data);
    setBarcode(data);
    setIsLookingUpBarcode(true);
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
    const info = await lookupBarcodeOpenFoodFacts(data);
    setIsLookingUpBarcode(false);
    setShowBarcodeModal(false);

    if (info) {
      setName(info.name);
      if (info.brand) setBrand(info.brand);
      setCategory(info.category);
      if (info.imageUrl) {
        setPhotoUri(info.imageUrl);
      }
    }
  };

  const openPhotoModal = () => {
    ensureCameraOrOpen(() => {
      setShowPhotoModal(true);
    });
  };

  const handleCaptureNewPhoto = async () => {
    if (!photoCameraRef.current) return;
    try {
      const uri = await photoCameraRef.current.takePhotoUri();
      if (uri) {
        setPhotoUri(uri);
        if (Platform.OS !== 'web') {
          Haptics.notificationAsync(
            Haptics.NotificationFeedbackType.Success
          ).catch(() => {});
        }
      }
    } catch {
      // Ignore capture error
    }
    setShowPhotoModal(false);
  };

  const handleMarkOpened = async () => {
    await markItemOpened(item.id);
    navigateHomeWithToast(
      `Marked ${item.name} Opened`,
      `Capped to ${settings.openedCapDays} days freshness`
    );
  };

  const handleFreeze = async () => {
    await moveItemToFreezer(item.id);
    navigateHomeWithToast(
      `Moved ${item.name} to Freezer`,
      'Extended freshness by +90 days'
    );
  };

  const handleUseOne = async () => {
    if (savedQty <= 1) {
      isLeavingRef.current = true;
      await consumeItem(item.id, 1);
      navigateHomeWithToast(`Used ${item.name}`, 'Removed from My Kitchen');
    } else {
      isLeavingRef.current = true;
      await consumeItem(item.id, 1);
      const left = savedQty - 1;
      navigateHomeWithToast(
        `Used 1 ${item.name}`,
        `${left} remaining in My Kitchen`
      );
    }
  };

  const handleUseAll = async () => {
    isLeavingRef.current = true;
    await consumeItem(item.id, savedQty);
    navigateHomeWithToast(
      `Used all ${savedQty} × ${item.name}`,
      'Saved from waste!'
    );
  };

  const handleTossPress = async () => {
    if (savedQty <= 1) {
      isLeavingRef.current = true;
      await tossExpiredItem(item.id);
      navigateHomeWithToast(`Tossed ${item.name}`, 'Logged to Freshness stats');
      return;
    }
    setTossedCount(savedQty);
    setShowTossSplit((prev) => !prev);
  };

  const handleConfirmMultiToss = async () => {
    isLeavingRef.current = true;
    const safeTossed = Math.max(1, Math.min(savedQty, tossedCount));
    const safeUsed = savedQty - safeTossed;
    await resolveMultiItem(item.id, safeUsed, safeTossed);
    if (safeUsed > 0) {
      navigateHomeWithToast(
        `Updated ${item.name}`,
        `${safeUsed} used • ${safeTossed} tossed`
      );
    } else {
      navigateHomeWithToast(
        `Tossed ${safeTossed} × ${item.name}`,
        'Logged to Freshness stats'
      );
    }
  };

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 10) },
      ]}
    >
      {/* Top Bar */}
      <View style={styles.topHeader}>
        <Pressable
          onPress={() => router.back()}
          style={({ pressed }) => [
            styles.backBtn,
            { backgroundColor: colors.card, borderColor: colors.borderStrong },
            pressed && styles.pressed,
          ]}
          accessibilityLabel="Go back"
        >
          <FifoIcon name="chevron-left" size={20} color={colors.text} />
          <Text style={[styles.backBtnText, { color: colors.text }]}>
            Kitchen
          </Text>
        </Pressable>

        <Text style={[styles.headerTitle, { color: colors.text }]}>
          Item Details
        </Text>

        <View style={{ width: 78 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, 24) + 20 },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Hero Card: Thumbnail + Name + Expiry Circle + Barcode/Photo Tools */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <View style={styles.heroRow}>
            <FoodThumbnail
              photoUri={photoUri}
              category={category}
              variant="large"
            />
            <View style={{ flex: 1 }}>
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                FOOD ITEM NAME
              </Text>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Item name"
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.nameInput,
                  {
                    color: colors.text,
                    backgroundColor: colors.inputBg,
                    borderColor: colors.borderStrong,
                  },
                ]}
              />
              {brand ? (
                <Text style={[styles.brandText, { color: colors.textMuted }]}>
                  {brand}
                </Text>
              ) : null}
            </View>
            <DayExpiryCircle
              daysRemaining={daysRemaining}
              isFrozen={isFrozen}
              size={60}
              strokeWidth={5}
              elevated
            />
          </View>

          <View style={styles.mediaActionRow}>
            <Pressable
              onPress={openBarcodeModal}
              style={({ pressed }) => [
                styles.mediaActionBtn,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accent,
                },
                pressed && styles.pressed,
              ]}
            >
              <FifoIcon name="barcode" size={16} color={colors.accent} />
              <Text
                style={[styles.mediaActionText, { color: colors.accentText }]}
              >
                Rescan Barcode
              </Text>
            </Pressable>

            <Pressable
              onPress={openPhotoModal}
              style={({ pressed }) => [
                styles.mediaActionBtn,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accent,
                },
                pressed && styles.pressed,
              ]}
            >
              <FifoIcon name="camera" size={16} color={colors.accent} />
              <Text
                style={[styles.mediaActionText, { color: colors.accentText }]}
              >
                {photoUri ? 'Update Photo' : 'Add Photo'}
              </Text>
            </Pressable>

            {photoUri && (
              <Pressable
                onPress={() => setPhotoUri(undefined)}
                style={({ pressed }) => [
                  styles.mediaClearBtn,
                  {
                    backgroundColor: colors.cardAlt,
                    borderColor: colors.borderStrong,
                  },
                  pressed && styles.pressed,
                ]}
                accessibilityLabel="Remove photo"
              >
                <FifoIcon name="x" size={15} color={colors.textMuted} />
              </Pressable>
            )}
          </View>

          {/* Quantity Stepper */}
          <View style={[styles.qtyRow, { borderTopColor: colors.divider }]}>
            <View>
              <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                QUANTITY
              </Text>
              <Text style={[styles.qtyHint, { color: colors.textMuted }]}>
                {quantity > 1
                  ? `${quantity} items in this pack`
                  : 'Single item'}
              </Text>
            </View>
            <View style={styles.qtyStepper}>
              <Pressable
                onPress={() => setQuantity((q) => Math.max(1, q - 1))}
                style={({ pressed }) => [
                  styles.qtyStepBtn,
                  {
                    backgroundColor: colors.cardAlt,
                    borderColor: colors.borderStrong,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.qtyStepBtnText, { color: colors.text }]}>
                  −
                </Text>
              </Pressable>
              <Text style={[styles.qtyValueText, { color: colors.text }]}>
                {quantity}
              </Text>
              <Pressable
                onPress={() => setQuantity((q) => q + 1)}
                style={({ pressed }) => [
                  styles.qtyStepBtn,
                  {
                    backgroundColor: colors.cardAlt,
                    borderColor: colors.borderStrong,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.qtyStepBtnText, { color: colors.text }]}>
                  +
                </Text>
              </Pressable>
            </View>
          </View>
        </View>

        {/* Expiry Date Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            EXPIRY / BEST BEFORE DATE
          </Text>
          <Text style={[styles.expiryDateBig, { color: colors.text }]}>
            {formatReadableDate(expiryDate)}
          </Text>
          <Text style={[styles.expirySub, { color: colors.accent }]}>
            {daysRemaining === 0
              ? 'Expires Today!'
              : daysRemaining < 0
              ? `Expired ${Math.abs(daysRemaining)} days ago`
              : `Expires in ${daysRemaining} ${
                  daysRemaining === 1 ? 'day' : 'days'
                }`}
          </Text>

          <View style={styles.quickDaysRow}>
            {[
              { label: '-1d', delta: -1 },
              { label: '+1d', delta: 1 },
              { label: '+3d', delta: 3 },
              { label: '+1w', delta: 7 },
              { label: '+1m', delta: 30 },
            ].map((step) => (
              <Pressable
                key={step.label}
                onPress={() => adjustExpiryByDays(step.delta)}
                style={({ pressed }) => [
                  styles.dayStepPill,
                  {
                    backgroundColor: colors.cardAlt,
                    borderColor: colors.borderStrong,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Text style={[styles.dayStepText, { color: colors.text }]}>
                  {step.label}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Category & Reminder Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            STORAGE CATEGORY
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScroll}
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <Pressable
                  key={cat.id}
                  onPress={() => setCategory(cat.id)}
                  style={[
                    styles.catPill,
                    {
                      backgroundColor: active
                        ? colors.activePillBg
                        : colors.inputBg,
                      borderColor: active
                        ? colors.activePillBg
                        : colors.borderStrong,
                    },
                  ]}
                >
                  <Text style={styles.catEmoji}>{cat.emoji}</Text>
                  <Text
                    style={[
                      styles.catPillText,
                      {
                        color: active
                          ? colors.activePillText
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {cat.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <View style={[styles.divider, { backgroundColor: colors.divider }]} />

          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            NOTIFY ME BEFORE EXPIRY
          </Text>
          <View style={styles.leadRow}>
            {([1, 2, 3] as ReminderLeadDays[]).map((d) => {
              const active = reminderDays === d;
              return (
                <Pressable
                  key={d}
                  onPress={() => setReminderDays(d)}
                  style={[
                    styles.leadBtn,
                    {
                      backgroundColor: active
                        ? colors.activePillBg
                        : colors.inputBg,
                      borderColor: active
                        ? colors.activePillBg
                        : colors.borderStrong,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.leadBtnText,
                      {
                        color: active
                          ? colors.activePillText
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    {d} {d === 1 ? 'Day Before' : 'Days Before'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            onPress={handleSaveChanges}
            style={({ pressed }) => [
              styles.saveBtn,
              pressed && styles.pressed,
            ]}
          >
            <FifoIcon name="check" size={19} color="#FFFFFF" strokeWidth={2.5} />
            <Text style={styles.saveBtnText}>Save Changes</Text>
          </Pressable>
        </View>

        {/* Quick Actions Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            QUICK ACTIONS
          </Text>

          <View style={styles.actionsStack}>
            {/* Row 1: Use actions */}
            <View style={styles.actionsRow}>
              {savedQty > 1 ? (
                <>
                  <Pressable
                    onPress={handleUseOne}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.accentSoft,
                        borderColor: colors.accent,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <FifoIcon name="check" size={17} color={colors.accentText} />
                    <Text
                      style={[
                        styles.actionTextGreen,
                        { color: colors.accentText },
                      ]}
                    >
                      Use 1
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={handleUseAll}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.accentSoft,
                        borderColor: colors.accent,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <FifoIcon
                      name="check-circle"
                      size={17}
                      color={colors.accentText}
                    />
                    <Text
                      style={[
                        styles.actionTextGreen,
                        { color: colors.accentText },
                      ]}
                    >
                      Use All ({savedQty})
                    </Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  onPress={handleUseOne}
                  style={({ pressed }) => [
                    styles.actionBtn,
                    {
                      backgroundColor: colors.accentSoft,
                      borderColor: colors.accent,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <FifoIcon name="check" size={17} color={colors.accentText} />
                  <Text
                    style={[
                      styles.actionTextGreen,
                      { color: colors.accentText },
                    ]}
                  >
                    Mark Used
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Row 2: Opened / Freeze */}
            {(!item.isOpened || !isFrozen) && (
              <View style={styles.actionsRow}>
                {!item.isOpened && (
                  <Pressable
                    onPress={handleMarkOpened}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.warningSoft,
                        borderColor: colors.warningBorder,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <FifoIcon
                      name="unlock"
                      size={17}
                      color={colors.warningText}
                    />
                    <Text
                      style={[
                        styles.actionTextAmber,
                        { color: colors.warningText },
                      ]}
                    >
                      Opened ({settings.openedCapDays}d)
                    </Text>
                  </Pressable>
                )}

                {!isFrozen && (
                  <Pressable
                    onPress={handleFreeze}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: colors.infoSoft,
                        borderColor: colors.infoBorder,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <FifoIcon name="wind" size={17} color={colors.infoText} />
                    <Text
                      style={[
                        styles.actionTextBlue,
                        { color: colors.infoText },
                      ]}
                    >
                      Freeze (+90d)
                    </Text>
                  </Pressable>
                )}
              </View>
            )}

            {/* Row 3: Toss */}
            <Pressable
              onPress={handleTossPress}
              style={({ pressed }) => [
                styles.actionBtn,
                styles.actionBtnFull,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                },
                pressed && styles.pressed,
              ]}
            >
              <FifoIcon name="trash-2" size={17} color={colors.dangerText} />
              <Text style={[styles.actionTextRed, { color: colors.dangerText }]}>
                {savedQty > 1 ? 'Toss / Split Pack' : 'Toss Item'}
              </Text>
            </Pressable>
          </View>

          {/* Multi-item Used vs Tossed Split Panel */}
          {showTossSplit && savedQty > 1 && (
            <View
              style={[
                styles.tossSplitBox,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                },
              ]}
            >
              <Text
                style={[styles.tossSplitTitle, { color: colors.dangerText }]}
              >
                Out of {savedQty} remaining, how many were tossed?
              </Text>
              <Text style={[styles.tossSplitSub, { color: colors.dangerText }]}>
                Used: {savedQty - tossedCount} • Tossed: {tossedCount}
              </Text>

              <View style={styles.tossStepperRow}>
                <Pressable
                  onPress={() => setTossedCount((c) => Math.max(1, c - 1))}
                  style={[
                    styles.qtyStepBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.dangerBorder,
                    },
                  ]}
                >
                  <Text style={[styles.qtyStepBtnText, { color: colors.text }]}>
                    −
                  </Text>
                </Pressable>
                <Text
                  style={[styles.tossCountValue, { color: colors.dangerText }]}
                >
                  {tossedCount} tossed
                </Text>
                <Pressable
                  onPress={() =>
                    setTossedCount((c) => Math.min(savedQty, c + 1))
                  }
                  style={[
                    styles.qtyStepBtn,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.dangerBorder,
                    },
                  ]}
                >
                  <Text style={[styles.qtyStepBtnText, { color: colors.text }]}>
                    +
                  </Text>
                </Pressable>
              </View>

              <Pressable
                onPress={handleConfirmMultiToss}
                style={({ pressed }) => [
                  styles.confirmTossBtn,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.confirmTossBtnText}>
                  Confirm ({savedQty - tossedCount} used, {tossedCount} tossed)
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Vertical Activity History Card */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
            UPDATE HISTORY
          </Text>
          <View style={styles.historyList}>
            {(
              item.history && item.history.length > 0
                ? item.history
                : ([
                    {
                      id: 'initial',
                      timestamp: item.createdAt,
                      action: 'Added to Kitchen',
                      details: `${item.category} • Exp ${formatReadableDate(item.expiryDate)}`,
                    },
                  ] as FoodHistoryEntry[])
            ).map((entry, idx, arr) => {
              const isLast = idx === arr.length - 1;
              return (
                <View key={entry.id} style={styles.historyRow}>
                  <View style={styles.historyRail}>
                    <View
                      style={[
                        styles.historyDot,
                        { backgroundColor: colors.borderStrong },
                        idx === 0 && { backgroundColor: colors.accent },
                      ]}
                    />
                    {!isLast && (
                      <View
                        style={[
                          styles.historyLine,
                          { backgroundColor: colors.border },
                        ]}
                      />
                    )}
                  </View>
                  <View
                    style={[
                      styles.historyContent,
                      !isLast && { paddingBottom: 14 },
                    ]}
                  >
                    <View style={styles.historyTopLine}>
                      <Text
                        style={[styles.historyAction, { color: colors.text }]}
                      >
                        {entry.action}
                      </Text>
                      <Text
                        style={[
                          styles.historyTime,
                          { color: colors.textMuted },
                        ]}
                      >
                        {formatHistoryTimestamp(entry.timestamp)}
                      </Text>
                    </View>
                    {entry.details ? (
                      <Text
                        style={[
                          styles.historyDetails,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {entry.details}
                      </Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      {/* Rescan Barcode Modal */}
      <Modal
        visible={showBarcodeModal}
        animationType="none"
        transparent
        onRequestClose={() => setShowBarcodeModal(false)}
      >
        <Animated.View
          style={[styles.cameraModalBackdrop, { opacity: barcodeModalOpacity }]}
        >
          <Animated.View
            style={[
              styles.cameraModalCard,
              {
                backgroundColor: colors.card,
                transform: [{ scale: barcodeModalScale }],
              },
            ]}
          >
            <View style={styles.cameraModalHeader}>
              <View style={styles.modalTitleRow}>
                <FifoIcon name="barcode" size={20} color={colors.accent} />
                <Text style={[styles.cameraModalTitle, { color: colors.text }]}>
                  Rescan Barcode
                </Text>
              </View>
              <Pressable
                onPress={() => setShowBarcodeModal(false)}
                style={[
                  styles.modalCloseBtn,
                  { backgroundColor: colors.cardAlt },
                ]}
              >
                <FifoIcon name="x" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.modalCameraBox}>
              {permission.granted && VisionBarcodeCamera ? (
                <>
                  <VisionBarcodeCamera
                    isActive={showBarcodeModal}
                    onBarcodeScanned={handleBarcodeScanned}
                  />
                  <View style={styles.modalReticleOverlay} pointerEvents="none">
                    <View style={styles.modalReticle}>
                      {isLookingUpBarcode ? (
                        <View style={styles.lookupPill}>
                          <ActivityIndicator size="small" color="#FFFFFF" />
                          <Text style={styles.lookupPillText}>
                            Looking up product...
                          </Text>
                        </View>
                      ) : (
                        <Text style={styles.modalHintText}>
                          Point camera at product barcode
                        </Text>
                      )}
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.modalFallback}>
                  <Text style={styles.modalHintText}>
                    Camera permission required
                  </Text>
                </View>
              )}
            </View>

            <Pressable
              onPress={() => setShowBarcodeModal(false)}
              style={[
                styles.modalCancelBtn,
                { backgroundColor: colors.cardAlt },
              ]}
            >
              <Text
                style={[styles.modalCancelText, { color: colors.textSecondary }]}
              >
                Cancel
              </Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </Modal>

      {/* Update Item Photo Modal */}
      <Modal
        visible={showPhotoModal}
        animationType="none"
        transparent
        onRequestClose={() => setShowPhotoModal(false)}
      >
        <View style={styles.cameraModalBackdrop}>
          <View
            style={[styles.cameraModalCard, { backgroundColor: colors.card }]}
          >
            <View style={styles.cameraModalHeader}>
              <View style={styles.modalTitleRow}>
                <FifoIcon name="camera" size={20} color={colors.accent} />
                <Text style={[styles.cameraModalTitle, { color: colors.text }]}>
                  Update Photo
                </Text>
              </View>
              <Pressable
                onPress={() => setShowPhotoModal(false)}
                style={[
                  styles.modalCloseBtn,
                  { backgroundColor: colors.cardAlt },
                ]}
              >
                <FifoIcon name="x" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.modalCameraBox}>
              {permission.granted && VisionPhotoCamera ? (
                <VisionPhotoCamera
                  ref={photoCameraRef}
                  isActive={showPhotoModal}
                />
              ) : (
                <View style={styles.modalFallback}>
                  <Text style={styles.modalHintText}>
                    Camera permission required
                  </Text>
                </View>
              )}
            </View>

            <View style={styles.photoModalActions}>
              <Pressable
                onPress={() => setShowPhotoModal(false)}
                style={[
                  styles.modalCancelBtn,
                  { flex: 1, backgroundColor: colors.cardAlt },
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
                onPress={handleCaptureNewPhoto}
                style={[styles.modalCaptureBtn, { flex: 1.5 }]}
              >
                <FifoIcon name="camera" size={18} color="#FFFFFF" />
                <Text style={styles.modalCaptureText}>Take Photo</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  notFoundWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 14,
  },
  notFoundTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  notFoundBtn: {
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
  },
  notFoundBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  backBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  scrollContent: {
    paddingHorizontal: 16,
    gap: 12,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#475569',
    letterSpacing: 0.6,
  },
  nameInput: {
    marginTop: 4,
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  brandText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 4,
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  qtyHint: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 2,
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  qtyStepBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyStepBtnText: {
    fontSize: 20,
    fontWeight: '800',
    color: '#0F172A',
  },
  qtyValueText: {
    fontSize: 19,
    fontWeight: '900',
    color: '#0F172A',
    minWidth: 26,
    textAlign: 'center',
  },
  expiryDateBig: {
    fontSize: 24,
    fontWeight: '900',
    color: '#0F172A',
    marginTop: 4,
  },
  expirySub: {
    fontSize: 14,
    fontWeight: '700',
    color: '#059669',
    marginTop: 2,
    marginBottom: 12,
  },
  quickDaysRow: {
    flexDirection: 'row',
    gap: 7,
  },
  dayStepPill: {
    flex: 1,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayStepText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  categoryScroll: {
    gap: 8,
    paddingTop: 8,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 13,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  catPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  catEmoji: {
    fontSize: 15,
  },
  catPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#1E293B',
  },
  catPillTextActive: {
    color: '#FFFFFF',
  },
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 14,
  },
  leadRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    marginBottom: 16,
  },
  leadBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leadBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  leadBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  leadBtnTextActive: {
    color: '#FFFFFF',
  },
  saveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    height: 52,
    borderRadius: 16,
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  actionsStack: {
    gap: 8,
    marginTop: 10,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  actionBtnFull: {
    flex: 0,
    width: '100%',
  },
  actionBtnGreen: {
    backgroundColor: '#ECFDF5',
    borderColor: '#A7F3D0',
  },
  actionTextGreen: {
    fontSize: 14,
    fontWeight: '800',
    color: '#065F46',
  },
  actionBtnAmber: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FDE68A',
  },
  actionTextAmber: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
  },
  actionBtnBlue: {
    backgroundColor: '#F0F9FF',
    borderColor: '#BAE6FD',
  },
  actionTextBlue: {
    fontSize: 14,
    fontWeight: '800',
    color: '#075985',
  },
  actionBtnRed: {
    backgroundColor: '#FEF2F2',
    borderColor: '#FECACA',
  },
  actionTextRed: {
    fontSize: 14,
    fontWeight: '800',
    color: '#991B1B',
  },
  tossSplitBox: {
    marginTop: 14,
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    gap: 10,
  },
  tossSplitTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#991B1B',
  },
  tossSplitSub: {
    fontSize: 13,
    fontWeight: '700',
    color: '#7F1D1D',
  },
  tossStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  tossCountValue: {
    fontSize: 17,
    fontWeight: '900',
    color: '#991B1B',
    minWidth: 92,
    textAlign: 'center',
  },
  confirmTossBtn: {
    backgroundColor: '#DC2626',
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTossBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  mediaActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },
  mediaActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  mediaActionText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#065F46',
  },
  mediaClearBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyList: {
    marginTop: 12,
  },
  historyRow: {
    flexDirection: 'row',
    gap: 12,
  },
  historyRail: {
    width: 14,
    alignItems: 'center',
  },
  historyDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
    marginTop: 4,
  },
  historyDotLatest: {
    backgroundColor: '#10B981',
  },
  historyLine: {
    flex: 1,
    width: 2,
    backgroundColor: '#E2E8F0',
    marginTop: 4,
  },
  historyContent: {
    flex: 1,
  },
  historyTopLine: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  historyAction: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0F172A',
  },
  historyTime: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  historyDetails: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
    marginTop: 2,
  },
  cameraModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 18,
  },
  cameraModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 16,
    gap: 14,
  },
  cameraModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  modalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  cameraModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalCloseBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCameraBox: {
    height: 290,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  modalReticleOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalReticle: {
    width: '90%',
    height: 110,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: '#10B981',
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  lookupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(5, 150, 105, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  lookupPillText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  modalHintText: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  modalFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCancelBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
  },
  photoModalActions: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCaptureBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#059669',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  modalCaptureText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  pressed: {
    opacity: 0.85,
    transform: [{ scale: 0.98 }],
  },
});
