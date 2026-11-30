import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

export interface SafeCameraPermission {
  granted: boolean;
  canAskAgain: boolean;
  isLoaded: boolean;
  requestPermission: () => Promise<boolean>;
}

/**
 * Cross-platform wrapper around VisionCamera permissions so Web never crashes
 * and native screens get consistent `{ granted, canAskAgain, requestPermission }`.
 */
export function useSafeCameraPermission(): SafeCameraPermission {
  const [granted, setGranted] = useState(false);
  const [canAskAgain, setCanAskAgain] = useState(true);
  const [isLoaded, setIsLoaded] = useState(Platform.OS === 'web');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Camera } = require('react-native-vision-camera');
      const status = Camera.getCameraPermissionStatus();
      setGranted(status === 'granted');
      // On Android, VisionCamera reports 'denied' before the first prompt too,
      // so keep canAskAgain true until requestCameraPermission() is actually denied.
      setCanAskAgain(true);
    } catch {
      setGranted(false);
    } finally {
      setIsLoaded(true);
    }
  }, []);

  const requestPermission = useCallback(async (): Promise<boolean> => {
    if (Platform.OS === 'web') return false;
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { Camera } = require('react-native-vision-camera');
      const result = await Camera.requestCameraPermission();
      const ok = result === 'granted';
      setGranted(ok);
      setCanAskAgain(result !== 'denied');
      return ok;
    } catch {
      return false;
    }
  }, []);

  return {
    granted,
    canAskAgain,
    isLoaded,
    requestPermission,
  };
}
