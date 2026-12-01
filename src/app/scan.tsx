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
  useWindowDimensions,
} from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { FifoIcon } from '../components/FifoIcon';
import { useFifo } from '../store/FifoContext';
import { FoodCategory, ReminderLeadDays } from '../types/fifo';
import { CATEGORIES } from '../utils/categories';
import {
  addDaysToIso,
  formatReadableDate,
  getDaysRemaining,
  getTodayIso,
  parseExpiryDateFromText,
} from '../utils/dateParser';
import { recognizeExpiryFromImage } from '../utils/ocrService';
import { lookupBarcodeOpenFoodFacts } from '../utils/openFoodFacts';
import { DayExpiryCircle } from '../components/DayExpiryCircle';
import { FoodThumbnail } from '../components/FoodThumbnail';
import { useFifoTheme } from '../utils/theme';
import { useSafeCameraPermission } from '../utils/cameraPermission';
import type { VisionExpiryCameraHandle } from '../components/VisionExpiryCamera';

const useVisionCamera =
  Platform.OS !== 'web' &&
  Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

const VisionExpiryCamera = useVisionCamera
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../components/VisionExpiryCamera').VisionExpiryCamera
  : null;

const VisionBarcodeCamera = useVisionCamera
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../components/VisionBarcodeCamera').VisionBarcodeCamera
  : null;

