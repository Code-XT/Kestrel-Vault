import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import { formatDate, formatTime } from '@/domain/dates';
import { renderField } from '@/domain/fields';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { swatch } from '@/theme/palette';
import { colors, radii, shadow, space } from '@/theme/theme';
import { BarcodeView, canRender } from './BarcodeView';
import { Badge } from './ui/primitives';

const HEADLINE_ROLES = new Set(['from', 'to', 'when', 'venue']);

/** Short codes (SFO, LIS) get the big boarding-pass treatment; long names wrap. */
const isShortCode = (s?: string) => !!s && s.length <= 4;

export const TicketView = React.memo(function TicketView({
  item,
  summary,
  showBarcode = true,
}: {
  item: VaultItem;
  summary: ItemSummary;
  showBarcode?: boolean;
}) {
  const def = categoryDef(item.category);
  const s = swatch(item.color ?? def.color);
  const { from, to, when, venue } = summary;
  const details = item.fields.filter((f) => !HEADLINE_ROLES.has(f.role ?? '') && f.value).slice(0, 6);
  const routeShort = isShortCode(from) && isShortCode(to);

  return (
    <View style={[styles.wrap, shadow.card]}>
      <LinearGradient colors={[s.from, s.to]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.top}>
        <View style={styles.kindRow}>
          <MaterialCommunityIcons name={def.icon as never} size={16} color="rgba(255,255,255,0.85)" />
          <Text style={styles.kind}>{def.label.toUpperCase()}</Text>
          <View style={{ flex: 1 }} />
          {summary.badge && <Badge text={summary.badge.text} tone={summary.badge.tone === 'neutral' ? 'neutral' : 'accent'} />}
        </View>

        {from && to ? (
          routeShort ? (
            <View style={styles.routeRow}>
              <Text style={styles.code}>{from.toUpperCase()}</Text>
              <View style={styles.routeLine}>
                <View style={styles.dash} />
                <MaterialCommunityIcons name={def.icon as never} size={18} color="#fff" />
                <View style={styles.dash} />
              </View>
              <Text style={styles.code}>{to.toUpperCase()}</Text>
            </View>
          ) : (
            <Text style={styles.routeLong} numberOfLines={2}>
              {from} → {to}
            </Text>
          )
        ) : (
          <Text style={styles.title} numberOfLines={2}>
            {item.title}
          </Text>
        )}
        {from && to ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {item.title}
          </Text>
        ) : venue ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {venue}
          </Text>
        ) : null}

        {when && (
          <View style={styles.whenRow}>
            <View>
              <Text style={styles.cellLabel}>DATE</Text>
              <Text style={styles.cellValueLg}>{formatDate(when, { year: when.getFullYear() !== new Date().getFullYear() })}</Text>
            </View>
            {summary.whenHasTime && (
              <View>
                <Text style={styles.cellLabel}>TIME</Text>
                <Text style={styles.cellValueLg}>{formatTime(when)}</Text>
              </View>
            )}
          </View>
        )}
      </LinearGradient>

      {/* perforation */}
      <View style={styles.perfRow}>
        <View style={[styles.notch, styles.notchL]} />
        <View style={styles.perf} />
        <View style={[styles.notch, styles.notchR]} />
      </View>

      <View style={styles.bottom}>
        {details.length > 0 ? (
          <View style={styles.grid}>
            {details.map((f) => (
              <View key={f.id} style={styles.cell}>
                <Text style={styles.cellLabelDark}>{f.label.toUpperCase()}</Text>
                <Text style={styles.cellValue} numberOfLines={1}>
                  {renderField(f, false)}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.empty}>No details yet</Text>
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

const NOTCH = 22;

const styles = StyleSheet.create({
  wrap: { borderRadius: radii.lg, backgroundColor: colors.surface },
  top: {
    borderTopLeftRadius: radii.lg,
    borderTopRightRadius: radii.lg,
    padding: space.xl,
    paddingBottom: space.lg,
    gap: space.sm,
  },
  kindRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kind: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 },
  routeRow: { flexDirection: 'row', alignItems: 'center', marginTop: space.sm },
  code: { color: '#fff', fontSize: 40, fontWeight: '800', letterSpacing: -0.5 },
  routeLine: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: space.md },
  dash: { flex: 1, height: 1, borderTopWidth: 1, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.5)' },
  routeLong: { color: '#fff', fontSize: 24, fontWeight: '800', marginTop: space.sm, letterSpacing: -0.3 },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', marginTop: space.sm, letterSpacing: -0.4 },
  subtitle: { color: 'rgba(255,255,255,0.75)', fontSize: 14, fontWeight: '600' },
  whenRow: { flexDirection: 'row', gap: space.xxl, marginTop: space.md },
  cellLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  cellValueLg: { color: '#fff', fontSize: 17, fontWeight: '700', marginTop: 2, fontVariant: ['tabular-nums'] },
  perfRow: { height: NOTCH, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface },
  perf: {
    flex: 1,
    marginHorizontal: NOTCH / 2 + 4,
    borderTopWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: colors.lineStrong,
  },
  notch: { position: 'absolute', width: NOTCH, height: NOTCH, borderRadius: NOTCH / 2, backgroundColor: colors.bg },
  notchL: { left: -NOTCH / 2 },
  notchR: { right: -NOTCH / 2 },
  bottom: {
    padding: space.xl,
    paddingTop: space.md,
    borderBottomLeftRadius: radii.lg,
    borderBottomRightRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: space.lg },
  cell: { width: '33.33%', paddingRight: space.sm },
  cellLabelDark: { color: colors.textMute, fontSize: 10, fontWeight: '800', letterSpacing: 1 },
  cellValue: { color: colors.text, fontSize: 16, fontWeight: '700', marginTop: 3, fontVariant: ['tabular-nums'] },
  empty: { color: colors.textMute, fontSize: 13 },
});
