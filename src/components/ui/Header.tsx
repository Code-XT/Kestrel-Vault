import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, space, type } from '@/theme/theme';
import { IconButton } from './primitives';

/** Compact screen header: back/close on the left, centred title, actions on the right. */
export function Header({
  title,
  onBack,
  backIcon = 'chevron-left',
  right,
}: {
  title?: string;
  onBack?: () => void;
  backIcon?: 'chevron-left' | 'x';
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.bar}>
      <View style={styles.side}>
        {onBack && <IconButton icon={backIcon} label={backIcon === 'x' ? 'Close' : 'Back'} onPress={onBack} />}
      </View>
      <Text style={[type.heading, styles.title]} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      <View style={[styles.side, styles.right]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: space.lg,
    backgroundColor: colors.bg,
  },
  side: { minWidth: 88, flexDirection: 'row', alignItems: 'center', gap: space.sm },
  right: { justifyContent: 'flex-end' },
  title: { flex: 1, textAlign: 'center' },
});
