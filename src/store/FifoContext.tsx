import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityLogEntry,
  ActivityOutcome,
  FifoSettings,
  FoodCategory,
  FoodHistoryEntry,
  FoodItem,
  ReminderLeadDays,
  ViewMode,
  WasteStats,
} from '../types/fifo';
import { addDaysToIso, formatReadableDate, getDaysRemaining, getTodayIso } from '../utils/dateParser';
import {
  cancelAllScheduledExpiryNotifications,
  cancelItemNotification,
  configureNotificationsHandler,
  ensureNotificationPermissions,
  scheduleExpiryNotification,
} from '../utils/notifications';

const STORAGE_KEYS = {
  ITEMS: '@fifo/items_v1',
  SETTINGS: '@fifo/settings_v1',
  STATS: '@fifo/stats_v1',
  ACTIVITY_LOG: '@fifo/activity_log_v1',
  NOTIF_PROMPTED: '@fifo/notif_prompted_v1',
  READ_ALERTS: '@fifo/read_alerts_v1',
  ONBOARDING_DONE: '@fifo/onboarding_done_v1',
};

const DEFAULT_SETTINGS: FifoSettings = {
  defaultReminderDays: 2,
  dailyDigestEnabled: true,
  dailyDigestHour: 9,
  openedCapDays: 3,
  autoBarcodeLookup: true,
  defaultViewMode: 'tiles',
  themeMode: 'light',
  accountName: 'My Household',
  notificationsEnabled: true,
};

const DEFAULT_STATS: WasteStats = {
  consumedCount: 18,
  expiredTossedCount: 2,
  frozenRescuedCount: 6,
};

const EMPTY_STATS: WasteStats = {
  consumedCount: 0,
  expiredTossedCount: 0,
  frozenRescuedCount: 0,
};

function createStarterItems(): FoodItem[] {
  const today = getTodayIso();
  return [
    {
      id: 'seed-1',
      name: 'Scottish Salmon Fillets (2pk)',
      brand: 'Waitrose Duchy',
      category: 'Raw',
      expiryDate: addDaysToIso(today, 1),
      createdAt: today,
      reminderDaysBefore: 1,
      isOpened: false,
    },
    {
      id: 'seed-2',
      name: 'Baby Leaf Spinach & Rocket',
      brand: 'Florette',
      category: 'Fresh',
      expiryDate: addDaysToIso(today, 2),
      createdAt: today,
      reminderDaysBefore: 2,
      isOpened: true,
      openedAt: today,
    },
    {
      id: 'seed-3',
      name: 'Greek Style Natural Yogurt',
      brand: 'Fage Total',
      category: 'Dairy',
      expiryDate: addDaysToIso(today, 3),
      createdAt: today,
      reminderDaysBefore: 2,
      isOpened: false,
    },
    {
      id: 'seed-4',
      name: 'British Whole Milk 2L',
      brand: 'Cravendale',
      category: 'Dairy',
      expiryDate: addDaysToIso(today, 5),
      createdAt: today,
      reminderDaysBefore: 2,
      isOpened: false,
    },
    {
      id: 'seed-5',
      name: 'Free Range Large Eggs',
      brand: 'Clarence Court',
      category: 'Fridge',
      quantity: 6,
      expiryDate: addDaysToIso(today, 8),
      createdAt: today,
      reminderDaysBefore: 3,
      isOpened: false,
    },
    {
      id: 'seed-6',
      name: 'Sliced Sourdough Loaf',
      brand: 'Gail’s Bakery',
      category: 'Frozen',
      expiryDate: addDaysToIso(today, 45),
      createdAt: today,
      reminderDaysBefore: 3,
      isOpened: false,
    },
  ];
}

interface AddFoodItemInput {
  name: string;
  brand?: string;
  barcode?: string;
  category: FoodCategory;
  quantity?: number;
  expiryDate: string;
  reminderDaysBefore: ReminderLeadDays;
  photoUri?: string;
}

