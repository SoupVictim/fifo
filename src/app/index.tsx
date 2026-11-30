import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { FifoIcon } from '../components/FifoIcon';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useFifo } from '../store/FifoContext';
import { FoodCategory, FoodItem, SortOption } from '../types/fifo';
import { CATEGORIES } from '../utils/categories';
import { getDaysRemaining } from '../utils/dateParser';
import { FoodItemCard } from '../components/FoodItemCard';
import { useFifoTheme } from '../utils/theme';

const FILTER_CATEGORIES: ('All' | FoodCategory)[] = [
  'All',
  ...CATEGORIES.map((c) => c.id),
];

export default function KitchenInventoryScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useFifoTheme();
  const {
    items,
    viewMode,
    setViewMode,
    consumeItem,
    unreadAlertCount,
  } = useFifo();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'All' | FoodCategory>('All');
  const [sortBy, setSortBy] = useState<SortOption>('expiry');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [showFilterSheet, setShowFilterSheet] = useState(false);

  const filterSheetY = useRef(new Animated.Value(600)).current;
  const filterBackdropOpacity = useRef(new Animated.Value(0)).current;

  const openFilterSheetAnimated = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    filterSheetY.setValue(500);
    filterBackdropOpacity.setValue(0);
    setShowFilterSheet(true);
    Animated.parallel([
      Animated.timing(filterBackdropOpacity, {
        toValue: 1,
        duration: 140,
        useNativeDriver: true,
      }),
      Animated.timing(filterSheetY, {
        toValue: 0,
        duration: 180,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeFilterSheetAnimated = () => {
    Animated.parallel([
      Animated.timing(filterBackdropOpacity, {
        toValue: 0,
        duration: 130,
        useNativeDriver: true,
      }),
      Animated.timing(filterSheetY, {
        toValue: 600,
        duration: 150,
        useNativeDriver: true,
      }),
    ]).start(() => {
      setShowFilterSheet(false);
    });
  };

  const filterHandlePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gesture) =>
        gesture.dy > 4 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onMoveShouldSetPanResponderCapture: (_, gesture) =>
        gesture.dy > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
      onPanResponderMove: (_, gesture) => {
        if (gesture.dy > 0) {
          filterSheetY.setValue(gesture.dy);
        }
      },
      onPanResponderRelease: (_, gesture) => {
        if (gesture.dy > 50 || gesture.vy > 0.5) {
          closeFilterSheetAnimated();
        } else {
          Animated.spring(filterSheetY, {
            toValue: 0,
            tension: 140,
            friction: 16,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  const params = useLocalSearchParams<{
    addedName?: string;
    addedDays?: string;
    toastTitle?: string;
    toastSub?: string;
  }>();
  const [addedToast, setAddedToast] = useState<{
    title: string;
    subtitle: string;
  } | null>(null);
  const toastPan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const isDismissingToastRef = useRef(false);

  const dismissToast = () => {
    if (isDismissingToastRef.current) return;
    isDismissingToastRef.current = true;
    Animated.timing(toastPan, {
      toValue: { x: 0, y: 90 },
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      setAddedToast(null);
    });
  };

  const toastPanResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 8 || gesture.dy > 8,
      onPanResponderMove: (_, gesture) => {
        if (isDismissingToastRef.current) return;
        toastPan.setValue({
          x: gesture.dx,
          y: Math.max(0, gesture.dy),
        });
      },
      onPanResponderRelease: (_, gesture) => {
        if (isDismissingToastRef.current) return;
        if (Math.abs(gesture.dx) > 70 || gesture.dy > 32) {
          isDismissingToastRef.current = true;
          const targetX =
            Math.abs(gesture.dx) > 70 ? (gesture.dx > 0 ? 380 : -380) : 0;
          const targetY = gesture.dy > 32 ? 110 : 0;
          Animated.timing(toastPan, {
            toValue: { x: targetX, y: targetY },
            duration: 160,
            useNativeDriver: true,
          }).start(() => {
            setAddedToast(null);
          });
        } else {
          Animated.spring(toastPan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  useEffect(() => {
    if (params.toastTitle) {
      isDismissingToastRef.current = false;
      toastPan.setValue({ x: 0, y: 0 });
      setAddedToast({
        title: params.toastTitle,
        subtitle: params.toastSub || 'Saved to My Kitchen',
      });
      router.setParams({
        toastTitle: undefined,
        toastSub: undefined,
      });

      const timer = setTimeout(() => {
        dismissToast();
      }, 4200);
      return () => clearTimeout(timer);
    }

    if (params.addedName) {
      const parsedDays =
        params.addedDays !== undefined ? Number(params.addedDays) : NaN;
      const sub = !Number.isFinite(parsedDays)
        ? 'Saved to My Kitchen'
        : parsedDays === 0
        ? 'Expires today'
        : parsedDays < 0
        ? `Expired ${Math.abs(parsedDays)}d ago`
        : `Expires in ${parsedDays} ${parsedDays === 1 ? 'day' : 'days'}`;
      isDismissingToastRef.current = false;
      toastPan.setValue({ x: 0, y: 0 });
      setAddedToast({
        title: `Added ${params.addedName}`,
        subtitle: sub,
      });
      router.setParams({ addedName: undefined, addedDays: undefined });

      const timer = setTimeout(() => {
        dismissToast();
      }, 4200);
      return () => clearTimeout(timer);
    }
  }, [params.addedName, params.addedDays, params.toastTitle, params.toastSub]);

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = items.filter((item) => {
      const matchesCat =
        selectedCategory === 'All' || item.category === selectedCategory;
      const matchesQuery =
        !q ||
        item.name.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.brand && item.brand.toLowerCase().includes(q));
      return matchesCat && matchesQuery;
    });

    list.sort((a, b) => {
      const dir = sortOrder === 'asc' ? 1 : -1;
      if (sortBy === 'expiry') {
        return (getDaysRemaining(a.expiryDate) - getDaysRemaining(b.expiryDate)) * dir;
      }
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name) * dir;
      }
      return a.category.localeCompare(b.category) * dir;
    });

    return list;
  }, [items, searchQuery, selectedCategory, sortBy, sortOrder]);

  // Pair items for 2-column tile grid
  const tileRows = useMemo(() => {
    const rows: FoodItem[][] = [];
    for (let i = 0; i < filteredItems.length; i += 2) {
      rows.push(filteredItems.slice(i, i + 2));
    }
    return rows;
  }, [filteredItems]);

  const openFilterSheet = () => {
    openFilterSheetAnimated();
  };

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 14) },
      ]}
    >
      {/* Top Header */}
      <View style={styles.headerContainer}>
        <View style={styles.headerLeftGroup}>
          <Pressable
            onPress={() => router.push('/settings')}
            style={({ pressed }) => [
              styles.accountAvatarBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
              pressed && { opacity: 0.75 },
            ]}
            accessibilityLabel="Account and Settings"
          >
            <FifoIcon name="user" size={19} color={colors.accent} />
          </Pressable>
          <View>
            <View style={styles.brandRow}>
              <View style={styles.brandDot} />
              <Text style={[styles.brandKicker, { color: colors.accent }]}>
                FIRST IN, FIRST OUT
              </Text>
            </View>
            <Text style={[styles.screenTitle, { color: colors.text }]}>
              My Kitchen
            </Text>
          </View>
        </View>

        <View style={styles.headerRight}>
          {/* Notification Bell Icon with Red Unread Badge */}
          <Pressable
            onPress={() => router.push('/notifications')}
            style={({ pressed }) => [
              styles.bellBtn,
              { backgroundColor: colors.card, borderColor: colors.border },
              pressed && { opacity: 0.75 },
            ]}
            accessibilityLabel="Notifications"
          >
            <FifoIcon name="bell" size={18} color={colors.text} />
            {unreadAlertCount > 0 && (
              <View style={styles.bellBadge}>
                <Text style={styles.bellBadgeText}>
                  {unreadAlertCount > 9 ? '9+' : unreadAlertCount}
                </Text>
              </View>
            )}
          </Pressable>

          {/* 1-Tap View Switcher (Tiles vs List) */}
          <View
            style={[
              styles.viewToggleSegment,
              { backgroundColor: colors.cardAlt },
            ]}
          >
            <Pressable
              onPress={() => setViewMode('tiles')}
              style={[
                styles.viewToggleBtn,
                viewMode === 'tiles' && { backgroundColor: colors.card },
              ]}
              accessibilityLabel="Switch to Tile view"
            >
              <FifoIcon
                name="grid"
                size={15}
                color={viewMode === 'tiles' ? colors.text : colors.textMuted}
              />
            </Pressable>
            <Pressable
              onPress={() => setViewMode('list')}
              style={[
                styles.viewToggleBtn,
                viewMode === 'list' && { backgroundColor: colors.card },
              ]}
              accessibilityLabel="Switch to List view"
            >
              <FifoIcon
                name="list"
                size={15}
                color={viewMode === 'list' ? colors.text : colors.textMuted}
              />
            </Pressable>
          </View>
        </View>
      </View>

      {/* Search Bar & Sort Button */}
      <View style={styles.searchSortRow}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: colors.card, borderColor: colors.border },
          ]}
        >
          <FifoIcon name="search" size={16} color={colors.textMuted} />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search milk, chicken, spinach..."
            placeholderTextColor={colors.textMuted}
            style={[styles.searchInput, { color: colors.text }]}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <FifoIcon name="x-circle" size={15} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        <Pressable
          onPress={openFilterSheet}
          style={({ pressed }) => [
            styles.sortPill,
            { backgroundColor: colors.card, borderColor: colors.border },
            pressed && { opacity: 0.75 },
          ]}
          accessibilityLabel="Open sort and filter options"
        >
          <FifoIcon name="sliders" size={14} color={colors.textSecondary} />
          <Text style={[styles.sortPillText, { color: colors.textSecondary }]}>
            Filter {sortOrder === 'asc' ? '↑' : '↓'}
          </Text>
        </Pressable>
      </View>

      {/* Category Filter Strip */}
      <View style={styles.categoryStripWrapper}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryStrip}
        >
          {FILTER_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <Pressable
                key={cat}
                onPress={() => setSelectedCategory(cat)}
                style={[
                  styles.categoryFilterChip,
                  {
                    backgroundColor: active ? colors.activePillBg : colors.card,
                    borderColor: active ? colors.activePillBg : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.categoryFilterText,
                    {
                      color: active
                        ? colors.activePillText
                        : colors.textSecondary,
                    },
                  ]}
                >
                  {cat}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Items Feed (Tiles or List) */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.feedScrollContent}
      >
        {filteredItems.length === 0 ? (
          <View
            style={[
              styles.emptyStateBox,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View
              style={[
                styles.emptyIconCircle,
                { backgroundColor: colors.accentSoft },
              ]}
            >
              <FifoIcon name="camera" size={26} color={colors.accent} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              No items found
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
              Scan an expiry date or barcode to add groceries in seconds.
            </Text>
            <Pressable
              onPress={() => router.push('/scan')}
              style={styles.emptyScanBtn}
            >
              <FifoIcon name="maximize" size={16} color="#FFFFFF" />
              <Text style={styles.emptyScanBtnText}>Scan First Item</Text>
            </Pressable>
          </View>
        ) : viewMode === 'tiles' ? (
          <View style={styles.tilesGridContainer}>
            {tileRows.map((row, idx) => (
              <View key={idx} style={styles.tileRow}>
                <FoodItemCard
                  item={row[0]}
                  mode="tiles"
                  onPress={(it) => router.push(`/item/${it.id}`)}
                  onQuickConsume={(it) => consumeItem(it.id, 1)}
                />
                {row[1] ? (
                  <FoodItemCard
                    item={row[1]}
                    mode="tiles"
                    onPress={(it) => router.push(`/item/${it.id}`)}
                    onQuickConsume={(it) => consumeItem(it.id, 1)}
                  />
                ) : (
                  <View style={styles.tilePlaceholderSpacer} />
                )}
              </View>
            ))}
          </View>
        ) : (
          <View>
            {filteredItems.map((item) => (
              <FoodItemCard
                key={item.id}
                item={item}
                mode="list"
                onPress={(it) => router.push(`/item/${it.id}`)}
                onQuickConsume={(it) => consumeItem(it.id, 1)}
              />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Bottom Swipe-to-Dismiss Added Confirmation Banner */}
      {addedToast && (
        <Animated.View
          {...toastPanResponder.panHandlers}
          style={[
            styles.addedToast,
            {
              bottom: Math.max(insets.bottom, 10) + 76,
              transform: [
                { translateX: toastPan.x },
                { translateY: toastPan.y },
              ],
            },
          ]}
        >
          <View style={styles.addedToastIcon}>
            <FifoIcon name="check" size={16} color="#FFFFFF" strokeWidth={3} />
          </View>
          <View style={styles.addedToastBody}>
            <Text style={styles.addedToastTitle} numberOfLines={1}>
              {addedToast.title}
            </Text>
            <Text style={styles.addedToastSub}>
              {addedToast.subtitle} • Swipe to dismiss
            </Text>
          </View>
          <Pressable
            onPress={dismissToast}
            style={styles.addedToastClose}
            accessibilityLabel="Dismiss notification"
          >
            <FifoIcon name="x" size={16} color="#A7F3D0" />
          </Pressable>
        </Animated.View>
      )}

      {/* Bottom Filter & Sort Sheet (Fast Slide-Up + Swipe-Down to Dismiss) */}
      <Modal
        visible={showFilterSheet}
        animationType="none"
        transparent
        onRequestClose={closeFilterSheetAnimated}
      >
        <View style={styles.filterModalOverlay}>
          <Animated.View
            style={[
              styles.filterBackdrop,
              { opacity: filterBackdropOpacity },
            ]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={closeFilterSheetAnimated}
            />
          </Animated.View>
          <Animated.View
            style={[
              styles.filterSheet,
              {
                backgroundColor: colors.card,
                paddingBottom: Math.max(insets.bottom, 16) + 8,
                transform: [{ translateY: filterSheetY }],
              },
            ]}
          >
            <View
              {...filterHandlePanResponder.panHandlers}
              style={styles.filterDragZone}
            >
              <View style={styles.filterHandle} />
              <View style={styles.filterHeaderRow}>
                <Text style={[styles.filterSheetTitle, { color: colors.text }]}>
                  Sort & Filter
                </Text>
                <Pressable
                  onPress={closeFilterSheetAnimated}
                  style={[
                    styles.filterCloseBtn,
                    { backgroundColor: colors.cardAlt },
                  ]}
                  accessibilityLabel="Close filter options"
                >
                  <FifoIcon name="x" size={18} color={colors.textSecondary} />
                </Pressable>
              </View>
            </View>

            <Text
              style={[styles.filterSectionLabel, { color: colors.textMuted }]}
            >
              SORT BY
            </Text>
            <View style={styles.filterOptionsRow}>
              {(
                [
                  { id: 'expiry', label: 'Expiry Date' },
                  { id: 'name', label: 'Name' },
                  { id: 'category', label: 'Category' },
                ] as { id: SortOption; label: string }[]
              ).map((opt) => {
                const active = sortBy === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => setSortBy(opt.id)}
                    style={[
                      styles.filterOptionBtn,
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
                        styles.filterOptionText,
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

            <Text
              style={[styles.filterSectionLabel, { color: colors.textMuted }]}
            >
              ORDER
            </Text>
            <View style={styles.filterOptionsRow}>
              <Pressable
                onPress={() => setSortOrder('asc')}
                style={[
                  styles.filterOptionBtn,
                  {
                    backgroundColor:
                      sortOrder === 'asc'
                        ? colors.activePillBg
                        : colors.inputBg,
                    borderColor:
                      sortOrder === 'asc'
                        ? colors.activePillBg
                        : colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterOptionText,
                    {
                      color:
                        sortOrder === 'asc'
                          ? colors.activePillText
                          : colors.textSecondary,
                    },
                  ]}
                >
                  ↑ Ascending
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setSortOrder('desc')}
                style={[
                  styles.filterOptionBtn,
                  {
                    backgroundColor:
                      sortOrder === 'desc'
                        ? colors.activePillBg
                        : colors.inputBg,
                    borderColor:
                      sortOrder === 'desc'
                        ? colors.activePillBg
                        : colors.borderStrong,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterOptionText,
                    {
                      color:
                        sortOrder === 'desc'
                          ? colors.activePillText
                          : colors.textSecondary,
                    },
                  ]}
                >
                  ↓ Descending
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={closeFilterSheetAnimated}
              style={({ pressed }) => [
                styles.filterDoneBtn,
                pressed && { opacity: 0.9 },
              ]}
            >
              <Text style={styles.filterDoneBtnText}>Apply</Text>
            </Pressable>
          </Animated.View>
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
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 12,
  },
  headerLeftGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accountAvatarBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 1,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  brandDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  brandKicker: {
    fontSize: 11,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.8,
  },
  screenTitle: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
    letterSpacing: -0.6,
    marginTop: 1,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  bellBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  bellBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EF4444',
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  bellBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  viewToggleSegment: {
    flexDirection: 'row',
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 3,
  },
  viewToggleBtn: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: 9,
  },
  viewToggleBtnActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 1,
  },
  searchSortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    marginBottom: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    paddingHorizontal: 12,
    height: 44,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 14,
    color: '#0F172A',
    fontWeight: '500',
  },
  sortPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    width: 96,
    height: 44,
    backgroundColor: '#FFFFFF',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sortPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  categoryStripWrapper: {
    marginBottom: 8,
  },
  categoryStrip: {
    paddingHorizontal: 18,
    gap: 7,
    paddingVertical: 2,
  },
  categoryFilterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryFilterChipActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  categoryFilterText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  categoryFilterTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  feedScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 110,
  },
  tilesGridContainer: {
    gap: 12,
  },
  tileRow: {
    flexDirection: 'row',
    gap: 12,
  },
  tilePlaceholderSpacer: {
    flex: 1,
  },
  emptyStateBox: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 32,
    marginTop: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  emptyIconCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#ECFDF5',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  emptySubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 18,
    lineHeight: 19,
  },
  emptyScanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#059669',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 999,
  },
  emptyScanBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  addedToast: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#065F46',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 10,
    zIndex: 40,
  },
  addedToastIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addedToastBody: {
    flex: 1,
  },
  addedToastTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  addedToastSub: {
    color: '#A7F3D0',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  addedToastClose: {
    padding: 4,
  },
  filterModalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  filterBackdrop: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
  },
  filterSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: 18,
    paddingTop: 4,
  },
  filterDragZone: {
    paddingTop: 8,
    paddingBottom: 2,
  },
  filterHandle: {
    alignSelf: 'center',
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    marginBottom: 12,
  },
  filterHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  filterSheetTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#0F172A',
  },
  filterCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  filterOptionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  filterOptionBtn: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterOptionBtnActive: {
    backgroundColor: '#0F172A',
    borderColor: '#0F172A',
  },
  filterOptionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  filterOptionTextActive: {
    color: '#FFFFFF',
  },
  filterDoneBtn: {
    height: 50,
    borderRadius: 16,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  filterDoneBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
});
