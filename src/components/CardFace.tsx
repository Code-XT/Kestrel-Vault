import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import { NETWORK_LABEL, type CardNetwork } from '@/domain/cards';
import { fieldByRole } from '@/domain/summary';
import { renderField } from '@/domain/fields';
import { formatMonthYear } from '@/domain/dates';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { swatch } from '@/theme/palette';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import { CardArt } from './CardArt';
import { useCardSize } from './FlipCard';

function NetworkMark({ network, size = 20, color }: { network: CardNetwork; size?: number; color: string }) {
  const styles = useStyles();
  if (network === 'mastercard') {
    return (
      <View style={{ flexDirection: 'row' }} accessibilityLabel="Mastercard">
        <View style={[styles.mcCircle, { width: size * 1.3, height: size * 1.3, backgroundColor: '#EB001B' }]} />
        <View
          style={[
            styles.mcCircle,
            {
              width: size * 1.3,
              height: size * 1.3,
              backgroundColor: '#F79E1B',
              marginLeft: -size * 0.5,
              opacity: 0.92,
            },
          ]}
        />
      </View>
    );
  }
  const label = network === 'visa' ? 'VISA' : network === 'amex' ? 'AMEX' : NETWORK_LABEL[network];
  return (
    <Text
      style={[
        styles.wordmark,
        { color, fontSize: size * (label.length > 6 ? 0.7 : 1.05) },
        network === 'visa' && styles.visa,
      ]}
      numberOfLines={1}
    >
      {label}
    </Text>
  );
}

/** Head and shoulders where an ID's photo would be printed. */
function Portrait({ width, color, ground }: { width: number; color: string; ground: string }) {
  return (
    <View style={{ width, borderRadius: width * 0.12, overflow: 'hidden', backgroundColor: color }}>
      <Svg width={width} height={width * 1.25} viewBox="0 0 40 50">
        <Circle cx={20} cy={19} r={8.5} fill={ground} />
        <Path d="M4 50Q4 32 20 32T36 50Z" fill={ground} />
      </Svg>
    </View>
  );
}

/**
 * The card as an object: issuer, number, holder, expiry over artwork that
 * depends on what kind of card it is. Sensitive values render masked unless
 * `revealed`; the face never shows a CVV. In a stack only the top strip is
 * visible, so `filed` adds the last four digits there.
 */
