import React, { useRef, useState } from 'react';
import {
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { FifoIcon } from '../components/FifoIcon';
import {
  EatFreshIllustration,
  RescueFoodIllustration,
  ScanDateIllustration,
  StayAheadIllustration,
} from '../components/OnboardingIllustrations';
import { useFifo } from '../store/FifoContext';
import { ensureNotificationPermissions } from '../utils/notifications';
import { useFifoTheme } from '../utils/theme';

interface OnboardingSlide {
  key: string;
  kicker: string;
  title: string;
  subtitle: string;
  Illustration: React.ComponentType;
}

const SLIDES: OnboardingSlide[] = [
  {
    key: 'eat-fresh',
    kicker: 'FIRST IN, FIRST OUT',
    title: 'Eat Fresh, Waste Less',
    subtitle:
      'See what expires soonest at a glance with clear countdown rings, so nothing gets forgotten at the back of the fridge.',
    Illustration: EatFreshIllustration,
  },
  {
    key: 'scan-dates',
    kicker: 'INSTANT CAPTURE',
    title: 'Scan Dates & Barcodes',
    subtitle:
      'Point your camera at any best-before or use-by label to read it offline, then scan the barcode to auto-fill the product name.',
    Illustration: ScanDateIllustration,
  },
  {
    key: 'rescue-food',
    kicker: 'SMART KITCHEN RULES',
    title: 'Rescue Before It Expires',
    subtitle:
      'Mark packs as Opened to cap their shelf life, or move food to the Freezer in one tap to save it for later.',
    Illustration: RescueFoodIllustration,
  },
  {
    key: 'stay-ahead',
    kicker: 'TIMELY ALERTS',
    title: 'Stay Ahead of Expiry',
    subtitle:
      'Get gentle reminders before food goes bad, and track everything you use or discard in your Freshness stats.',
    Illustration: StayAheadIllustration,
  },
];

export default function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { colors } = useFifoTheme();
  const { items, completeOnboarding, updateSettings } = useFifo();
  const scrollRef = useRef<ScrollView>(null);

  const [currentPage, setCurrentPage] = useState(0);
  const [useStarterItems, setUseStarterItems] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);

  const showStarterChoice = items.length === 0;
  const isLastSlide = currentPage === SLIDES.length - 1;

  const handleScrollEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const page = Math.round(e.nativeEvent.contentOffset.x / Math.max(width, 1));
    setCurrentPage(Math.max(0, Math.min(SLIDES.length - 1, page)));
  };

  const goToSlide = (index: number) => {
    const clamped = Math.max(0, Math.min(SLIDES.length - 1, index));
    scrollRef.current?.scrollTo({ x: clamped * width, animated: true });
    setCurrentPage(clamped);
  };

  const finishOnboarding = async (requestNotifications: boolean) => {
    if (isFinishing) return;
    setIsFinishing(true);
    try {
      if (Platform.OS !== 'web') {
        Haptics.selectionAsync().catch(() => {});
      }
      if (requestNotifications) {
        const granted = await ensureNotificationPermissions();
        await updateSettings({ notificationsEnabled: granted });
      }
      await completeOnboarding({
        useStarterItems: showStarterChoice ? useStarterItems : false,
      });
      router.replace('/');
    } finally {
      setIsFinishing(false);
    }
  };

  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.bg,
          paddingTop: Math.max(insets.top, 14),
          paddingBottom: Math.max(insets.bottom, 16),
        },
      ]}
    >
      {/* Top Bar with Skip */}
      <View style={styles.topBar}>
        <View style={styles.brandRow}>
          <View
            style={[styles.brandBadge, { backgroundColor: colors.accentSoft }]}
          >
            <FifoIcon name="check-circle" size={16} color={colors.accent} />
          </View>
          <Text style={[styles.brandName, { color: colors.text }]}>Fifo</Text>
        </View>

        <Pressable
          disabled={isFinishing}
          onPress={() => finishOnboarding(false)}
          style={({ pressed }) => [
            styles.skipBtn,
            { backgroundColor: colors.cardAlt },
            pressed && { opacity: 0.75 },
          ]}
        >
          <Text style={[styles.skipText, { color: colors.textSecondary }]}>
            Skip
          </Text>
        </Pressable>
      </View>

      {/* Swipeable Slides */}
      <ScrollView
        ref={scrollRef}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScrollEnd}
        scrollEventThrottle={16}
        style={styles.pager}
      >
        {SLIDES.map((slide, idx) => {
          const Illustration = slide.Illustration;
          return (
            <View key={slide.key} style={[styles.slide, { width }]}>
              <View style={styles.illustrationWrap}>
                <Illustration />
              </View>

              <Text style={[styles.kicker, { color: colors.accent }]}>
                {slide.kicker}
              </Text>
              <Text style={[styles.slideTitle, { color: colors.text }]}>
                {slide.title}
              </Text>
              <Text style={[styles.slideSub, { color: colors.textSecondary }]}>
                {slide.subtitle}
              </Text>

              {/* Starter choice on final slide when kitchen is empty */}
              {idx === SLIDES.length - 1 && showStarterChoice && (
                <View
                  style={[
                    styles.starterCard,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.starterLabel,
                      { color: colors.textSecondary },
                    ]}
                  >
                    HOW WOULD YOU LIKE TO START?
                  </Text>
                  <View style={styles.starterOptions}>
                    <Pressable
                      onPress={() => setUseStarterItems(false)}
                      style={[
                        styles.starterPill,
                        {
                          backgroundColor: !useStarterItems
                            ? colors.activePillBg
                            : colors.inputBg,
                          borderColor: !useStarterItems
                            ? colors.activePillBg
                            : colors.borderStrong,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.starterPillText,
                          {
                            color: !useStarterItems
                              ? colors.activePillText
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        Start Empty
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => setUseStarterItems(true)}
                      style={[
                        styles.starterPill,
                        {
                          backgroundColor: useStarterItems
                            ? colors.activePillBg
                            : colors.inputBg,
                          borderColor: useStarterItems
                            ? colors.activePillBg
                            : colors.borderStrong,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.starterPillText,
                          {
                            color: useStarterItems
                              ? colors.activePillText
                              : colors.textSecondary,
                          },
                        ]}
                      >
                        Try Sample Items
                      </Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </View>
          );
        })}
      </ScrollView>

      {/* Bottom Controls: Dots + CTA */}
      <View style={styles.footer}>
        <View style={styles.dotsRow}>
          {SLIDES.map((s, idx) => {
            const active = idx === currentPage;
            return (
              <Pressable
                key={s.key}
                onPress={() => goToSlide(idx)}
                hitSlop={8}
                style={[
                  styles.dot,
                  {
                    backgroundColor: active
                      ? colors.accent
                      : colors.borderStrong,
                    width: active ? 22 : 8,
                  },
                ]}
              />
            );
          })}
        </View>

        {isLastSlide ? (
          <View style={styles.finalActions}>
            <Pressable
              disabled={isFinishing}
              onPress={() => finishOnboarding(true)}
              style={({ pressed }) => [
                styles.primaryCta,
                { backgroundColor: colors.accent },
                pressed && { opacity: 0.85 },
                isFinishing && { opacity: 0.65 },
              ]}
            >
              <FifoIcon name="bell" size={18} color="#FFFFFF" />
              <Text style={styles.primaryCtaText}>
                {isFinishing ? 'Starting...' : 'Enable Reminders & Get Started'}
              </Text>
            </Pressable>

            <Pressable
              disabled={isFinishing}
              onPress={() => finishOnboarding(false)}
              style={({ pressed }) => [
                styles.secondaryLink,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text
                style={[styles.secondaryLinkText, { color: colors.textMuted }]}
              >
                Continue without reminders
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            onPress={() => goToSlide(currentPage + 1)}
            style={({ pressed }) => [
              styles.primaryCta,
              { backgroundColor: colors.accent },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.primaryCtaText}>Next</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 8,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  skipBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  skipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  pager: {
    flex: 1,
  },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  illustrationWrap: {
    marginBottom: 24,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 6,
    textAlign: 'center',
  },
  slideTitle: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
    textAlign: 'center',
    marginBottom: 10,
  },
  slideSub: {
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  starterCard: {
    width: '100%',
    marginTop: 22,
    borderRadius: 20,
    padding: 14,
    borderWidth: 1,
  },
  starterLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
    textAlign: 'center',
    marginBottom: 10,
  },
  starterOptions: {
    flexDirection: 'row',
    gap: 8,
  },
  starterPill: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  starterPillText: {
    fontSize: 13,
    fontWeight: '700',
  },
  footer: {
    paddingHorizontal: 20,
    paddingTop: 10,
    gap: 16,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  dot: {
    height: 8,
    borderRadius: 999,
  },
  finalActions: {
    gap: 10,
  },
  primaryCta: {
    height: 54,
    borderRadius: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryLink: {
    paddingVertical: 6,
    alignItems: 'center',
  },
  secondaryLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
