import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { UCircle as Circle, USvg as Svg } from '../components/UniversalSvg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FifoIcon, FifoIconName } from '../components/FifoIcon';
import { useFifo } from '../store/FifoContext';
import { ActivityLogEntry, ActivityOutcome, FoodCategory } from '../types/fifo';
import { CATEGORIES, getCategoryMeta } from '../utils/categories';
import { useFifoTheme } from '../utils/theme';

type StatsTab = 'overview' | 'history';
type HistoryFilter = 'all' | ActivityOutcome;

interface TopItemSummary {
  name: string;
  category: FoodCategory;
  totalQty: number;
}

function aggregateTopItems(
  log: ActivityLogEntry[],
  action: ActivityOutcome,
  limit = 3
): TopItemSummary[] {
  const map = new Map<string, TopItemSummary>();
  for (const entry of log) {
    if (entry.action !== action) continue;
    const key = entry.itemName.trim().toLowerCase();
    const existing = map.get(key);
    if (existing) {
      existing.totalQty += entry.quantity;
    } else {
      map.set(key, {
        name: entry.itemName,
        category: entry.category,
        totalQty: entry.quantity,
      });
    }
  }
  return Array.from(map.values())
    .sort((a, b) => b.totalQty - a.totalQty)
    .slice(0, limit);
}

function formatActivityTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetStart = new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  );
  const dayDiff = Math.round(
    (todayStart.getTime() - targetStart.getTime()) / (1000 * 60 * 60 * 24)
  );
  const timeStr = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  });
  if (dayDiff === 0) return `Today · ${timeStr}`;
  if (dayDiff === 1) return `Yesterday · ${timeStr}`;
  const dateStr = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
  return `${dateStr} · ${timeStr}`;
}

