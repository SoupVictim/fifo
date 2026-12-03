import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FifoIcon } from './FifoIcon';
import { router, usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { useFifoTheme } from '../utils/theme';

export function FloatingTabBar() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { colors } = useFifoTheme();

  if (
    pathname.startsWith('/item/') ||
    pathname === '/settings' ||
    pathname === '/notifications' ||
    pathname === '/onboarding'
  ) {
    return null;
  }

  const navigate = (route: '/' | '/scan' | '/stats') => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
    router.push(route);
  };

  const isHome = pathname === '/' || pathname === '/index';
  const isScan = pathname === '/scan';
  const isStats = pathname === '/stats';

  return (
    <View
      style={[
        styles.dockedBar,
        {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View style={styles.tabRow}>
        {/* Kitchen / Items Tab */}
        <Pressable
          onPress={() => navigate('/')}
          style={({ pressed }) => [
            styles.navItem,
            isHome && { backgroundColor: colors.accentSoft },
            pressed && styles.pressed,
          ]}
        >
          <FifoIcon
            name="grid"
            size={19}
            color={isHome ? colors.accent : colors.textMuted}
          />
          <Text
            style={[
              styles.navLabel,
              { color: colors.textMuted },
              isHome && { color: colors.accentText, fontWeight: '700' },
            ]}
          >
            Kitchen
          </Text>
        </Pressable>

        {/* Center Elevated Scan Trigger */}
        <Pressable
          onPress={() => navigate('/scan')}
          style={({ pressed }) => [
            styles.scanCapsule,
            isScan && styles.scanCapsuleActive,
            pressed && styles.scanPressed,
          ]}
        >
          <FifoIcon name="maximize" size={17} color="#FFFFFF" />
          <Text style={styles.scanCapsuleText}>Scan</Text>
        </Pressable>

        {/* Freshness & Waste Tracker Tab */}
        <Pressable
          onPress={() => navigate('/stats')}
          style={({ pressed }) => [
            styles.navItem,
            isStats && { backgroundColor: colors.accentSoft },
            pressed && styles.pressed,
          ]}
        >
          <FifoIcon
            name="pie-chart"
            size={19}
            color={isStats ? colors.accent : colors.textMuted}
          />
          <Text
            style={[
              styles.navLabel,
              { color: colors.textMuted },
              isStats && { color: colors.accentText, fontWeight: '700' },
            ]}
          >
            Freshness
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dockedBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    paddingHorizontal: 10,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 12,
    zIndex: 50,
  },
  tabRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    gap: 4,
  },
  navItem: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
    minWidth: 68,
  },
  navItemActive: {
    backgroundColor: '#ECFDF5',
  },
  navLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
    letterSpacing: -0.1,
  },
  navLabelActive: {
    color: '#047857',
    fontWeight: '700',
  },
  scanCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#059669',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    marginHorizontal: 2,
    shadowColor: '#059669',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  scanCapsuleActive: {
    backgroundColor: '#047857',
  },
  scanCapsuleText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: -0.1,
  },
  pressed: {
    opacity: 0.75,
    transform: [{ scale: 0.97 }],
  },
  scanPressed: {
    transform: [{ scale: 0.95 }],
  },
});
