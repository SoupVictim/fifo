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
    (payload: unknown, frameWidth: number, frameHeight: number) => {
      if (!autoScanEnabled || !payload) return;

      // Support both single Text object and Text[] shapes from plugin versions
      const item = Array.isArray(payload) ? payload[0] : payload;
      if (!item || typeof item !== 'object') return;

      const typed = item as {
        resultText?: string;
        blocks?: Array<{
          blockText?: string;
          blockFrame?: {
            x?: number;
            y?: number;
            width?: number;
            height?: number;
            boundingCenterX?: number;
            boundingCenterY?: number;
          };
        }>;
      };

      // Filter blocks to the center green focus box in upright portrait coordinates
      if (Array.isArray(typed.blocks) && typed.blocks.length > 0 && frameWidth > 0 && frameHeight > 0) {
        const uprightW = Math.min(frameWidth, frameHeight);
        const uprightH = Math.max(frameWidth, frameHeight);
        const minX = uprightW * 0.05;
        const maxX = uprightW * 0.95;
        const minY = uprightH * 0.28;
        const maxY = uprightH * 0.72;

        const focusedTexts: string[] = [];
        for (const block of typed.blocks) {
          const f = block?.blockFrame;
          const text = block?.blockText;
          if (!f || !text) continue;
          const cx =
            f.boundingCenterX !== undefined
              ? f.boundingCenterX
              : (f.x ?? 0) + (f.width ?? 0) / 2;
          const cy =
            f.boundingCenterY !== undefined
              ? f.boundingCenterY
              : (f.y ?? 0) + (f.height ?? 0) / 2;
          if (cx >= minX && cx <= maxX && cy >= minY && cy <= maxY) {
            focusedTexts.push(text);
          }
        }

        if (focusedTexts.length > 0) {
          onTextRecognized(focusedTexts.join('\n'));
        }
        return;
      }

      if (typeof typed.resultText === 'string' && typed.resultText.trim().length > 0) {
        onTextRecognized(typed.resultText);
      }
    },
    [autoScanEnabled, onTextRecognized]
  );

  const frameProcessor = useFrameProcessor(
    (frame) => {
      'worklet';
      if (!autoScanEnabled) return;
      const now = Date.now();
      if (now - lastScanTs.value < 330) return;
      lastScanTs.value = now;
      const data = scanText(frame);
      if (data) {
        handleWorkletText(data, frame.width, frame.height);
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