interface FifoContextValue {
  items: FoodItem[];
  settings: FifoSettings;
  stats: WasteStats;
  activityLog: ActivityLogEntry[];
  viewMode: ViewMode;
  isLoaded: boolean;
  hasCompletedOnboarding: boolean;
  urgentAlerts: FoodItem[];
  readAlertKeys: string[];
  unreadAlertCount: number;
  markAlertRead: (alertKey: string) => Promise<void>;
  markAllAlertsRead: () => Promise<void>;
  setViewMode: (mode: ViewMode) => void;
  addItem: (input: AddFoodItemInput) => Promise<FoodItem>;
  updateItem: (id: string, patch: Partial<FoodItem>) => Promise<void>;
  markItemOpened: (id: string) => Promise<void>;
  moveItemToFreezer: (id: string) => Promise<void>;
  consumeItem: (id: string, count?: number) => Promise<void>;
  tossExpiredItem: (id: string) => Promise<void>;
  resolveMultiItem: (id: string, usedCount: number, tossedCount: number) => Promise<void>;
  updateSettings: (patch: Partial<FifoSettings>) => Promise<void>;
  resetDemoData: () => Promise<void>;
  wipeAllData: () => Promise<void>;
  completeOnboarding: (options?: { useStarterItems?: boolean }) => Promise<void>;
}

const FifoContext = createContext<FifoContextValue | undefined>(undefined);

