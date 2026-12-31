import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { create } from 'zustand';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

interface ToastState {
  message: string | null;
  icon: keyof typeof Feather.glyphMap;
  key: number;
  show: (message: string, icon?: keyof typeof Feather.glyphMap) => void;
  hide: () => void;
}

export const useToast = create<ToastState>((set) => ({
  message: null,
  icon: 'check',
  key: 0,
  show: (message, icon = 'check') => set((s) => ({ message, icon, key: s.key + 1 })),
  hide: () => set({ message: null }),
}));

export const toast = (message: string, icon?: keyof typeof Feather.glyphMap) => useToast.getState().show(message, icon);

/** Single app-wide toast host; mount once near the root. */
export function ToastHost() {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const { message, icon, key, hide } = useToast();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(hide, 2200);
    return () => clearTimeout(t);
  }, [key, message, hide]);

  if (!message) return null;
  return (
    <Animated.View
      key={key}
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(160)}
      style={[styles.toast, shadow.float, { bottom: insets.bottom + 92 }]}
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="alert"
    >
      <Feather name={icon} size={16} color={colors.mint} />
      <Text style={styles.text} numberOfLines={2}>
        {message}
      </Text>
    </Animated.View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    toast: {
      position: 'absolute',
      alignSelf: 'center',
      maxWidth: '86%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      backgroundColor: colors.dock,
      paddingVertical: 11,
      paddingHorizontal: space.lg,
      borderRadius: radii.pill,
    },
    text: { color: colors.dockInk, fontSize: 14, fontFamily: font.semibold, flexShrink: 1 },
  }),
);
