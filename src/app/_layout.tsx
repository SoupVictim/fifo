import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { router, Slot, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { FifoProvider, useFifo } from '../store/FifoContext';
import { FloatingTabBar } from '../components/FloatingTabBar';
import { useFifoTheme } from '../utils/theme';
import { subscribeToNotificationResponses } from '../utils/notifications';

function RootShell() {
  const pathname = usePathname();
  const { isDark, colors } = useFifoTheme();
  const { isLoaded, hasCompletedOnboarding } = useFifo();

  useEffect(() => {
    if (isLoaded && !hasCompletedOnboarding && pathname !== '/onboarding') {
      router.replace('/onboarding');
    }
  }, [isLoaded, hasCompletedOnboarding, pathname]);

  useEffect(() => {
    const unsubscribe = subscribeToNotificationResponses((targetRoute) => {
      router.push(targetRoute as '/notifications');
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (
      Platform.OS !== 'android' ||
      Constants.executionEnvironment === ExecutionEnvironment.StoreClient
    ) {
      return;
    }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const NavigationBar = require('expo-navigation-bar');
      if (NavigationBar?.setStyle) {
        NavigationBar.setStyle(isDark ? 'light' : 'dark');
      }
    } catch {
      // Ignore if native module isn't linked in older dev-client APK
    }
  }, [isDark]);

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Slot />
      <FloatingTabBar />
    </View>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <FifoProvider>
        <RootShell />
      </FifoProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
});
