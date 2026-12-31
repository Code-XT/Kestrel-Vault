import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import { formatDate, formatTime } from '@/domain/dates';
import { renderField } from '@/domain/fields';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { swatch, type Swatch } from '@/theme/palette';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { BarcodeView, canRender } from './BarcodeView';
import { Button } from './ui/Button';
import { Tap } from './ui/Tap';

const HEADLINE_ROLES = new Set(['from', 'to', 'when', 'venue']);

/** Short codes (SFO, LIS) get the big boarding-pass treatment; long names wrap. */
const isShortCode = (s?: string) => !!s && s.length <= 4;

/** Where it goes, or what it is, as large as the words allow. */
function Headline({ item, summary, ink }: { item: VaultItem; summary: ItemSummary; ink: string }) {
  const styles = useStyles();
  const { from, to, venue } = summary;
  const icon = categoryDef(item.category).icon as never;
  if (from && to && isShortCode(from) && isShortCode(to))
    return (
      <View>
        <View style={styles.routeRow} accessible accessibilityLabel={`${from} to ${to}`}>
          <Text style={[styles.code, { color: ink }]}>{from.toUpperCase()}</Text>
          <View style={styles.routeLine}>
            <View style={[styles.rule, { backgroundColor: ink }]} />
            <MaterialCommunityIcons
              name={icon}
              size={24}
              color={ink}
              style={item.category === 'flight' && styles.plane}
            />
            <View style={[styles.rule, { backgroundColor: ink }]} />
          </View>
          <Text style={[styles.code, { color: ink }]}>{to.toUpperCase()}</Text>
        </View>
        <Text style={[styles.subtitle, { color: ink }]} numberOfLines={1}>
          {item.title}
        </Text>
      </View>
    );
  return (
    <View style={{ gap: 4 }}>
      <Text style={[styles.title, { color: ink }]} numberOfLines={3}>
        {from && to ? `${from} to ${to}` : item.title}
      </Text>
      {from && to ? (
        <Text style={[styles.subtitle, { color: ink }]} numberOfLines={1}>
          {item.title}
        </Text>
      ) : venue ? (
        <Text style={[styles.subtitle, { color: ink }]} numberOfLines={1}>
          {venue}
        </Text>
      ) : null}
    </View>
  );
}

function Perforation({ color, ground, paper }: { color: string; ground: string; paper: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.perfRow, { backgroundColor: paper }]}>
      <View style={[styles.notch, styles.notchL, { backgroundColor: ground }]} />
      <View style={[styles.perf, { borderColor: color }]} />
      <View style={[styles.notch, styles.notchR, { backgroundColor: ground }]} />
    </View>
  );
}

