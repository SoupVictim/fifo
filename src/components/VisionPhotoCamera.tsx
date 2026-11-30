import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { Camera, useCameraDevice } from 'react-native-vision-camera';

export interface VisionPhotoCameraHandle {
  takePhotoUri: () => Promise<string | undefined>;
}

interface VisionPhotoCameraProps {
  isActive: boolean;
}

/**
 * Simple photo capture camera powered by VisionCamera.
 */
export const VisionPhotoCamera = forwardRef<
  VisionPhotoCameraHandle,
  VisionPhotoCameraProps
>(function VisionPhotoCamera({ isActive }, ref) {
  const cameraRef = useRef<Camera>(null);
  const device = useCameraDevice('back');

  useImperativeHandle(ref, () => ({
    takePhotoUri: async () => {
      if (!cameraRef.current) return undefined;
      const photo = await cameraRef.current.takePhoto({ flash: 'off' });
      return photo?.path ? `file://${photo.path}` : undefined;
    },
  }));

  if (!device) {
    return <View style={StyleSheet.absoluteFill} />;
  }

  return (
    <Camera
      ref={cameraRef}
      style={StyleSheet.absoluteFill}
      device={device}
      isActive={isActive}
      photo={true}
    />
  );
});
