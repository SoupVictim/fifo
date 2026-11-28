import { useColorScheme } from 'react-native';
import { useFifo } from '../store/FifoContext';
import { ThemeMode } from '../types/fifo';

export interface FifoColorPalette {
  bg: string;
  card: string;
  cardAlt: string;
  inputBg: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  borderStrong: string;
  divider: string;
  ringTrack: string;
  accent: string;
  accentSoft: string;
  accentText: string;
  activePillBg: string;
  activePillText: string;
  completedCardBg: string;
  completedCardBorder: string;
  completedText: string;
  dangerSoft: string;
  dangerBorder: string;
  dangerText: string;
  warningSoft: string;
  warningBorder: string;
  warningText: string;
  infoSoft: string;
  infoBorder: string;
  infoText: string;
}

export const LIGHT_COLORS: FifoColorPalette = {
  bg: '#F8FAFC',
  card: '#FFFFFF',
  cardAlt: '#F1F5F9',
  inputBg: '#F8FAFC',
  text: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  border: '#E2E8F0',
  borderStrong: '#CBD5E1',
  divider: '#F1F5F9',
  ringTrack: '#E2E8F0',
  accent: '#059669',
  accentSoft: '#ECFDF5',
  accentText: '#047857',
  activePillBg: '#0F172A',
  activePillText: '#FFFFFF',
  completedCardBg: '#DCFCE7',
  completedCardBorder: '#10B981',
  completedText: '#065F46',
  dangerSoft: '#FEF2F2',
  dangerBorder: '#FECACA',
  dangerText: '#991B1B',
  warningSoft: '#FFFBEB',
  warningBorder: '#FDE68A',
  warningText: '#92400E',
  infoSoft: '#F0F9FF',
  infoBorder: '#BAE6FD',
  infoText: '#075985',
};

export const DARK_COLORS: FifoColorPalette = {
  bg: '#0B1220',
  card: '#141D2F',
  cardAlt: '#1E293B',
  inputBg: '#0F172A',
  text: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  border: '#243247',
  borderStrong: '#334155',
  divider: '#1E293B',
  ringTrack: '#243247',
  accent: '#10B981',
  accentSoft: '#064E3B',
  accentText: '#6EE7B7',
  activePillBg: '#10B981',
  activePillText: '#064E3B',
  completedCardBg: '#052E24',
  completedCardBorder: '#059669',
  completedText: '#A7F3D0',
  dangerSoft: '#3B1219',
  dangerBorder: '#7F1D1D',
  dangerText: '#FCA5A5',
  warningSoft: '#2E2009',
  warningBorder: '#78350F',
  warningText: '#FDE68A',
  infoSoft: '#0B253C',
  infoBorder: '#1E4E79',
  infoText: '#7DD3FC',
};

export function useFifoTheme(): {
  isDark: boolean;
  themeMode: ThemeMode;
  colors: FifoColorPalette;
} {
  const { settings } = useFifo();
  const systemScheme = useColorScheme();
  const themeMode: ThemeMode = settings.themeMode ?? 'light';
  const isDark =
    themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');

  return {
    isDark,
    themeMode,
    colors: isDark ? DARK_COLORS : LIGHT_COLORS,
  };
}