export const CardFace = React.memo(function CardFace({
  item,
  summary,
  revealed = false,
  filed = false,
  width: widthProp,
}: {
  item: VaultItem;
  summary: ItemSummary;
  revealed?: boolean;
  filed?: boolean;
  width?: number;
}) {
  const { colors, shadow } = useTheme();
  const styles = useStyles();
  const portrait = item.orientation === 'portrait';
  const { width, height } = useCardSize(portrait, widthProp);
  const s = swatch(item.color ?? categoryDef(item.category).color);
  const def = categoryDef(item.category);
  const number = fieldByRole(item, 'number');
  // Typography scales with the card's short side, so both orientations read the same.
  const scale = Math.min(width, height) / 214;
  const payment = item.category === 'payment_card';
  const ink = { color: s.ink };

  const numberText = number
    ? payment
      ? revealed || !number.sensitive
        ? renderField(number, true)
        : `••••  ••••  ••••  ${summary.last4 || '••••'}`
      : renderField(number, revealed)
    : '';
  // A passport is a passport first and Indian second; a bank card is the bank's.
  const titleFirst = item.category === 'identity' || !summary.issuer;
  const second = [titleFirst ? summary.issuer : item.title, filed && summary.last4 && `ending ${summary.last4}`]
    .filter(Boolean)
    .join(', ')
    .replace(/^ending/, 'Ending');

  return (
    <View style={[{ width, height, backgroundColor: s.base }, styles.shadowWrap, shadow.card]}>
      <View style={[styles.card, { backgroundColor: s.base, padding: 20 * scale }]}>
        <CardArt category={item.category} s={s} width={width} height={height} title={item.title} />
        <View style={[styles.edge, { borderColor: colors.cardEdge }]} pointerEvents="none" />

        <View>
          <View style={styles.top}>
            <Text style={[styles.issuer, ink, { flex: 1, fontSize: 20 * scale }]} numberOfLines={1}>
              {titleFirst ? item.title : summary.issuer}
            </Text>
            {filed && summary.expiry && summary.expiry !== 'valid' && (
              <Text style={styles.flag}>{summary.expiry === 'expired' ? 'Expired' : 'Expires soon'}</Text>
            )}
            {summary.network ? (
              <NetworkMark network={summary.network} size={20 * scale} color={s.ink} />
            ) : (
              <MaterialCommunityIcons name={def.icon as never} size={26 * scale} color={s.ink} />
            )}
          </View>
          {!!second && (
            <Text style={[styles.sub, ink, { fontSize: 14 * scale }]} numberOfLines={1}>
              {second}
            </Text>
          )}
        </View>

        {portrait && <View style={{ flex: 1 }} />}
        {payment && (
          <View
            style={[
              styles.chip,
              portrait && { marginBottom: space.lg * scale },
              { width: 40 * scale, height: 30 * scale, borderRadius: 7 * scale },
            ]}
          >
            <View style={styles.chipLineH} />
            <View style={styles.chipLineV} />
          </View>
        )}

        <View style={[styles.bottom, !portrait && { flexDirection: 'row', alignItems: 'flex-end' }]}>
          {item.category === 'identity' && <Portrait width={58 * scale} color={s.ink} ground={s.deep} />}
          <View style={[styles.lines, !portrait && { flex: 1 }]}>
            {!!numberText && (
              <Text
                style={[styles.number, ink, { fontSize: (payment ? 21 : 18) * scale }]}
                numberOfLines={1}
                adjustsFontSizeToFit
                accessibilityLabel={revealed ? numberText : `${number?.label} ending ${summary.last4 || 'hidden'}`}
              >
                {numberText}
              </Text>
            )}
            <View style={[styles.metaRow, portrait && styles.metaColumn]}>
              {!!summary.holder && (
                <Text style={[styles.meta, ink, { fontSize: 15 * scale }, !portrait && { flex: 1 }]} numberOfLines={1}>
                  {summary.holder}
                </Text>
              )}
              {summary.expiresAt && (
                <Text style={[styles.meta, ink, { fontSize: 15 * scale }]}>
                  {summary.expiry === 'expired' ? 'Expired ' : 'Until '}
                  {payment ? fieldByRole(item, 'expiry')?.value : formatMonthYear(summary.expiresAt)}
                </Text>
              )}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
});

/** Small card thumbnail for list rows. */
export const MiniCard = React.memo(function MiniCard({
  color,
  network,
  icon,
  portrait,
}: {
  color: string;
  network: CardNetwork | null;
  icon: string;
  portrait?: boolean;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const s = swatch(color);
  return (
    <View style={[styles.mini, { backgroundColor: s.base, borderColor: colors.cardEdge }, portrait && styles.miniPortrait]}>
      {network ? (
        <NetworkMark network={network} size={9} color={s.ink} />
      ) : (
        <MaterialCommunityIcons name={icon as never} size={16} color={s.ink} />
      )}
    </View>
  );
});

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    shadowWrap: { borderRadius: radii.lg, alignSelf: 'center' },
    edge: { ...StyleSheet.absoluteFill, borderRadius: radii.lg, borderWidth: 1 },
  card: { flex: 1, borderRadius: radii.lg, overflow: 'hidden', justifyContent: 'space-between' },
    top: { flexDirection: 'row', alignItems: 'center', gap: space.md },
    issuer: { fontFamily: font.heavy, letterSpacing: -0.3 },
    sub: { fontFamily: font.medium, fontVariant: ['tabular-nums'] },
    flag: {
      backgroundColor: colors.paper,
      color: colors.paperDanger,
      fontFamily: font.bold,
      fontSize: 13,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 11,
      overflow: 'hidden',
    },
    wordmark: { fontFamily: font.heavy },
    visa: { transform: [{ skewX: '-12deg' }], letterSpacing: 0.5 },
    mcCircle: { borderRadius: 999 },
    chip: { backgroundColor: '#F2D28B', overflow: 'hidden' },
    chipLineH: { position: 'absolute', left: 0, right: 0, top: '47%', height: 1.5, backgroundColor: '#8A6A24' },
    chipLineV: { position: 'absolute', top: 0, bottom: 0, left: '46%', width: 1.5, backgroundColor: '#8A6A24' },
    bottom: { gap: space.md },
    lines: { gap: space.xs },
    number: { fontFamily: font.bold, letterSpacing: 1, fontVariant: ['tabular-nums'] },
    metaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
    metaColumn: { flexDirection: 'column', alignItems: 'stretch', gap: 2 },
    meta: { fontFamily: font.semibold, fontVariant: ['tabular-nums'] },
    mini: { borderWidth: 1, width: 48, height: 32, borderRadius: 7, alignItems: 'center', justifyContent: 'center' },
    // Same footprint in the row: a 32×48 card centred in the 48-wide slot.
    miniPortrait: { width: 32, height: 48, marginHorizontal: 8, marginVertical: -8 },
  }),
);