const ZOOM_PRESETS = [
  { label: '1x', value: 0 },
  { label: '2x 🔍', value: 0.22 },
  { label: '3x 🔍', value: 0.45 },
];

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const isFocused = pathname === '/scan';
  const { colors } = useFifoTheme();
  const { height: windowHeight } = useWindowDimensions();
  const { settings, addItem } = useFifo();
  const permission = useSafeCameraPermission();
  const visionRef = useRef<VisionExpiryCameraHandle | null>(null);

  // Step Navigation (1 = Scan Expiry Camera, 2 = Confirm & Save)
  const [currentStep, setCurrentStep] = useState<1 | 2>(1);
  const autoRequestedRef = useRef(false);
  const isAutoCapturingRef = useRef(false);
  const lastVoteRef = useRef<{ isoDate: string; count: number; ts: number }>({
    isoDate: '',
    count: 0,
    ts: 0,
  });
  const [autoScanEnabled, setAutoScanEnabled] = useState(true);
  const [showBarcodeModal, setShowBarcodeModal] = useState(false);
  const barcodeModalOpacity = useRef(new Animated.Value(0)).current;
  const barcodeModalScale = useRef(new Animated.Value(0.95)).current;

  const openBarcodeModal = () => {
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
  };

  const closeBarcodeModal = () => {
    setShowBarcodeModal(false);
  };

  // Animated Tick on Successful Date Recognition
  const [showSuccessTick, setShowSuccessTick] = useState(false);
  const tickScale = useRef(new Animated.Value(0)).current;

  // Camera Hardware Controls (Zoom, Autofocus, Torch)
  const [torchEnabled, setTorchEnabled] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(0);
  const [isRefocusing, setIsRefocusing] = useState(false);

  // Scan Status & Visual Confirmation State
  const [isScanningOcr, setIsScanningOcr] = useState(false);
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [lastBarcode, setLastBarcode] = useState<string | null>(null);
  const [dateWasScanned, setDateWasScanned] = useState(false);
  const [barcodeWasScanned, setBarcodeWasScanned] = useState(false);
  const [visualAlertBanner, setVisualAlertBanner] = useState<{
    type: 'success' | 'warning';
    title: string;
    subtitle: string;
  } | null>(null);

  // Form State
  const [itemName, setItemName] = useState('');
  const [itemBrand, setItemBrand] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [category, setCategory] = useState<FoodCategory>('Fresh');
  const [expiryDate, setExpiryDate] = useState<string>(() =>
    addDaysToIso(getTodayIso(), 3)
  );
  const [reminderDays, setReminderDays] = useState<ReminderLeadDays>(
    settings.defaultReminderDays
  );
  const [photoUri, setPhotoUri] = useState<string | undefined>(undefined);
  const [statusMessage, setStatusMessage] = useState<string>(
    'Auto-scanning expiry date in green box...'
  );

  useEffect(() => {
    setReminderDays(settings.defaultReminderDays);
  }, [settings.defaultReminderDays]);

  useEffect(() => {
    if (currentStep === 1 && !showSuccessTick) {
      isAutoCapturingRef.current = false;
      lastVoteRef.current = { isoDate: '', count: 0, ts: 0 };
    }
  }, [currentStep, showSuccessTick]);

  const handleLiveVisionText = (text: string) => {
    if (
      !isFocused ||
      currentStep !== 1 ||
      !autoScanEnabled ||
      showSuccessTick ||
      showBarcodeModal ||
      isAutoCapturingRef.current
    ) {
      return;
    }
    const parsed = parseExpiryDateFromText(text);
    if (!parsed) return;

    const now = Date.now();
    const prev = lastVoteRef.current;
    const isSameRecent =
      prev.isoDate === parsed.isoDate && now - prev.ts < 2500;
    const nextCount = isSameRecent ? prev.count + 1 : 1;
    lastVoteRef.current = { isoDate: parsed.isoDate, count: nextCount, ts: now };

    // Lock immediately on high-confidence keyword matches, or after 2 agreeing frames
    if (parsed.confidence === 'high' || nextCount >= 2) {
      isAutoCapturingRef.current = true;
      playDateSuccessAndAdvance(parsed.isoDate, parsed.matchedText);
    }
  };

  // Auto-request camera permission once when opening the Scan screen
  useEffect(() => {
    if (
      Platform.OS !== 'web' &&
      permission.isLoaded &&
      !permission.granted &&
      permission.canAskAgain &&
      !autoRequestedRef.current
    ) {
      autoRequestedRef.current = true;
      permission.requestPermission().catch(() => {});
    }
  }, [permission.isLoaded, permission.granted, permission.canAskAgain, permission.requestPermission]);

  const handleEnableCameraPress = async () => {
    if (!permission.canAskAgain) {
      Linking.openSettings().catch(() => {});
      return;
    }
    await permission.requestPermission().catch(() => {});
  };

  const triggerStrongConfirmFeedback = (
    title: string,
    subtitle: string,
    type: 'success' | 'warning' = 'success'
  ) => {
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(
        type === 'success'
          ? Haptics.NotificationFeedbackType.Success
          : Haptics.NotificationFeedbackType.Warning
      ).catch(() => {});
    }
    setVisualAlertBanner({ type, title, subtitle });
    setTimeout(() => {
      setVisualAlertBanner((prev) =>
        prev?.title === title ? null : prev
      );
    }, 3200);
  };

  const handleTapToRefocus = () => {
    if (!permission.granted || Platform.OS === 'web') return;
    Haptics.selectionAsync().catch(() => {});
    setIsRefocusing(true);
    if (VisionExpiryCamera && visionRef.current) {
      visionRef.current.refocusCenter();
    }
    setTimeout(() => setIsRefocusing(false), 450);
  };

  const handleSelectZoom = (val: number) => {
    setZoomLevel(val);
    handleTapToRefocus();
  };

  const playDateSuccessAndAdvance = (iso: string, matchedLabel?: string) => {
    setExpiryDate(iso);
    setDateWasScanned(true);
    const formatted = formatReadableDate(iso);
    setStatusMessage(`✓ Expiry Date Found: ${formatted}`);
    triggerStrongConfirmFeedback(
      'EXPIRY DATE RECOGNISED',
      matchedLabel ? `${formatted} (${matchedLabel})` : formatted,
      'success'
    );
    setShowSuccessTick(true);
    tickScale.setValue(0.2);
    Animated.spring(tickScale, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: true,
    }).start();

    setTimeout(() => {
      setShowSuccessTick(false);
      tickScale.setValue(0);
      setCurrentStep(2);
    }, 950);
  };

  const handleScanExpiryDateFromCamera = async () => {
    if (isScanningOcr || showSuccessTick) return;

    // Web / no-camera fallback simulation so desktop testing works
    if (!permission.granted || Platform.OS === 'web' || !visionRef.current) {
      const simulatedDate = addDaysToIso(getTodayIso(), 4);
      playDateSuccessAndAdvance(simulatedDate);
      return;
    }

    try {
      setIsScanningOcr(true);
      setStatusMessage('Reading expiry date from label...');

      const uri = await visionRef.current.takePhotoUri();
      if (!uri) {
        setIsScanningOcr(false);
        setStatusMessage('Could not capture frame — try again');
        return;
      }
      const result = await recognizeExpiryFromImage({ uri });
      setIsScanningOcr(false);
      if (result.parsed) {
        playDateSuccessAndAdvance(
          result.parsed.isoDate,
          result.parsed.matchedText
        );
      } else {
        setStatusMessage('No date detected — try 2x 🔍 Zoom or Skip');
        triggerStrongConfirmFeedback(
          'COULD NOT READ DATE',
          'Center date in green box, try 2x 🔍 Zoom, or Skip',
          'warning'
        );
      }
    } catch {
      setIsScanningOcr(false);
      setStatusMessage('Hold steady over the expiry date and try again');
    }
  };

  const handleSnapThumbnailPhoto = async () => {
    if (!permission.granted || !visionRef.current) return;
    try {
      const uri = await visionRef.current.takePhotoUri();
      if (uri) {
        setPhotoUri(uri);
        setStatusMessage('✓ Item photo saved');
        triggerStrongConfirmFeedback(
          'PHOTO SAVED',
          'Added item thumbnail photo',
          'success'
        );
      }
    } catch {
      setStatusMessage('Could not capture photo');
    }
  };

  const handleBarcodeScanned = async (data: string) => {
    if (
      !showBarcodeModal ||
      isLookingUpBarcode ||
      data === lastBarcode
    ) {
      return;
    }
    setLastBarcode(data);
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
      setItemName(info.name);
      if (info.brand) setItemBrand(info.brand);
      setCategory(info.category);
      setBarcodeWasScanned(true);
      if (info.imageUrl && !photoUri) {
        setPhotoUri(info.imageUrl);
      }
    } else {
      setBarcodeWasScanned(true);
    }
  };

  const adjustExpiryByDays = (delta: number) => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    setDateWasScanned(true);
    setExpiryDate((prev) => addDaysToIso(prev, delta));
  };

  const handleSaveItem = async () => {
    const finalName = itemName.trim() || `${category} Item`;
    await addItem({
      name: finalName,
      brand: itemBrand.trim() || undefined,
      barcode: lastBarcode || undefined,
      category,
      quantity,
      expiryDate,
      reminderDaysBefore: reminderDays,
      photoUri,
    });
    if (Platform.OS !== 'web') {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
        () => {}
      );
    }
    router.replace({
      pathname: '/',
      params: {
        addedName: finalName,
        addedDays: String(getDaysRemaining(expiryDate)),
      },
    });
  };

  const daysRemaining = getDaysRemaining(expiryDate);
  const cameraGranted = permission?.granted;
  const isSuccessFlash = visualAlertBanner?.type === 'success';
  const nameSectionComplete = barcodeWasScanned || itemName.trim().length > 0;
  const cameraContainerHeight = Math.max(460, Math.round(windowHeight * 0.56));

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 10) },
      ]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          currentStep === 2 && styles.scrollContentStep2,
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top Bar */}
        <View style={styles.topHeader}>
          <Text style={[styles.title, { color: colors.text }]}>
            {currentStep === 1 ? 'Scan Food Item' : 'Confirm & Save'}
          </Text>
          <Pressable
            onPress={() => router.back()}
            style={[
              styles.closeBtn,
              { backgroundColor: colors.card, borderColor: colors.borderStrong },
            ]}
            accessibilityLabel="Close scanner"
          >
            <FifoIcon name="x" size={20} color={colors.text} />
          </Pressable>
        </View>

        {/* 2-Step Progress Indicator */}
        <View
          style={[
            styles.stepperBar,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <Pressable
            onPress={() => setCurrentStep(1)}
            style={[
              styles.stepTab,
              currentStep === 1 && { backgroundColor: colors.accentSoft },
            ]}
          >
            <View
              style={[
                styles.stepBadge,
                { backgroundColor: colors.cardAlt },
                currentStep === 1 && { backgroundColor: colors.accent },
              ]}
            >
              <Text
                style={[
                  styles.stepBadgeText,
                  { color: colors.textMuted },
                  currentStep === 1 && styles.stepBadgeTextActive,
                ]}
              >
                1
              </Text>
            </View>
            <Text
              style={[
                styles.stepTabLabel,
                { color: colors.textMuted },
                currentStep === 1 && {
                  color: colors.accentText,
                  fontWeight: '800',
                },
              ]}
            >
              Scan Label
            </Text>
          </Pressable>

          <View
            style={[styles.stepConnector, { backgroundColor: colors.border }]}
          />

          <Pressable
            onPress={() => setCurrentStep(2)}
            style={[
              styles.stepTab,
              currentStep === 2 && { backgroundColor: colors.accentSoft },
            ]}
          >
            <View
              style={[
                styles.stepBadge,
                { backgroundColor: colors.cardAlt },
                currentStep === 2 && { backgroundColor: colors.accent },
              ]}
            >
              <Text
                style={[
                  styles.stepBadgeText,
                  { color: colors.textMuted },
                  currentStep === 2 && styles.stepBadgeTextActive,
                ]}
              >
                2
              </Text>
            </View>
            <Text
              style={[
                styles.stepTabLabel,
                { color: colors.textMuted },
                currentStep === 2 && {
                  color: colors.accentText,
                  fontWeight: '800',
                },
              ]}
            >
              Confirm & Save
            </Text>
          </Pressable>
        </View>

        {currentStep === 1 ? (
          <>
            {/* STEP 1: Larger, Expiry-Only Camera Window */}
            <View
              style={[
                styles.cameraContainer,
                { height: cameraContainerHeight },
                (isSuccessFlash || showSuccessTick) &&
                  styles.cameraContainerSuccessBorder,
              ]}
            >
              {cameraGranted && VisionExpiryCamera ? (
                <>
                  <VisionExpiryCamera
                    ref={visionRef}
                    isActive={
                      isFocused &&
                      currentStep === 1 &&
                      Boolean(cameraGranted) &&
                      !showBarcodeModal
                    }
                    autoScanEnabled={autoScanEnabled && !showSuccessTick}
                    zoomPreset={zoomLevel}
                    torchEnabled={torchEnabled}
                    onTextRecognized={handleLiveVisionText}
                  />

                  {/* Camera HUD Overlay (only rendered when camera is granted) */}
                  <Pressable
                    onPress={handleTapToRefocus}
                    style={styles.cameraOverlay}
                  >
                    {/* 4-sided dark letterbox mask with green focus box directly inside the cutout for exact alignment */}
                    <View style={styles.vignetteContainer} pointerEvents="none">
                      <View style={styles.vignetteTop} />
                      <View style={styles.vignetteMiddleRow}>
                        <View style={styles.vignetteSide} />
                        <View
                          style={[
                            styles.reticleBox,
                            (isSuccessFlash || showSuccessTick) &&
                              styles.reticleBoxSuccess,
                            isRefocusing && styles.reticleBoxRefocusing,
                          ]}
                        >
                          <View style={[styles.corner, styles.cornerTL]} />
                          <View style={[styles.corner, styles.cornerTR]} />
                          <View style={[styles.corner, styles.cornerBL]} />
                          <View style={[styles.corner, styles.cornerBR]} />

                          {showSuccessTick ? (
                            <Animated.View
                              style={[
                                styles.successTickCircleWrap,
                                { transform: [{ scale: tickScale }] },
                              ]}
                            >
                              <View style={styles.successTickCircle}>
                                <FifoIcon
                                  name="check"
                                  size={30}
                                  color="#FFFFFF"
                                  strokeWidth={3.5}
                                />
                              </View>
                              <Text style={styles.successTickDateText}>
                                {formatReadableDate(expiryDate)}
                              </Text>
                            </Animated.View>
                          ) : visualAlertBanner ? (
                            <View
                              style={[
                                styles.visualAlertBox,
                                visualAlertBanner.type === 'warning' &&
                                  styles.visualAlertBoxWarning,
                              ]}
                            >
                              <FifoIcon
                                name={
                                  visualAlertBanner.type === 'success'
                                    ? 'check-circle'
                                    : 'bell'
                                }
                                size={22}
                                color="#FFFFFF"
                              />
                              <View style={{ flex: 1 }}>
                                <Text style={styles.visualAlertTitle}>
                                  {visualAlertBanner.title}
                                </Text>
                                <Text
                                  style={styles.visualAlertSubtitle}
                                  numberOfLines={2}
                                >
                                  {visualAlertBanner.subtitle}
                                </Text>
                              </View>
                            </View>
                          ) : (
                            <Text style={styles.reticleHintMinimal}>
                              Center expiry date here • Tap to focus
                            </Text>
                          )}
                        </View>
                        <View style={styles.vignetteSide} />
                      </View>
                      <View style={styles.vignetteBottom} />
                    </View>

                    {/* Top Status Pill, Auto Toggle & Torch */}
                    <View style={styles.hudTopRow}>
                      <View style={styles.statusPill}>
                        {isScanningOcr || autoScanEnabled ? (
                          <ActivityIndicator size="small" color="#10B981" />
                        ) : (
                          <View style={styles.statusDot} />
                        )}
                        <Text style={styles.statusText} numberOfLines={1}>
                          {isRefocusing ? 'Refocusing...' : statusMessage}
                        </Text>
                      </View>

                      <Pressable
                        onPress={() => {
                          setAutoScanEnabled((prev) => {
                            const next = !prev;
                            setStatusMessage(
                              next
                                ? 'Auto-scanning expiry date in green box...'
                                : 'Manual mode — tap Read Expiry Date'
                            );
                            return next;
                          });
                        }}
                        style={[
                          styles.autoPillBtn,
                          autoScanEnabled && styles.autoPillBtnActive,
                        ]}
                        accessibilityLabel="Toggle automatic expiry scanning"
                      >
                        <Text
                          style={[
                            styles.autoPillText,
                            autoScanEnabled && styles.autoPillTextActive,
                          ]}
                        >
                          {autoScanEnabled ? 'AUTO' : 'MANUAL'}
                        </Text>
                      </Pressable>

                      <Pressable
                        onPress={() => setTorchEnabled((t) => !t)}
                        style={[
                          styles.torchBtn,
                          torchEnabled && styles.torchBtnActive,
                        ]}
                        accessibilityLabel="Toggle flashlight"
                      >
                        <FifoIcon
                          name="zap"
                          size={18}
                          color={torchEnabled ? '#0F172A' : '#FFFFFF'}
                        />
                      </Pressable>
                    </View>

                    {/* Bottom Camera Controls: Zoom + Read Date + Quick Photo */}
                    <View style={styles.hudBottomStack}>
                      <View style={styles.zoomBar}>
                        {ZOOM_PRESETS.map((preset) => {
                          const active = zoomLevel === preset.value;
                          return (
                            <Pressable
                              key={preset.label}
                              onPress={() => handleSelectZoom(preset.value)}
                              style={[
                                styles.zoomChip,
                                active && styles.zoomChipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.zoomChipText,
                                  active && styles.zoomChipTextActive,
                                ]}
                              >
                                {preset.label}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </View>

                      <View style={styles.hudBottomRow}>
                        <Pressable
                          onPress={handleScanExpiryDateFromCamera}
                          disabled={isScanningOcr || showSuccessTick}
                          style={({ pressed }) => [
                            styles.scanDateTrigger,
                            pressed && { opacity: 0.9 },
                          ]}
                        >
                          {isScanningOcr ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <FifoIcon
                              name="maximize"
                              size={18}
                              color="#FFFFFF"
                            />
                          )}
                          <Text style={styles.scanDateTriggerText}>
                            {isScanningOcr
                              ? 'Reading Date...'
                              : 'Read Expiry Date'}
                          </Text>
                        </Pressable>

                        <Pressable
                          onPress={handleSnapThumbnailPhoto}
                          style={({ pressed }) => [
                            styles.snapIconBtn,
                            photoUri && styles.snapIconBtnDone,
                            pressed && { opacity: 0.85 },
                          ]}
                          accessibilityLabel="Take item photo"
                        >
                          <FifoIcon
                            name="camera"
                            size={19}
                            color={photoUri ? '#064E3B' : '#FFFFFF'}
                          />
                        </Pressable>
                      </View>
                    </View>
                  </Pressable>
                </>
              ) : (
                <View style={styles.cameraFallbackBg}>
                  <FifoIcon name="camera" size={34} color="#10B981" />
                  <Text style={styles.fallbackTitle}>Camera Access Needed</Text>
                  <Text style={styles.fallbackSub}>
                    {permission && !permission.canAskAgain
                      ? 'Camera permission is disabled in Android Settings'
                      : 'Allow camera access to scan expiry dates & barcodes'}
                  </Text>
                  <Pressable
                    onPress={handleEnableCameraPress}
                    style={({ pressed }) => [
                      styles.grantPermissionBtn,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.grantPermissionBtnText}>
                      {permission && !permission.canAskAgain
                        ? 'Open Camera Settings'
                        : 'Enable Camera'}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Clean Skip / Enter Manually Button */}
            <Pressable
              onPress={() => setCurrentStep(2)}
              style={({ pressed }) => [
                styles.skipStepBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.borderStrong,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.skipStepBtnText, { color: colors.text }]}>
                Skip / Enter Manually →
              </Text>
            </Pressable>
          </>
        ) : (
          <>
            {/* STEP 2: Confirm & Save Details Page */}
            <View
              style={[
                styles.stepCard,
                {
                  backgroundColor: dateWasScanned
                    ? colors.completedCardBg
                    : colors.card,
                  borderColor: dateWasScanned
                    ? colors.completedCardBorder
                    : colors.borderStrong,
                },
                dateWasScanned && { borderWidth: 2 },
              ]}
            >
              <View style={styles.stepHeaderRow}>
                <Text
                  style={[
                    styles.sectionHeaderLabel,
                    {
                      color: dateWasScanned
                        ? colors.completedText
                        : colors.textSecondary,
                    },
                  ]}
                >
                  EXPIRY / BEST BEFORE DATE
                </Text>

                {dateWasScanned ? (
                  <View style={styles.completedTickBadge}>
                    <FifoIcon
                      name="check"
                      size={15}
                      color="#FFFFFF"
                      strokeWidth={3}
                    />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.pendingStepPill,
                      { backgroundColor: colors.cardAlt },
                    ]}
                  >
                    <Text
                      style={[
                        styles.pendingStepText,
                        { color: colors.textMuted },
                      ]}
                    >
                      Adjust date
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.expiryMainRow}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.expiryDateBig, { color: colors.text }]}>
                    {formatReadableDate(expiryDate)}
                  </Text>
                  <Text
                    style={[
                      styles.expiryDaysSubtitle,
                      {
                        color: dateWasScanned
                          ? colors.completedText
                          : colors.accent,
                      },
                    ]}
                  >
                    {daysRemaining === 0
                      ? 'Expires Today!'
                      : daysRemaining < 0
                      ? `Expired ${Math.abs(daysRemaining)} days ago`
                      : `Expires in ${daysRemaining} ${
                          daysRemaining === 1 ? 'day' : 'days'
                        }`}
                  </Text>
                </View>
                <DayExpiryCircle
                  daysRemaining={daysRemaining}
                  isFrozen={category === 'Frozen'}
                  size={64}
                  strokeWidth={5}
                  elevated={dateWasScanned}
                />
              </View>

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
                        borderColor: dateWasScanned
                          ? colors.completedCardBorder
                          : colors.borderStrong,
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

            {/* Food Item Name & Barcode Box */}
            <View
              style={[
                styles.stepCard,
                {
                  backgroundColor: nameSectionComplete
                    ? colors.completedCardBg
                    : colors.card,
                  borderColor: nameSectionComplete
                    ? colors.completedCardBorder
                    : colors.borderStrong,
                },
                nameSectionComplete && { borderWidth: 2 },
              ]}
            >
              <View style={styles.stepHeaderRow}>
                <View style={styles.labelWithIconRow}>
                  <FifoIcon
                    name="barcode"
                    size={16}
                    color={
                      nameSectionComplete
                        ? colors.completedText
                        : colors.textSecondary
                    }
                  />
                  <Text
                    style={[
                      styles.sectionHeaderLabel,
                      {
                        color: nameSectionComplete
                          ? colors.completedText
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    FOOD ITEM NAME
                  </Text>
                </View>

                {nameSectionComplete ? (
                  <View style={styles.completedTickBadge}>
                    <FifoIcon
                      name="check"
                      size={15}
                      color="#FFFFFF"
                      strokeWidth={3}
                    />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.pendingStepPill,
                      { backgroundColor: colors.cardAlt },
                    ]}
                  >
                    <FifoIcon
                      name="barcode"
                      size={13}
                      color={colors.textMuted}
                    />
                    <Text
                      style={[
                        styles.pendingStepText,
                        { color: colors.textMuted },
                      ]}
                    >
                      Type item name
                    </Text>
                  </View>
                )}
              </View>

              <View style={styles.identityRow}>
                <Pressable
                  onPress={
                    photoUri
                      ? () => setPhotoUri(undefined)
                      : () => setCurrentStep(1)
                  }
                >
                  <FoodThumbnail
                    photoUri={photoUri}
                    category={category}
                    variant="large"
                  />
                </Pressable>

                <View style={styles.nameColumn}>
                  <View
                    style={[
                      styles.nameInputWrap,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: nameSectionComplete
                          ? colors.completedCardBorder
                          : colors.borderStrong,
                      },
                    ]}
                  >
                    <TextInput
                      value={itemName}
                      onChangeText={setItemName}
                      placeholder="e.g. Milk, Chicken Breast..."
                      placeholderTextColor={colors.textMuted}
                      style={[styles.nameInput, { color: colors.text }]}
                    />
                    <Pressable
                      onPress={openBarcodeModal}
                      style={({ pressed }) => [
                        styles.barcodePopupBtn,
                        pressed && styles.pressed,
                      ]}
                      accessibilityLabel="Scan product barcode"
                    >
                      <FifoIcon name="barcode" size={18} color="#FFFFFF" />
                      <Text style={styles.barcodePopupBtnText}>Scan</Text>
                    </Pressable>
                  </View>
                  <Text
                    style={[
                      styles.thumbSubHint,
                      {
                        color: nameSectionComplete
                          ? colors.completedText
                          : colors.textMuted,
                      },
                    ]}
                  >
                    {photoUri
                      ? 'Photo attached (tap image to clear)'
                      : `Using ${category} icon placeholder`}
                  </Text>
                </View>
              </View>

              {/* Quantity Stepper (matches Item Details page) */}
              <View style={styles.qtyRow}>
                <View>
                  <Text
                    style={[
                      styles.sectionHeaderLabel,
                      {
                        color: nameSectionComplete
                          ? colors.completedText
                          : colors.textSecondary,
                      },
                    ]}
                  >
                    QUANTITY
                  </Text>
                  <Text
                    style={[
                      styles.thumbSubHint,
                      {
                        marginTop: 2,
                        marginLeft: 0,
                        color: nameSectionComplete
                          ? colors.completedText
                          : colors.textMuted,
                      },
                    ]}
                  >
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
                        borderColor: nameSectionComplete
                          ? colors.completedCardBorder
                          : colors.borderStrong,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[styles.qtyStepBtnText, { color: colors.text }]}
                    >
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
                        borderColor: nameSectionComplete
                          ? colors.completedCardBorder
                          : colors.borderStrong,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      style={[styles.qtyStepBtnText, { color: colors.text }]}
                    >
                      +
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>

            {/* Category, Alert Lead Time & Navigation/Save Buttons */}
            <View
              style={[
                styles.stepCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.borderStrong,
                },
              ]}
            >
              <View>
                <Text
                  style={[
                    styles.sectionHeaderLabel,
                    { color: colors.textSecondary },
                  ]}
                >
                  STORAGE CATEGORY
                </Text>
                <View style={styles.categoryGrid}>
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
                </View>
              </View>

              <View
                style={[styles.divider, { backgroundColor: colors.divider }]}
              />

              <View style={styles.reminderSection}>
                <Text
                  style={[
                    styles.sectionHeaderLabel,
                    { color: colors.textSecondary },
                  ]}
                >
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
              </View>

            </View>
          </>
        )}
      </ScrollView>

      {currentStep === 2 && (
        <View
          style={[
            styles.stickyFooterBar,
            {
              backgroundColor: colors.card,
              borderTopColor: colors.divider,
              paddingBottom: Math.max(insets.bottom, 10) + 68,
            },
          ]}
        >
          <View style={styles.step2FooterRow}>
            <Pressable
              onPress={() => setCurrentStep(1)}
              style={({ pressed }) => [
                styles.backStepBtn,
                {
                  backgroundColor: colors.cardAlt,
                  borderColor: colors.borderStrong,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.backStepBtnText,
                  { color: colors.textSecondary },
                ]}
              >
                ← Scan
              </Text>
            </Pressable>

            <Pressable
              onPress={handleSaveItem}
              style={({ pressed }) => [
                styles.saveCtaBtn,
                { flex: 1 },
                pressed && styles.pressed,
              ]}
            >
              <FifoIcon name="check" size={20} color="#FFFFFF" />
              <Text style={styles.saveCtaText}>Save to Kitchen</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* Step 2 Barcode Scanner Popup Modal (Fast Animated Open/Close) */}
      <Modal
        visible={showBarcodeModal}
        animationType="none"
        transparent
        onRequestClose={closeBarcodeModal}
      >
        <Animated.View
          style={[
            styles.barcodeModalBackdrop,
            { opacity: barcodeModalOpacity },
          ]}
        >
          <Animated.View
            style={[
              styles.barcodeModalCard,
              {
                backgroundColor: colors.card,
                transform: [{ scale: barcodeModalScale }],
              },
            ]}
          >
            <View style={styles.barcodeModalHeader}>
              <View style={styles.labelWithIconRow}>
                <FifoIcon name="barcode" size={20} color={colors.accent} />
                <Text style={[styles.barcodeModalTitle, { color: colors.text }]}>
                  Scan Barcode
                </Text>
              </View>
              <Pressable
                onPress={closeBarcodeModal}
                style={[
                  styles.closeBtn,
                  {
                    backgroundColor: colors.cardAlt,
                    borderColor: colors.borderStrong,
                  },
                ]}
                accessibilityLabel="Close barcode scanner"
              >
                <FifoIcon name="x" size={18} color={colors.text} />
              </Pressable>
            </View>

            <View style={styles.barcodeCameraBox}>
              {cameraGranted && VisionBarcodeCamera ? (
                <>
                  <VisionBarcodeCamera
                    isActive={showBarcodeModal}
                    onBarcodeScanned={handleBarcodeScanned}
                  />
                  <View style={styles.barcodeModalOverlay} pointerEvents="none">
                    <View style={styles.barcodeModalReticle}>
                      {isLookingUpBarcode ? (
                        <View style={styles.barcodeLookupPill}>
                          <ActivityIndicator size="small" color="#FFFFFF" />
                          <Text style={styles.barcodeLookupText}>
                            Looking up product...
                          </Text>
                        </View>
                      ) : (
                        <Text style={styles.reticleHintMinimal}>
                          Point camera at product barcode
                        </Text>
                      )}
                    </View>
                  </View>
                </>
              ) : (
                <View style={styles.cameraFallbackBg}>
                  <FifoIcon name="camera" size={30} color="#10B981" />
                  <Text style={styles.fallbackSub}>
                    Camera access is needed to scan barcodes
                  </Text>
                  <Pressable
                    onPress={handleEnableCameraPress}
                    style={styles.grantPermissionBtn}
                  >
                    <Text style={styles.grantPermissionBtnText}>
                      Enable Camera
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            <Pressable
              onPress={closeBarcodeModal}
              style={[
                styles.barcodeModalCancelBtn,
                { backgroundColor: colors.cardAlt },
              ]}
            >
              <Text
                style={[
                  styles.barcodeModalCancelText,
                  { color: colors.textSecondary },
                ]}
              >
                Cancel
              </Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 120,
  },
  scrollContentStep2: {
    paddingBottom: 24,
  },
  topHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.4,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepperBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 5,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 12,
  },
  stepTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    borderRadius: 12,
  },
  stepTabActive: {
    backgroundColor: '#ECFDF5',
  },
  stepBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeActive: {
    backgroundColor: '#059669',
  },
  stepBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#475569',
  },
  stepBadgeTextActive: {
    color: '#FFFFFF',
  },
  stepTabLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#64748B',
  },
  stepTabLabelActive: {
    color: '#065F46',
    fontWeight: '800',
  },
  stepConnector: {
    width: 1,
    height: 20,
    backgroundColor: '#E2E8F0',
  },
  cameraContainer: {
    height: 410,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    marginBottom: 12,
    position: 'relative',
    borderWidth: 2,
    borderColor: '#1E293B',
  },
  cameraContainerSuccessBorder: {
    borderColor: '#10B981',
    borderWidth: 3,
  },
  cameraPreview: {
    ...StyleSheet.absoluteFill,
  },
  cameraFallbackBg: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  fallbackTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
    marginTop: 10,
  },
  fallbackSub: {
    color: '#CBD5E1',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 4,
  },
  grantPermissionBtn: {
    marginTop: 14,
    backgroundColor: '#10B981',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
  },
  grantPermissionBtnText: {
    color: '#064E3B',
    fontSize: 14,
    fontWeight: '800',
  },
  cameraOverlay: {
    ...StyleSheet.absoluteFill,
    padding: 12,
    justifyContent: 'space-between',
  },
  vignetteContainer: {
    ...StyleSheet.absoluteFill,
  },
  vignetteTop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  vignetteMiddleRow: {
    height: 112,
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  vignetteSide: {
    width: '6%',
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  vignetteBottom: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
  },
  hudTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  statusPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  statusText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    flexShrink: 1,
  },
  torchBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  torchBtnActive: {
    backgroundColor: '#FACC15',
  },
  autoPillBtn: {
    height: 38,
    paddingHorizontal: 11,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 23, 42, 0.86)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  autoPillBtnActive: {
    backgroundColor: '#10B981',
    borderColor: '#34D399',
  },
  autoPillText: {
    color: '#E2E8F0',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  autoPillTextActive: {
    color: '#064E3B',
  },
  reticleBox: {
    flex: 1,
    height: '100%',
    borderRadius: 18,
    borderWidth: 2,
    borderColor: 'rgba(16, 185, 129, 0.9)',
    backgroundColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 12,
  },
  reticleBoxSuccess: {
    borderColor: '#10B981',
    borderWidth: 3,
    backgroundColor: 'rgba(5, 150, 105, 0.88)',
  },
  reticleBoxRefocusing: {
    borderColor: '#FACC15',
    borderWidth: 2.5,
  },
  successTickCircleWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  successTickCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#10B981',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTickDateText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: -0.2,
  },
  reticleHintMinimal: {
    color: 'rgba(255, 255, 255, 0.9)',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  visualAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    width: '100%',
    paddingHorizontal: 6,
  },
  visualAlertBoxWarning: {
    backgroundColor: 'rgba(180, 83, 9, 0.92)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
  },
  visualAlertTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  visualAlertSubtitle: {
    color: '#ECFDF5',
    fontSize: 15,
    fontWeight: '800',
    marginTop: 1,
  },
  corner: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderColor: '#10B981',
  },
  cornerTL: {
    top: -1,
    left: -1,
    borderTopWidth: 3.5,
    borderLeftWidth: 3.5,
    borderTopLeftRadius: 14,
  },
  cornerTR: {
    top: -1,
    right: -1,
    borderTopWidth: 3.5,
    borderRightWidth: 3.5,
    borderTopRightRadius: 14,
  },
  cornerBL: {
    bottom: -1,
    left: -1,
    borderBottomWidth: 3.5,
    borderLeftWidth: 3.5,
    borderBottomLeftRadius: 14,
  },
  cornerBR: {
    bottom: -1,
    right: -1,
    borderBottomWidth: 3.5,
    borderRightWidth: 3.5,
    borderBottomRightRadius: 14,
  },
  hudBottomStack: {
    gap: 8,
  },
  zoomBar: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 999,
    padding: 3,
    gap: 4,
  },
  zoomChip: {
    paddingHorizontal: 13,
    paddingVertical: 5,
    borderRadius: 999,
  },
  zoomChipActive: {
    backgroundColor: '#10B981',
  },
  zoomChipText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '800',
  },
  zoomChipTextActive: {
    color: '#064E3B',
  },
  hudBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  scanDateTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: '#34D399',
  },
  scanDateTriggerText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  snapIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15, 23, 42, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  snapIconBtnDone: {
    backgroundColor: '#A7F3D0',
    borderColor: '#10B981',
  },
  skipStepBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    height: 52,
    borderRadius: 16,
  },
  skipStepBtnText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '800',
  },
  barcodePopupBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  barcodePopupBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  barcodeModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    justifyContent: 'center',
    padding: 18,
  },
  barcodeModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 16,
    gap: 14,
  },
  barcodeModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  barcodeModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  barcodeCameraBox: {
    height: 290,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#0F172A',
    position: 'relative',
  },
  barcodeModalOverlay: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  barcodeModalReticle: {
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
  barcodeLookupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(5, 150, 105, 0.92)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
  },
  barcodeLookupText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  barcodeModalCancelBtn: {
    height: 46,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  barcodeModalCancelText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
  },
  stickyFooterBar: {
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  step2FooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  backStepBtn: {
    height: 54,
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backStepBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#334155',
  },
  stepCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    marginBottom: 12,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  stepCardCompleted: {
    backgroundColor: '#DCFCE7',
    borderColor: '#10B981',
    borderWidth: 2,
  },
  stepHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  labelWithIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sectionHeaderLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: '#334155',
    letterSpacing: 0.6,
  },
  sectionHeaderLabelCompleted: {
    color: '#065F46',
  },
  completedTickBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 2,
  },
  pendingStepPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pendingStepText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  expiryMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  expiryDateBig: {
    fontSize: 26,
    fontWeight: '900',
    color: '#0F172A',
    letterSpacing: -0.5,
  },
  expiryDaysSubtitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#059669',
    marginTop: 2,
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
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayStepPillOnGreen: {
    backgroundColor: '#FFFFFF',
    borderColor: '#86EFAC',
  },
  dayStepText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  nameColumn: {
    flex: 1,
  },
  nameInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 14,
    paddingHorizontal: 13,
    height: 48,
    gap: 8,
  },
  nameInputWrapOnGreen: {
    backgroundColor: '#FFFFFF',
    borderColor: '#86EFAC',
  },
  nameInput: {
    flex: 1,
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
    height: '100%',
  },
  thumbSubHint: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 5,
    marginLeft: 2,
  },
  qtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(148, 163, 184, 0.25)',
  },
  qtyStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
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
  divider: {
    height: 1,
    backgroundColor: '#E2E8F0',
    marginVertical: 14,
  },
  categoryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingTop: 8,
  },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  catPillActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  catEmoji: {
    fontSize: 16,
  },
  catPillText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1E293B',
  },
  catPillTextActive: {
    color: '#FFFFFF',
  },
  reminderSection: {
    marginBottom: 16,
  },
  leadRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  leadBtn: {
    flex: 1,
    height: 44,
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
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  leadBtnTextActive: {
    color: '#FFFFFF',
  },
  saveCtaBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#059669',
    height: 54,
    borderRadius: 16,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 10,
    elevation: 4,
  },
  saveCtaText: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  pressed: {
    transform: [{ scale: 0.97 }],
    opacity: 0.9,
  },
});
