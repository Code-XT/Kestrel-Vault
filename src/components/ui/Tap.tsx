import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import * as Haptics from 'expo-haptics';

export interface TapProps extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  pressedStyle?: StyleProp<ViewStyle>;
  haptic?: boolean;
}

/** Pressable with consistent pressed feedback (dim + slight scale) and optional haptic tick. */
export const Tap = React.memo(function Tap({ style, pressedStyle, haptic, onPress, ...rest }: TapProps) {
  return (
    <Pressable
      accessibilityRole="button"
      {...rest}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={({ pressed }) => [
        style,
        pressed && { opacity: 0.72, transform: [{ scale: 0.985 }] },
        pressed && pressedStyle,
        rest.disabled && { opacity: 0.45 },
      ]}
    />
  );
});
