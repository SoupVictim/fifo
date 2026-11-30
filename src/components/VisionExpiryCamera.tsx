import React, {
  forwardRef,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Camera,
  useCameraDevice,
  useFrameProcessor,
} from 'react-native-vision-camera';
import { useTextRecognition } from 'react-native-vision-camera-text-recognition';
import { useRunOnJS, useSharedValue } from 'react-native-worklets-core';

export interface VisionExpiryCameraHandle {
  takePhotoUri: () => Promise<string | undefined>;
  refocusCenter: () => void;
}

interface VisionExpiryCameraProps {
  isActive: boolean;
  autoScanEnabled: boolean;
  zoomPreset: number;
  torchEnabled: boolean;
  onTextRecognized: (text: string) => void;
}

/**
 * Live zero-flash expiry date scanner powered by VisionCamera + ML Kit Frame Processor.
 * Runs text recognition at 2 fps directly on preview frames without triggering takePictureAsync.
 */
export const VisionExpiryCamera = forwardRef<
  VisionExpiryCameraHandle,
  VisionExpiryCameraProps
>(function VisionExpiryCamera(
  { isActive, autoScanEnabled, zoomPreset, torchEnabled, onTextRecognized },
  ref
) {
  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('back');
  const options = useMemo(() => ({ language: 'latin' as const }), []);
  const { scanText } = useTextRecognition(options);
  const lastScanTs = useSharedValue(0);

  useImperativeHandle(ref, () => ({
    takePhotoUri: async () => {
      if (!cameraRef.current) return undefined;
      const photo = await cameraRef.current.takePhoto({
        flash: torchEnabled ? 'on' : 'off',
      });
      return photo?.path ? `file://${photo.path}` : undefined;
    },
    refocusCenter: () => {
      if (!cameraRef.current || !device?.supportsFocus) return;
      cameraRef.current.focus({ x: 0.5, y: 0.5 }).catch(() => {});
    },
  }));

  const handleWorkletText = useRunOnJS(
    (payload: unknown) => {
      if (!autoScanEnabled || !payload) return;

      // Support both single Text object and Text[] shapes from plugin versions
      const item = Array.isArray(payload) ? payload[0] : payload;
      if (!item || typeof item !== 'object') return;

      const resultText = (item as { resultText?: string }).resultText;
      if (typeof resultText === 'string' && resultText.trim().length > 0) {
        onTextRecognized(resultText);
      }
    },
    [autoScanEnabled, onTextRecognized]
  );

  const frameProcessor = useFrameProcessor(
    (frame) => {
      'worklet';
      if (!autoScanEnabled) return;
      const now = Date.now();
      if (now - lastScanTs.value < 500) return;
      lastScanTs.value = now;
      const data = scanText(frame);
      if (data) {
        handleWorkletText(data);
      }
    },
    [autoScanEnabled, scanText, handleWorkletText, lastScanTs]
  );

  if (!device) {
    return <View style={StyleSheet.absoluteFill} />;
  }

  const computedZoom = Math.min(
    device.maxZoom,
    device.neutralZoom * (1 + zoomPreset * 4)
  );

  return (
    <Camera
      ref={cameraRef}
      style={StyleSheet.absoluteFill}
      device={device}
      isActive={isActive}
      pixelFormat="yuv"
      photo={true}
      zoom={computedZoom}
      torch={torchEnabled && device.hasTorch ? 'on' : 'off'}
      frameProcessor={frameProcessor}
    />
  );
});