export default function StatsScreen() {
  const insets = useSafeAreaInsets();
  const { colors } = useFifoTheme();
  const { items, stats, activityLog } = useFifo();
  const [activeTab, setActiveTab] = useState<StatsTab>('overview');
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('all');

  const totalHandled = stats.consumedCount + stats.expiredTossedCount;
  const hasAnyActivity = totalHandled > 0 || stats.frozenRescuedCount > 0;
  const freshnessScore =
    totalHandled > 0
      ? Math.round((stats.consumedCount / totalHandled) * 100)
      : 0;

  const size = 148;
  const strokeWidth = 12;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - freshnessScore / 100);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const item of items) {
      counts[item.category] = (counts[item.category] || 0) + 1;
    }
    return counts;
  }, [items]);

  const topUsed = useMemo(
    () => aggregateTopItems(activityLog, 'used'),
    [activityLog]
  );
  const topTossed = useMemo(
    () => aggregateTopItems(activityLog, 'tossed'),
    [activityLog]
  );

  const filteredLog = useMemo(() => {
    if (historyFilter === 'all') return activityLog;
    return activityLog.filter((entry) => entry.action === historyFilter);
  }, [activityLog, historyFilter]);

  const outcomeStyleMap: Record<
    ActivityOutcome,
    { label: string; icon: FifoIconName; bg: string; border: string; fg: string }
  > = {
    used: {
      label: 'Used',
      icon: 'check',
      bg: colors.accentSoft,
      border: colors.completedCardBorder,
      fg: colors.accentText,
    },
    frozen: {
      label: 'Frozen',
      icon: 'wind',
      bg: colors.infoSoft,
      border: colors.infoBorder,
      fg: colors.infoText,
    },
    tossed: {
      label: 'Discarded',
      icon: 'trash-2',
      bg: colors.dangerSoft,
      border: colors.dangerBorder,
      fg: colors.dangerText,
    },
  };

  const heroHeadline = !hasAnyActivity
    ? 'No completed items yet'
    : freshnessScore >= 80
    ? 'Great kitchen efficiency!'
    : freshnessScore >= 50
    ? 'Solid progress — room to save more!'
    : 'Let’s rescue more food before expiry!';

  const heroSubtitle = !hasAnyActivity
    ? 'Mark items as Used, Frozen, or Discarded to build your freshness score and item history.'
    : `You have used ${stats.consumedCount} items before their expiry date and rescued ${stats.frozenRescuedCount} items by moving them to the freezer.`;

  return (
    <View
      style={[
        styles.screen,
        { backgroundColor: colors.bg, paddingTop: Math.max(insets.top, 14) },
      ]}
    >
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.header}>
          <Text style={[styles.kicker, { color: colors.accent }]}>
            FOOD WASTE & CONSUMPTION
          </Text>
          <Text style={[styles.title, { color: colors.text }]}>
            Freshness Tracker
          </Text>
        </View>

        {/* Overview | History Tab Switcher */}
        <View
          style={[
            styles.tabSwitcher,
            { backgroundColor: colors.cardAlt, borderColor: colors.border },
          ]}
        >
          {(
            [
              { id: 'overview', label: 'Overview' },
              {
                id: 'history',
                label:
                  activityLog.length > 0
                    ? `History (${activityLog.length})`
                    : 'History',
              },
            ] as { id: StatsTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                style={[
                  styles.tabPill,
                  active && {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    { color: active ? colors.text : colors.textMuted },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {activeTab === 'overview' ? (
          <>
            {/* Hero Circular Score Ring Card */}
            <View
              style={[
                styles.scoreCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.ringWrapper}>
                <Svg width={size} height={size}>
                  <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke={colors.ringTrack}
                    strokeWidth={strokeWidth}
                    fill="none"
                  />
                  <Circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    stroke="#10B981"
                    strokeWidth={strokeWidth}
                    strokeDasharray={`${circumference} ${circumference}`}
                    strokeDashoffset={strokeDashoffset}
                    strokeLinecap="round"
                    fill="none"
                    rotation="-90"
                    origin={`${size / 2}, ${size / 2}`}
                  />
                </Svg>
                <View style={styles.ringCenterText}>
                  <Text style={[styles.scorePct, { color: colors.text }]}>
                    {totalHandled > 0 ? `${freshnessScore}%` : '—'}
                  </Text>
                  <Text style={[styles.scoreLabel, { color: colors.accent }]}>
                    USED FRESH
                  </Text>
                </View>
              </View>

              <Text style={[styles.heroHeadline, { color: colors.text }]}>
                {heroHeadline}
              </Text>
              <Text style={[styles.heroSubtitle, { color: colors.textMuted }]}>
                {heroSubtitle}
              </Text>
            </View>

            {/* 3 Metric Tiles */}
            <View style={styles.metricsRow}>
              <View
                style={[
                  styles.metricTile,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.metricValue, { color: colors.accent }]}>
                  {stats.consumedCount}
                </Text>
                <Text
                  style={[styles.metricCaption, { color: colors.textMuted }]}
                >
                  Used in Time
                </Text>
              </View>

              <View
                style={[
                  styles.metricTile,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.metricValue, { color: '#38BDF8' }]}>
                  {stats.frozenRescuedCount}
                </Text>
                <Text
                  style={[styles.metricCaption, { color: colors.textMuted }]}
                >
                  Frozen Saved
                </Text>
              </View>

              <View
                style={[
                  styles.metricTile,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.metricValue, { color: '#FB7185' }]}>
                  {stats.expiredTossedCount}
                </Text>
                <Text
                  style={[styles.metricCaption, { color: colors.textMuted }]}
                >
                  Expired
                </Text>
              </View>
            </View>

            {/* Top Patterns: Most Used & Most Tossed */}
            <View
              style={[
                styles.breakdownCard,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  marginBottom: 14,
                },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Most Common Habits
              </Text>

              {topUsed.length === 0 && topTossed.length === 0 ? (
                <Text style={[styles.emptyHint, { color: colors.textMuted }]}>
                  As you mark items as Used or Discarded, your most frequent
                  items will appear here.
                </Text>
              ) : (
                <View style={styles.habitsContainer}>
                  {/* Most Used */}
                  <View style={styles.habitGroup}>
                    <Text
                      style={[
                        styles.habitGroupLabel,
                        { color: colors.accentText },
                      ]}
                    >
                      MOST USED
                    </Text>
                    {topUsed.length === 0 ? (
                      <Text
                        style={[styles.emptyHint, { color: colors.textMuted }]}
                      >
                        No used items logged yet.
                      </Text>
                    ) : (
                      topUsed.map((entry, idx) => {
                        const catMeta = getCategoryMeta(entry.category);
                        return (
                          <View
                            key={`used-${entry.name}-${idx}`}
                            style={[
                              styles.habitRow,
                              {
                                backgroundColor: colors.inputBg,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <Text style={styles.habitEmoji}>
                              {catMeta.emoji}
                            </Text>
                            <Text
                              style={[styles.habitName, { color: colors.text }]}
                              numberOfLines={1}
                            >
                              {entry.name}
                            </Text>
                            <View
                              style={[
                                styles.habitCountBadge,
                                { backgroundColor: colors.accentSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.habitCountText,
                                  { color: colors.accentText },
                                ]}
                              >
                                {entry.totalQty}×
                              </Text>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>

                  {/* Most Discarded */}
                  <View style={styles.habitGroup}>
                    <Text
                      style={[
                        styles.habitGroupLabel,
                        { color: colors.dangerText },
                      ]}
                    >
                      MOST DISCARDED
                    </Text>
                    {topTossed.length === 0 ? (
                      <Text
                        style={[styles.emptyHint, { color: colors.textMuted }]}
                      >
                        No wasted items logged — nice work!
                      </Text>
                    ) : (
                      topTossed.map((entry, idx) => {
                        const catMeta = getCategoryMeta(entry.category);
                        return (
                          <View
                            key={`tossed-${entry.name}-${idx}`}
                            style={[
                              styles.habitRow,
                              {
                                backgroundColor: colors.inputBg,
                                borderColor: colors.border,
                              },
                            ]}
                          >
                            <Text style={styles.habitEmoji}>
                              {catMeta.emoji}
                            </Text>
                            <Text
                              style={[styles.habitName, { color: colors.text }]}
                              numberOfLines={1}
                            >
                              {entry.name}
                            </Text>
                            <View
                              style={[
                                styles.habitCountBadge,
                                { backgroundColor: colors.dangerSoft },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.habitCountText,
                                  { color: colors.dangerText },
                                ]}
                              >
                                {entry.totalQty}×
                              </Text>
                            </View>
                          </View>
                        );
                      })
                    )}
                  </View>
                </View>
              )}
            </View>

            {/* Active Kitchen Breakdown by Category */}
            <View
              style={[
                styles.breakdownCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                Active Kitchen Breakdown ({items.length} items)
              </Text>
              <View style={styles.categoryRows}>
                {CATEGORIES.map((cat) => {
                  const count = categoryCounts[cat.id] || 0;
                  const pct =
                    items.length > 0
                      ? Math.round((count / items.length) * 100)
                      : 0;
                  return (
                    <View key={cat.id} style={styles.catRow}>
                      <View style={styles.catRowHeader}>
                        <View style={styles.catNameGroup}>
                          <Text style={styles.catEmoji}>{cat.emoji}</Text>
                          <Text
                            style={[styles.catName, { color: colors.text }]}
                          >
                            {cat.label}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.catCountText,
                            { color: colors.textMuted },
                          ]}
                        >
                          {count} {count === 1 ? 'item' : 'items'}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.progressBarTrack,
                          { backgroundColor: colors.cardAlt },
                        ]}
                      >
                        <View
                          style={[
                            styles.progressBarFill,
                            {
                              width: `${Math.max(count > 0 ? 8 : 0, pct)}%`,
                              backgroundColor: cat.accentColor,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        ) : (
          /* History Tab */
          <>
            <View style={styles.filterRow}>
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'used', label: 'Used' },
                  { id: 'frozen', label: 'Frozen' },
                  { id: 'tossed', label: 'Discarded' },
                ] as { id: HistoryFilter; label: string }[]
              ).map((f) => {
                const active = historyFilter === f.id;
                return (
                  <Pressable
                    key={f.id}
                    onPress={() => setHistoryFilter(f.id)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active
                          ? colors.activePillBg
                          : colors.card,
                        borderColor: active
                          ? colors.activePillBg
                          : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        {
                          color: active
                            ? colors.activePillText
                            : colors.textSecondary,
                        },
                      ]}
                    >
                      {f.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {filteredLog.length === 0 ? (
              <View
                style={[
                  styles.emptyHistoryCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <FifoIcon
                  name="file-text"
                  size={26}
                  color={colors.textMuted}
                />
                <Text style={[styles.emptyHistoryTitle, { color: colors.text }]}>
                  No activity recorded yet
                </Text>
                <Text
                  style={[styles.emptyHistorySub, { color: colors.textMuted }]}
                >
                  {historyFilter === 'all'
                    ? 'Items you mark as Used, Frozen, or Discarded will show up here with timestamps.'
                    : `No ${outcomeStyleMap[historyFilter].label.toLowerCase()} items in your history yet.`}
                </Text>
              </View>
            ) : (
              <View style={styles.historyList}>
                {filteredLog.map((entry) => {
                  const meta = outcomeStyleMap[entry.action];
                  const catMeta = getCategoryMeta(entry.category);
                  return (
                    <View
                      key={entry.id}
                      style={[
                        styles.historyCard,
                        {
                          backgroundColor: colors.card,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.historyIconCircle,
                          {
                            backgroundColor: meta.bg,
                            borderColor: meta.border,
                          },
                        ]}
                      >
                        <FifoIcon name={meta.icon} size={16} color={meta.fg} />
                      </View>

                      <View style={styles.historyBody}>
                        <Text
                          style={[styles.historyName, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {entry.itemName}
                        </Text>
                        <Text
                          style={[
                            styles.historyMeta,
                            { color: colors.textMuted },
                          ]}
                          numberOfLines={1}
                        >
                          {catMeta.emoji} {catMeta.label} ·{' '}
                          {formatActivityTimestamp(entry.timestamp)}
                        </Text>
                      </View>

                      <View style={styles.historyRight}>
                        <View
                          style={[
                            styles.outcomeBadge,
                            {
                              backgroundColor: meta.bg,
                              borderColor: meta.border,
                            },
                          ]}
                        >
                          <Text
                            style={[styles.outcomeBadgeText, { color: meta.fg }]}
                          >
                            {meta.label}
                            {entry.quantity > 1 ? ` ×${entry.quantity}` : ''}
                          </Text>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        )}
      </ScrollView>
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
  tabSwitcher: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 16,
    borderWidth: 1,
    gap: 4,
    marginBottom: 14,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillText: {
    fontSize: 13,
    fontWeight: '800',
  },
  scoreCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 26,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 14,
  },
  ringWrapper: {
    width: 148,
    height: 148,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 16,
  },
  ringCenterText: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scorePct: {
    fontSize: 32,
    fontWeight: '900',
    color: '#047857',
    letterSpacing: -1,
  },
  scoreLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: '#059669',
    letterSpacing: 0.8,
    marginTop: 2,
  },
  heroHeadline: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  heroSubtitle: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 19,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  metricTile: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricValue: {
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  metricCaption: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginTop: 3,
  },
  breakdownCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 14,
  },
  habitsContainer: {
    gap: 14,
  },
  habitGroup: {
    gap: 8,
  },
  habitGroupLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  habitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  habitEmoji: {
    fontSize: 16,
  },
  habitName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
  },
  habitCountBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  habitCountText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyHint: {
    fontSize: 13,
    lineHeight: 18,
  },
  categoryRows: {
    gap: 12,
  },
  catRow: {
    gap: 6,
  },
  catRowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  catNameGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  catEmoji: {
    fontSize: 15,
  },
  catName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#334155',
  },
  catCountText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  progressBarTrack: {
    height: 7,
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  filterChipText: {
    fontSize: 13,
    fontWeight: '700',
  },
  emptyHistoryCard: {
    borderRadius: 24,
    padding: 28,
    borderWidth: 1,
    alignItems: 'center',
    gap: 8,
  },
  emptyHistoryTitle: {
    fontSize: 16,
    fontWeight: '800',
    marginTop: 4,
  },
  emptyHistorySub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  historyList: {
    gap: 10,
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  historyIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyBody: {
    flex: 1,
  },
  historyName: {
    fontSize: 14,
    fontWeight: '700',
  },
  historyMeta: {
    fontSize: 12,
    marginTop: 2,
  },
  historyRight: {
    alignItems: 'flex-end',
  },
  outcomeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  outcomeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
});