/** The whole ticket: a printed top and a white stub. `ground` is what shows through its punched holes. */
export const TicketView = React.memo(function TicketView({
  item,
  summary,
  showBarcode = true,
  ground: groundProp,
}: {
  item: VaultItem;
  summary: ItemSummary;
  showBarcode?: boolean;
  ground?: string;
}) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const def = categoryDef(item.category);
  const s = swatch(item.color ?? def.color);
  const { when } = summary;
  const ground = groundProp ?? colors.accent;
  const details = item.fields.filter((f) => !HEADLINE_ROLES.has(f.role ?? '') && f.value).slice(0, 6);

  return (
    <View style={styles.wrap}>
      <View style={[styles.top, { backgroundColor: s.base }]}>
        <View style={styles.kindRow}>
          <Text style={[styles.kind, { color: s.ink }]}>{def.label}</Text>
          {summary.badge && (
            <When text={summary.badge.text} s={s} live={summary.event === 'now' || summary.event === 'today'} />
          )}
        </View>
        <Headline item={item} summary={summary} ink={s.ink} />
        {when && (
          <Text style={[styles.when, { color: s.ink }]}>
            {formatDate(when, { year: when.getFullYear() !== new Date().getFullYear() })}
            {summary.whenHasTime ? `, ${formatTime(when)}` : ''}
          </Text>
        )}
      </View>

      <Perforation color={colors.lineStrong} ground={ground} paper={colors.surface} />

      <View style={styles.bottom}>
        {details.length > 0 ? (
          <View style={styles.grid}>
            {details.map((f) => (
              <View key={f.id} style={styles.cell}>
                <Text style={type.caption}>{f.label}</Text>
                <Text style={styles.cellValue} numberOfLines={1} adjustsFontSizeToFit>
                  {renderField(f, false)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={type.small}>No details yet</Text>
        )}
        {showBarcode && item.barcode?.value && canRender(item.barcode.format) && (
          <View style={{ marginTop: space.lg }}>
            <BarcodeView barcode={item.barcode} size={150} />
          </View>
        )}
      </View>
    </View>
  );
});

function When({ text, s, live }: { text: string; s: Swatch; live: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <Text
      style={[
        styles.badge,
        live ? { backgroundColor: colors.mint, color: colors.mintInk } : { backgroundColor: s.deep, color: s.ink },
      ]}
    >
      {text}
    </Text>
  );
}

/** Under way, today or tomorrow. */
export const isNear = (s: ItemSummary) => s.event === 'now' || (s.daysAway ?? 99) <= 1;

/**
 * The next ticket, on top of the wallet. The closer it is, the more it says:
 * today and tomorrow get the full pass with the fields you need at the door
 * and the code one tap away; anything later is a single line.
 */
export const NextUp = React.memo(function NextUp({
  item,
  summary,
  onOpen,
  onPresent,
}: {
  item: VaultItem;
  summary: ItemSummary;
  onOpen: (id: string) => void;
  onPresent: (id: string) => void;
}) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const def = categoryDef(item.category);
  const s = swatch(item.color ?? def.color);
  const near = isNear(summary);
  const label = `${summary.title}. ${summary.line}. ${summary.badge?.text ?? ''}`;

  if (!near)
    return (
      <Tap onPress={() => onOpen(item.id)} style={styles.later} accessibilityLabel={label}>
        <View style={[styles.laterIcon, { backgroundColor: s.base }]}>
          <MaterialCommunityIcons name={def.icon as never} size={20} color={s.ink} />
        </View>
        <Text style={[type.body, { flex: 1 }]} numberOfLines={2}>
          <Text style={type.bodyStrong}>{summary.title}</Text> is {inDays(summary.daysAway)}
        </Text>
      </Tap>
    );

  const door = item.fields.filter((f) => !HEADLINE_ROLES.has(f.role ?? '') && f.value && !f.sensitive);
  // Seat, gate and boarding time first; whatever else there is after that.
  const rank = (l: string) => {
    const i = ['gate', 'boarding', 'seat', 'seats', 'coach', 'screen', 'section', 'row'].indexOf(l.toLowerCase());
    return i < 0 ? 99 : i;
  };
  const cells = [...door].sort((a, b) => rank(a.label) - rank(b.label)).slice(0, 3);

  return (
    <View style={[styles.hero, { backgroundColor: s.base }]}>
      <Tap
        onPress={() => onOpen(item.id)}
        accessibilityLabel={label}
        style={styles.heroBody}
        pressedStyle={{ transform: [] }}
      >
        <View style={styles.kindRow}>
          <Text style={[styles.kind, { color: s.ink }]}>{def.label}</Text>
          <When text={summary.badge?.text ?? ''} s={s} live={summary.event !== 'soon'} />
        </View>
        <Headline item={item} summary={summary} ink={s.ink} />
        {cells.length > 0 && (
          <View style={styles.heroCells}>
            {cells.map((f) => (
              <View key={f.id} style={{ flexShrink: 1 }}>
                <Text style={[styles.heroLabel, { color: s.ink }]}>{f.label}</Text>
                <Text style={[styles.heroValue, { color: s.ink }]} numberOfLines={1}>
                  {renderField(f, false)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Tap>
      {item.barcode?.value ? (
        <>
          <Perforation color={s.ink} ground={colors.bg} paper={s.base} />
          <View style={styles.heroFoot}>
            <Button label="Show code" variant="inverse" size="lg" onPress={() => onPresent(item.id)} />
          </View>
        </>
      ) : null}
    </View>
  );
});

const inDays = (n = 0) => (n < 14 ? `in ${n} days` : `in ${Math.round(n / 7)} weeks`);

const HOLE = 22;

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    wrap: { borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.surface },
    top: { padding: space.xl, paddingTop: space.lg, gap: space.md },
    kindRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 28 },
    kind: { fontFamily: font.semibold, fontSize: 15 },
    badge: {
      fontFamily: font.bold,
      fontSize: 14,
      fontVariant: ['tabular-nums'],
      paddingHorizontal: 11,
      paddingVertical: 4,
      borderRadius: 13,
      overflow: 'hidden',
    },
    routeRow: { flexDirection: 'row', alignItems: 'center' },
    code: { fontFamily: font.heavy, fontSize: 52, lineHeight: 58, letterSpacing: -1.5 },
    routeLine: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: space.md },
    rule: { flex: 1, height: 2, borderRadius: 1, opacity: 0.4 },
    plane: { transform: [{ rotate: '45deg' }] },
    title: { fontFamily: font.heavy, fontSize: 31, lineHeight: 35, letterSpacing: -0.7 },
    subtitle: { fontFamily: font.medium, fontSize: 16 },
    when: { fontFamily: font.bold, fontSize: 18, fontVariant: ['tabular-nums'] },
    perfRow: { height: HOLE, justifyContent: 'center' },
    perf: { marginHorizontal: HOLE / 2 + 6, borderTopWidth: 2, borderStyle: 'dashed', opacity: 0.6 },
    notch: { position: 'absolute', width: HOLE, height: HOLE, borderRadius: HOLE / 2 },
    notchL: { left: -HOLE / 2 },
    notchR: { right: -HOLE / 2 },
    bottom: { padding: space.xl, paddingTop: space.sm },
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
    cell: { width: '33.33%', paddingRight: space.sm },
    cellValue: { fontFamily: font.bold, color: colors.text, fontSize: 20, marginTop: 1, fontVariant: ['tabular-nums'] },

    hero: { borderRadius: radii.xl, overflow: 'hidden' },
    heroBody: { padding: 20, paddingBottom: space.lg, gap: space.md },
    heroCells: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, marginTop: space.xs },
    heroLabel: { fontFamily: font.medium, fontSize: 14 },
    heroValue: { fontFamily: font.heavy, fontSize: 25, letterSpacing: -0.4, fontVariant: ['tabular-nums'] },
    heroFoot: { padding: space.lg, paddingTop: space.sm },
    later: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingVertical: space.xs,
      paddingHorizontal: space.xs,
    },
    laterIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  }),
);
