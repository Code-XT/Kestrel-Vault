import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import { formatDate, formatTime, relativeDay } from '@/domain/dates';
import type { ItemSummary } from '@/domain/summary';
import type { Category } from '@/domain/types';
import { swatch } from '@/theme/palette';
import { colors, radii, space, type } from '@/theme/theme';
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
          {favorite && <Feather name="star" size={12} color={colors.warning} />}
        </View>
        <Text style={type.small} numberOfLines={1}>
          {summary.line || def.label}
        </Text>
      </View>
      {summary.badge && <Badge text={summary.badge.text} tone={summary.badge.tone} />}
      {!last && <View style={styles.divider} />}
    </Tap>
  );
});

/** Horizontal "Up next" pass for upcoming tickets. */
export const UpNextCard = React.memo(function UpNextCard({
  summary,
  category,
  color,
  onPress,
}: {
  summary: ItemSummary;
  category: Category;
  color?: string;
  onPress: (id: string) => void;
}) {
  const def = categoryDef(category);
  const s = swatch(color ?? def.color);
  const headline = summary.from && summary.to ? `${summary.from} → ${summary.to}` : summary.title;
  return (
    <Tap onPress={() => onPress(summary.id)} accessibilityLabel={`${summary.title}, ${summary.badge?.text ?? ''}`}>
      <LinearGradient colors={[s.from, s.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.upnext}>
        <View style={styles.upnextTop}>
          <MaterialCommunityIcons name={def.icon as never} size={16} color="rgba(255,255,255,0.9)" />
          <Text style={styles.upnextBadge}>{summary.badge?.text ?? (summary.when ? relativeDay(summary.when) : '')}</Text>
        </View>
        <Text style={styles.upnextTitle} numberOfLines={1}>
          {headline}
        </Text>
        <Text style={styles.upnextMeta} numberOfLines={1}>
          {summary.when
            ? `${formatDate(summary.when)}${summary.whenHasTime ? `, ${formatTime(summary.when)}` : ''}`
            : (summary.venue ?? '')}
          {summary.seat ? `, seat ${summary.seat}` : ''}
        </Text>
      </LinearGradient>
    </Tap>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    minHeight: 66,
    backgroundColor: colors.surface,
  },
  first: { borderTopLeftRadius: radii.lg, borderTopRightRadius: radii.lg },
  last: { borderBottomLeftRadius: radii.lg, borderBottomRightRadius: radii.lg },
  // Inset under the text, like a native grouped list.
  divider: {
    position: 'absolute',
    left: space.lg + 46 + space.md,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.lineStrong,
  },
  past: { opacity: 0.5 },
  tileWrap: { width: 46, alignItems: 'center' },
  body: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { flexShrink: 1 },
  upnext: { width: 240, height: 118, borderRadius: radii.lg, padding: space.lg, justifyContent: 'space-between' },
  upnextTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  upnextBadge: { color: '#fff', fontSize: 12.5, fontWeight: '700' },
  upnextTitle: { color: '#fff', fontSize: 21, fontWeight: '700', letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  upnextMeta: { color: 'rgba(255,255,255,0.8)', fontSize: 12.5, fontWeight: '500' },
});
