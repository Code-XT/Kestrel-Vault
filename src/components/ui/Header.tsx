import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { IconButton } from './primitives';

/** Compact screen header: back/close on the left, centred title, actions on the right. */
export function Header({
  title,
  onBack,
  backIcon = 'chevron-left',
  right,
  onAccent,
}: {
  title?: string;
  onBack?: () => void;
  backIcon?: 'chevron-left' | 'x';
  right?: React.ReactNode;
  /** Drawn on the wallet's cobalt instead of the desk. */
  onAccent?: boolean;
}) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  return (
    <View style={[styles.bar, onAccent && { backgroundColor: colors.accent }]}>
      <View style={styles.side}>
        {onBack && (
          <IconButton
            icon={backIcon}
            label={backIcon === 'x' ? 'Close' : 'Back'}
            onPress={onBack}
            tone={onAccent ? 'onAccent' : 'default'}
          />
        )}
      </View>
      <Text style={[type.heading, styles.title]} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    bar: {
      height: 60,
      flexDirection: 'row',
      alignItems: 'center',
      paddingHorizontal: space.lg,
      backgroundColor: colors.bg,
    },
    side: { minWidth: 88, flexDirection: 'row', alignItems: 'center', gap: space.sm },
    right: { justifyContent: 'flex-end' },
    title: { flex: 1, textAlign: 'center' },
  }),
);