export function FifoProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<FoodItem[]>([]);
  const [settings, setSettings] = useState<FifoSettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<WasteStats>(DEFAULT_STATS);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [viewMode, setViewModeState] = useState<ViewMode>('tiles');
  const [readAlertKeys, setReadAlertKeys] = useState<string[]>([]);
  const [hasCompletedOnboarding, setHasCompletedOnboarding] = useState(true);
  const [isLoaded, setIsLoaded] = useState(false);

  useEffect(() => {
    configureNotificationsHandler();
    (async () => {
      try {
        const [
          rawItems,
          rawSettings,
          rawStats,
          rawReadAlerts,
          rawActivityLog,
          rawOnboardingDone,
        ] = await Promise.all([
          AsyncStorage.getItem(STORAGE_KEYS.ITEMS),
          AsyncStorage.getItem(STORAGE_KEYS.SETTINGS),
          AsyncStorage.getItem(STORAGE_KEYS.STATS),
          AsyncStorage.getItem(STORAGE_KEYS.READ_ALERTS),
          AsyncStorage.getItem(STORAGE_KEYS.ACTIVITY_LOG),
          AsyncStorage.getItem(STORAGE_KEYS.ONBOARDING_DONE),
        ]);

        if (rawReadAlerts) {
          setReadAlertKeys(JSON.parse(rawReadAlerts));
        }

        if (rawActivityLog) {
          setActivityLog(JSON.parse(rawActivityLog));
        }

        if (rawSettings) {
          const parsedSettings: FifoSettings = {
            ...DEFAULT_SETTINGS,
            ...JSON.parse(rawSettings),
          };
          setSettings(parsedSettings);
          setViewModeState(parsedSettings.defaultViewMode);
        }

        const isFreshInstall = !rawItems && rawOnboardingDone !== '1';
        setHasCompletedOnboarding(!isFreshInstall);

        if (rawItems) {
          setItems(JSON.parse(rawItems));
        } else if (isFreshInstall) {
          setItems([]);
          setStats(EMPTY_STATS);
        } else {
          const starter = createStarterItems();
          setItems(starter);
          await AsyncStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(starter));
        }

        if (rawStats) {
          setStats({ ...DEFAULT_STATS, ...JSON.parse(rawStats) });
        }
      } catch {
        setItems(createStarterItems());
      } finally {
        setIsLoaded(true);
      }
    })();
  }, []);

  const persistItems = useCallback(async (next: FoodItem[]) => {
    setItems(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.ITEMS, JSON.stringify(next));
    } catch {
      // Ignore storage write error
    }
  }, []);

  const persistSettings = useCallback(async (next: FifoSettings) => {
    setSettings(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }, []);

  const persistStats = useCallback(async (next: WasteStats) => {
    setStats(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.STATS, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }, []);

  const persistActivityLog = useCallback(async (next: ActivityLogEntry[]) => {
    setActivityLog(next);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.ACTIVITY_LOG, JSON.stringify(next));
    } catch {
      // Ignore
    }
  }, []);

  const appendActivityEntries = useCallback(
    async (
      item: FoodItem,
      entries: { action: ActivityOutcome; quantity: number }[]
    ) => {
      const valid = entries.filter((e) => e.quantity > 0);
      if (valid.length === 0) return;
      const nowIso = new Date().toISOString();
      const newLogs: ActivityLogEntry[] = valid.map((e, idx) => ({
        id: `act-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        itemName: item.name,
        brand: item.brand,
        category: item.category,
        action: e.action,
        quantity: e.quantity,
        timestamp: nowIso,
      }));
      const next = [...newLogs, ...activityLog].slice(0, 500);
      await persistActivityLog(next);
    },
    [activityLog, persistActivityLog]
  );

  const setViewMode = useCallback(
    (mode: ViewMode) => {
      setViewModeState(mode);
      const updated = { ...settings, defaultViewMode: mode };
      persistSettings(updated);
    },
    [settings, persistSettings]
  );

  const addItem = useCallback(
    async (input: AddFoodItemInput): Promise<FoodItem> => {
      const itemId = `fifo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const qty = Math.max(1, Math.round(input.quantity ?? 1));
      const notifId =
        settings.notificationsEnabled !== false
          ? await scheduleExpiryNotification(
              {
                id: itemId,
                name: input.name,
                category: input.category,
                quantity: qty,
                expiryDate: input.expiryDate,
                reminderDaysBefore: input.reminderDaysBefore,
              },
              settings.dailyDigestHour
            )
          : undefined;

      const initialEntry: FoodHistoryEntry = {
        id: `hist-${Date.now()}`,
        timestamp: new Date().toISOString(),
        action: 'Added to Kitchen',
        details: `${qty > 1 ? `Qty ${qty} • ` : ''}${input.category} • Exp ${formatReadableDate(input.expiryDate)}`,
      };
      const newItem: FoodItem = {
        id: itemId,
        name: input.name.trim() || 'Food Item',
        brand: input.brand?.trim() || undefined,
        barcode: input.barcode,
        category: input.category,
        quantity: qty,
        expiryDate: input.expiryDate,
        createdAt: getTodayIso(),
        reminderDaysBefore: input.reminderDaysBefore,
        notificationId: notifId,
        isOpened: false,
        photoUri: input.photoUri,
        history: [initialEntry],
      };

      const next = [newItem, ...items];
      await persistItems(next);
      return newItem;
    },
    [
      items,
      persistItems,
      settings.dailyDigestHour,
      settings.notificationsEnabled,
    ]
  );

  const updateItem = useCallback(
    async (id: string, patch: Partial<FoodItem>) => {
      const existing = items.find((i) => i.id === id);
      if (!existing) return;

      const merged: FoodItem = { ...existing, ...patch };
      if (
        patch.expiryDate !== undefined ||
        patch.reminderDaysBefore !== undefined ||
        patch.name !== undefined
      ) {
        await cancelItemNotification(existing.notificationId);
        merged.notificationId =
          settings.notificationsEnabled !== false
            ? await scheduleExpiryNotification(merged, settings.dailyDigestHour)
            : undefined;
      }

      if (!patch.history) {
        const changes: string[] = [];
        if (patch.name !== undefined && patch.name !== existing.name) {
          changes.push(`Name → ${patch.name}`);
        }
        if (
          patch.quantity !== undefined &&
          patch.quantity !== (existing.quantity ?? 1)
        ) {
          changes.push(`Qty ${existing.quantity ?? 1} → ${patch.quantity}`);
        }
        if (
          patch.expiryDate !== undefined &&
          patch.expiryDate !== existing.expiryDate
        ) {
          changes.push(`Expiry → ${formatReadableDate(patch.expiryDate)}`);
        }
        if (
          patch.category !== undefined &&
          patch.category !== existing.category
        ) {
          changes.push(`Category → ${patch.category}`);
        }
        if (
          patch.reminderDaysBefore !== undefined &&
          patch.reminderDaysBefore !== existing.reminderDaysBefore
        ) {
          changes.push(`Alert → ${patch.reminderDaysBefore}d before`);
        }
        if (
          patch.photoUri !== undefined &&
          patch.photoUri !== existing.photoUri
        ) {
          changes.push(patch.photoUri ? 'Photo updated' : 'Photo removed');
        }
        if (
          patch.barcode !== undefined &&
          patch.barcode !== existing.barcode
        ) {
          changes.push('Barcode updated');
        }

        if (changes.length > 0) {
          const entry: FoodHistoryEntry = {
            id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            timestamp: new Date().toISOString(),
            action: patch.isOpened && !existing.isOpened
              ? 'Marked Opened'
              : patch.category === 'Frozen' && existing.category !== 'Frozen'
              ? 'Moved to Freezer'
              : 'Updated Details',
            details: changes.join(' • '),
          };
          merged.history = [entry, ...(existing.history ?? [])];
        }
      }

      const next = items.map((i) => (i.id === id ? merged : i));
      await persistItems(next);
    },
    [
      items,
      persistItems,
      settings.dailyDigestHour,
      settings.notificationsEnabled,
    ]
  );

  const markItemOpened = useCallback(
    async (id: string) => {
      const existing = items.find((i) => i.id === id);
      if (!existing) return;

      const currentDays = getDaysRemaining(existing.expiryDate);
      const cappedDate =
        currentDays > settings.openedCapDays
          ? addDaysToIso(getTodayIso(), settings.openedCapDays)
          : existing.expiryDate;

      await updateItem(id, {
        isOpened: true,
        openedAt: getTodayIso(),
        expiryDate: cappedDate,
        reminderDaysBefore: 1,
      });
    },
    [items, settings.openedCapDays, updateItem]
  );

  const moveItemToFreezer = useCallback(
    async (id: string) => {
      const existing = items.find((i) => i.id === id);
      if (!existing) return;

      const baseDate =
        getDaysRemaining(existing.expiryDate) < 0 ? getTodayIso() : existing.expiryDate;
      const extendedDate = addDaysToIso(baseDate, 90);

      await updateItem(id, {
        category: 'Frozen',
        expiryDate: extendedDate,
        reminderDaysBefore: 3,
      });

      await persistStats({
        ...stats,
        frozenRescuedCount: stats.frozenRescuedCount + 1,
      });
      await appendActivityEntries(existing, [
        { action: 'frozen', quantity: existing.quantity ?? 1 },
      ]);
    },
    [items, updateItem, stats, persistStats, appendActivityEntries]
  );

  const consumeItem = useCallback(
    async (id: string, count?: number) => {
      const existing = items.find((i) => i.id === id);
      if (!existing) return;
      const currentQty = existing.quantity ?? 1;
      const used = count !== undefined ? Math.min(currentQty, Math.max(1, count)) : currentQty;
      const remaining = currentQty - used;

      if (remaining <= 0) {
        if (existing.notificationId) {
          await cancelItemNotification(existing.notificationId);
        }
        const next = items.filter((i) => i.id !== id);
        await persistItems(next);
      } else {
        const entry: FoodHistoryEntry = {
          id: `hist-${Date.now()}`,
          timestamp: new Date().toISOString(),
          action: `Used ${used}`,
          details: `${remaining} remaining`,
        };
        const next = items.map((i) =>
          i.id === id
            ? {
                ...i,
                quantity: remaining,
                history: [entry, ...(i.history ?? [])],
              }
            : i
        );
        await persistItems(next);
      }

      await persistStats({
        ...stats,
        consumedCount: stats.consumedCount + used,
      });
      await appendActivityEntries(existing, [{ action: 'used', quantity: used }]);
    },
    [items, persistItems, stats, persistStats, appendActivityEntries]
  );

  const tossExpiredItem = useCallback(
    async (id: string) => {
      const existing = items.find((i) => i.id === id);
      if (!existing) return;
      const currentQty = existing.quantity ?? 1;
      if (existing.notificationId) {
        await cancelItemNotification(existing.notificationId);
      }
      const next = items.filter((i) => i.id !== id);
      await persistItems(next);
      await persistStats({
        ...stats,
        expiredTossedCount: stats.expiredTossedCount + currentQty,
      });
      await appendActivityEntries(existing, [
        { action: 'tossed', quantity: currentQty },
      ]);
    },
    [items, persistItems, stats, persistStats, appendActivityEntries]
  );

  const resolveMultiItem = useCallback(
    async (id: string, usedCount: number, tossedCount: number) => {
      const existing = items.find((i) => i.id === id);
      if (!existing) return;
      const currentQty = existing.quantity ?? 1;
      const safeUsed = Math.max(0, Math.min(currentQty, usedCount));
      const safeTossed = Math.max(0, Math.min(currentQty - safeUsed, tossedCount));
      const remaining = currentQty - safeUsed - safeTossed;

      if (remaining <= 0) {
        if (existing.notificationId) {
          await cancelItemNotification(existing.notificationId);
        }
        await persistItems(items.filter((i) => i.id !== id));
      } else {
        await persistItems(
          items.map((i) =>
            i.id === id ? { ...i, quantity: remaining } : i
          )
        );
      }

      await persistStats({
        ...stats,
        consumedCount: stats.consumedCount + safeUsed,
        expiredTossedCount: stats.expiredTossedCount + safeTossed,
      });
      await appendActivityEntries(existing, [
        { action: 'used', quantity: safeUsed },
        { action: 'tossed', quantity: safeTossed },
      ]);
    },
    [items, persistItems, stats, persistStats, appendActivityEntries]
  );

  const updateSettings = useCallback(
    async (patch: Partial<FifoSettings>) => {
      const next = { ...settings, ...patch };
      if (patch.notificationsEnabled === false) {
        await cancelAllScheduledExpiryNotifications();
      }
      await persistSettings(next);
    },
    [settings, persistSettings]
  );

  const resetDemoData = useCallback(async () => {
    const starter = createStarterItems();
    await persistItems(starter);
    await persistStats(DEFAULT_STATS);
    await persistActivityLog([]);
  }, [persistItems, persistStats, persistActivityLog]);

  const wipeAllData = useCallback(async () => {
    await cancelAllScheduledExpiryNotifications();
    await persistItems([]);
    await persistStats(EMPTY_STATS);
    await persistActivityLog([]);
    setReadAlertKeys([]);
    try {
      await AsyncStorage.setItem(STORAGE_KEYS.READ_ALERTS, JSON.stringify([]));
    } catch {
      // Ignore
    }
  }, [persistItems, persistStats, persistActivityLog]);

  const completeOnboarding = useCallback(
    async (options?: { useStarterItems?: boolean }) => {
      if (options?.useStarterItems && items.length === 0) {
        const starter = createStarterItems();
        await persistItems(starter);
        await persistStats(DEFAULT_STATS);
      } else if (!options?.useStarterItems && items.length === 0) {
        await persistItems([]);
      }
      setHasCompletedOnboarding(true);
      try {
        await AsyncStorage.setItem(STORAGE_KEYS.ONBOARDING_DONE, '1');
      } catch {
        // Ignore
      }
    },
    [items.length, persistItems, persistStats]
  );

  const urgentAlerts = useMemo(() => {
    return items
      .filter((item) => getDaysRemaining(item.expiryDate) <= 2)
      .sort(
        (a, b) =>
          getDaysRemaining(a.expiryDate) - getDaysRemaining(b.expiryDate)
      );
  }, [items]);

  const unreadAlertCount = useMemo(() => {
    return urgentAlerts.filter(
      (item) => !readAlertKeys.includes(`${item.id}:${item.expiryDate}`)
    ).length;
  }, [urgentAlerts, readAlertKeys]);

  const markAlertRead = useCallback(
    async (alertKey: string) => {
      if (readAlertKeys.includes(alertKey)) return;
      const next = [...readAlertKeys, alertKey];
      setReadAlertKeys(next);
      try {
        await AsyncStorage.setItem(
          STORAGE_KEYS.READ_ALERTS,
          JSON.stringify(next)
        );
      } catch {
        // Ignore
      }
    },
    [readAlertKeys]
  );

  const markAllAlertsRead = useCallback(async () => {
    const allKeys = urgentAlerts.map(
      (item) => `${item.id}:${item.expiryDate}`
    );
    const merged = Array.from(new Set([...readAlertKeys, ...allKeys]));
    setReadAlertKeys(merged);
    try {
      await AsyncStorage.setItem(
        STORAGE_KEYS.READ_ALERTS,
        JSON.stringify(merged)
      );
    } catch {
      // Ignore
    }
  }, [urgentAlerts, readAlertKeys]);

  return (
    <FifoContext.Provider
      value={{
        items,
        settings,
        stats,
        activityLog,
        viewMode,
        isLoaded,
        hasCompletedOnboarding,
        urgentAlerts,
        readAlertKeys,
        unreadAlertCount,
        markAlertRead,
        markAllAlertsRead,
        setViewMode,
        addItem,
        updateItem,
        markItemOpened,
        moveItemToFreezer,
        consumeItem,
        tossExpiredItem,
        resolveMultiItem,
        updateSettings,
        resetDemoData,
        wipeAllData,
        completeOnboarding,
      }}
    >
      {children}
    </FifoContext.Provider>
  );
}

export function useFifo(): FifoContextValue {
  const ctx = useContext(FifoContext);
  if (!ctx) {
    throw new Error('useFifo must be used within a FifoProvider');
  }
  return ctx;
}
