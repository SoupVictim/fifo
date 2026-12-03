export type FoodCategory = 'Fridge' | 'Fresh' | 'Dairy' | 'Raw' | 'Frozen' | 'Pantry';

export type ReminderLeadDays = 1 | 2 | 3;

export type ViewMode = 'tiles' | 'list';

export type SortOption = 'expiry' | 'name' | 'category';

export type ThemeMode = 'light' | 'dark' | 'system';

export interface FoodHistoryEntry {
  id: string;
  /** ISO timestamp */
  timestamp: string;
  action: string;
  details?: string;
}

export interface FoodItem {
  id: string;
  name: string;
  brand?: string;
  barcode?: string;
  category: FoodCategory;
  /** Item count (e.g. 6 for a box of eggs); defaults to 1 */
  quantity?: number;
  /** ISO date string YYYY-MM-DD */
  expiryDate: string;
  createdAt: string;
  reminderDaysBefore: ReminderLeadDays;
  notificationId?: string;
  isOpened: boolean;
  openedAt?: string;
  /** Optional photo URI captured by user or fetched via barcode */
  photoUri?: string;
  /** Chronological history of updates (newest first) */
  history?: FoodHistoryEntry[];
}

export interface FifoSettings {
  defaultReminderDays: ReminderLeadDays;
  dailyDigestEnabled: boolean;
  /** 24-hour clock hour for daily digest notification (e.g., 9 = 09:00, 17 = 17:00) */
  dailyDigestHour: number;
  /** Number of days an item stays fresh once marked 'Opened' */
  openedCapDays: number;
  autoBarcodeLookup: boolean;
  defaultViewMode: ViewMode;
  themeMode?: ThemeMode;
  accountName?: string;
  notificationsEnabled?: boolean;
}

export interface WasteStats {
  consumedCount: number;
  expiredTossedCount: number;
  frozenRescuedCount: number;
}

export type ActivityOutcome = 'used' | 'tossed' | 'frozen';

export interface ActivityLogEntry {
  id: string;
  itemName: string;
  brand?: string;
  category: FoodCategory;
  action: ActivityOutcome;
  quantity: number;
  /** ISO timestamp */
  timestamp: string;
}

export interface CategoryMeta {
  id: FoodCategory;
  label: string;
  emoji: string;
  accentColor: string;
  softBg: string;
  borderColor: string;
  description: string;
}
