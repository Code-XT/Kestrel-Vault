import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import type { ItemSummary } from '@/domain/summary';
import type { Category } from '@/domain/types';
import { radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { MiniCard } from './CardFace';
import { Badge, CategoryTile } from './ui/primitives';
import { Tap } from './ui/Tap';

interface RowProps {
  summary: ItemSummary;
  category: Category;
  color?: string;
  favorite?: boolean;
  portrait?: boolean;
  /** Position in its grouped list, for the rounded ends and dividers. */
  first?: boolean;
  last?: boolean;
  onPress: (id: string) => void;
  onLongPress: (id: string) => void;
}

/** List row. Memoised on summary identity, which only changes when the item does. */
export const VaultRow = React.memo(function VaultRow({
  summary,
  category,
  color,
  favorite,
  portrait,
  first = true,
  last = true,
  onPress,
  onLongPress,
}: RowProps) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const def = categoryDef(category);
  const past = summary.event === 'past';
  return (
    <Tap
      onPress={() => onPress(summary.id)}
      onLongPress={() => onLongPress(summary.id)}
      delayLongPress={300}
      style={[styles.row, first && styles.first, last && styles.last]}
      pressedStyle={{ transform: [], backgroundColor: colors.raised }}
      accessibilityLabel={`${summary.title}. ${summary.line}${summary.badge ? `. ${summary.badge.text}` : ''}`}
    >
      {def.shape === 'card' ? (
        <MiniCard color={color ?? def.color} network={summary.network} icon={def.icon} portrait={portrait} />
      ) : (
        <View style={styles.tileWrap}>
          <CategoryTile icon={def.icon} color={color ?? def.color} size={40} />
        </View>
      )}
      <View style={[styles.body, past && styles.past]}>
        <View style={styles.titleRow}>
          <Text style={[type.bodyStrong, styles.title]} numberOfLines={1}>
            {summary.title}
          </Text>
          {favorite && <Feather name="star" size={13} color={colors.warning} />}
          {summary.badge && (
            <View style={styles.badge}>
              <Badge text={summary.badge.text} tone={summary.badge.tone} />
            </View>
          )}
        </View>
        <Text style={type.small} numberOfLines={1}>
          {summary.line || def.label}
        </Text>
      </View>
      {!last && <View style={styles.divider} />}
    </Tap>
  );
});

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.lg,
      paddingVertical: space.md,
      minHeight: 72,
      backgroundColor: colors.surface,
    },
    first: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
    last: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
    // Inset under the text, like a native grouped list.
    divider: {
      position: 'absolute',
      left: space.lg + 48 + space.md,
      right: 0,
      bottom: 0,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.lineStrong,
    },
    past: { opacity: 0.65 },
    tileWrap: { width: 48, alignItems: 'center' },
    body: { flex: 1, gap: 1 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    title: { flexShrink: 1 },
    // On the title's line, so the line below keeps its full width for the last 4 digits.
    badge: { marginLeft: 'auto', flexShrink: 0 },
  }),
);
