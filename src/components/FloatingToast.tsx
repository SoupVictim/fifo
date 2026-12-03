import React, { useEffect, useRef } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { FifoIcon } from './FifoIcon';

export interface FloatingToastData {
  title: string;
  subtitle?: string;
}

interface FloatingToastProps {
  toast: FloatingToastData | null;
  bottomOffset: number;
  onDismiss: () => void;
}

/**
 * Floating bottom swipe-to-dismiss confirmation banner matching the Kitchen feed toast.
 */
export function FloatingToast({
  toast,
  bottomOffset,
  onDismiss,
}: FloatingToastProps) {
  const toastPan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const isDismissingRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const triggerDismiss = () => {
    if (isDismissingRef.current) return;
    isDismissingRef.current = true;
    Animated.timing(toastPan, {
      toValue: { x: 0, y: 90 },
      duration: 180,
      useNativeDriver: true,
    }).start(() => {
      onDismissRef.current();
    });
  };

  useEffect(() => {
    if (!toast) return;
    isDismissingRef.current = false;
    toastPan.setValue({ x: 0, y: 0 });
  }, [toast, toastPan]);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        Math.abs(gesture.dx) > 8 || gesture.dy > 8,
      onPanResponderMove: (_, gesture) => {
        if (isDismissingRef.current) return;
        toastPan.setValue({
          x: gesture.dx,
          y: Math.max(0, gesture.dy),
        });
      },
      onPanResponderRelease: (_, gesture) => {
        if (isDismissingRef.current) return;
        if (Math.abs(gesture.dx) > 70 || gesture.dy > 32) {
          isDismissingRef.current = true;
          const targetX =
            Math.abs(gesture.dx) > 70 ? (gesture.dx > 0 ? 380 : -380) : 0;
          const targetY = gesture.dy > 32 ? 110 : 0;
          Animated.timing(toastPan, {
            toValue: { x: targetX, y: targetY },
            duration: 160,
            useNativeDriver: true,
          }).start(() => {
            onDismissRef.current();
          });
        } else {
          Animated.spring(toastPan, {
            toValue: { x: 0, y: 0 },
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  if (!toast) return null;

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.toast,
        {
          bottom: bottomOffset,
          transform: [{ translateX: toastPan.x }, { translateY: toastPan.y }],
        },
      ]}
    >
      <View style={styles.toastIcon}>
        <FifoIcon name="check" size={16} color="#FFFFFF" strokeWidth={3} />
      </View>
      <View style={styles.toastBody}>
        <Text style={styles.toastTitle} numberOfLines={2}>
          {toast.title}
        </Text>
        <Text style={styles.toastSub}>
          {toast.subtitle ? `${toast.subtitle} • ` : ''}Swipe to dismiss
        </Text>
      </View>
      <Pressable
        onPress={triggerDismiss}
        style={styles.toastClose}
        accessibilityLabel="Dismiss notification"
      >
        <FifoIcon name="x" size={16} color="#A7F3D0" />
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#065F46',
    borderWidth: 1.5,
    borderColor: '#10B981',
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 14,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 10,
    zIndex: 40,
  },
  toastIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  toastBody: {
    flex: 1,
  },
  toastTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  toastSub: {
    color: '#A7F3D0',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 1,
  },
  toastClose: {
    padding: 4,
  },
});
