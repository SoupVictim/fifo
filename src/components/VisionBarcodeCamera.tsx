import React from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Camera,
  useCameraDevice,
  useCodeScanner,
} from 'react-native-vision-camera';

interface VisionBarcodeCameraProps {
  isActive: boolean;
  onBarcodeScanned: (code: string) => void;
}

/**
 * Live barcode scanner powered by VisionCamera's built-in ML Kit CodeScanner.
 */
export function VisionBarcodeCamera({
  isActive,
  onBarcodeScanned,
}: VisionBarcodeCameraProps) {
  const device = useCameraDevice('back');

  const codeScanner = useCodeScanner({
    codeTypes: ['ean-13', 'ean-8', 'upc-a', 'upc-e'],
    onCodeScanned: (codes) => {
      const value = codes[0]?.value;
      if (value) {
        onBarcodeScanned(value);
      }
    },
  });

  if (!device) {
    return <View style={StyleSheet.absoluteFill} />;
  }

  return (
    <Camera
      style={StyleSheet.absoluteFill}
      device={device}
      isActive={isActive}
      codeScanner={codeScanner}
    />
  );
}
