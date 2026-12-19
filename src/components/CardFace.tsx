import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import { NETWORK_LABEL, type CardNetwork } from '@/domain/cards';
import { fieldByRole } from '@/domain/summary';
import { renderField } from '@/domain/fields';
import { formatMonthYear } from '@/domain/dates';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { swatch } from '@/theme/palette';
import { radii, shadow, space } from '@/theme/theme';
import { useCardSize } from './FlipCard';


function NetworkMark({ network, size = 20 }: { network: CardNetwork; size?: number }) {
  if (network === 'mastercard') {
    return (
      <View style={{ flexDirection: 'row' }} accessibilityLabel="Mastercard">
        <View style={[styles.mcCircle, { width: size * 1.3, height: size * 1.3, backgroundColor: '#EB001B' }]} />
        <View
          style={[
            styles.mcCircle,
            { width: size * 1.3, height: size * 1.3, backgroundColor: '#F79E1B', marginLeft: -size * 0.5, opacity: 0.92 },
          ]}
        />
      </View>
    );
  }
  const label = network === 'visa' ? 'VISA' : network === 'amex' ? 'AMEX' : NETWORK_LABEL[network].toUpperCase();
  return (
    <Text
      style={[styles.wordmark, { fontSize: size * (label.length > 6 ? 0.7 : 1.05) }, network === 'visa' && styles.visa]}
      numberOfLines={1}
    >
      {label}
    </Text>
  );
}

/**
 * The card as an object: issuer, chip, number, holder, expiry. Sensitive
 * values render masked unless `revealed`; the face never shows a CVV.
 */
export const CardFace = React.memo(function CardFace({
  item,
  summary,
  revealed = false,
  width: widthProp,
}: {
  item: VaultItem;
  summary: ItemSummary;
  revealed?: boolean;
  width?: number;
}) {
  const portrait = item.orientation === 'portrait';
  const { width, height } = useCardSize(portrait, widthProp);
  const s = swatch(item.color ?? categoryDef(item.category).color);
  const def = categoryDef(item.category);
  const number = fieldByRole(item, 'number');
  // Typography scales with the card's short side, so both orientations read the same.
  const scale = Math.min(width, height) / 214;

  const numberText = number
    ? item.category === 'payment_card'
      ? revealed || !number.sensitive
        ? renderField(number, true)
        : `••••  ••••  ••••  ${summary.last4 || '••••'}`
      : renderField(number, revealed)
    : '';

  return (
    <View style={[{ width, height }, styles.shadowWrap, shadow.card]}>
      <LinearGradient
        colors={[s.from, s.to]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.card, { padding: space.xl * scale }]}
      >
        {/* soft sheen */}
        <View style={[styles.sheen, { width: width * 0.9, height: width * 0.9, borderRadius: width }]} />

        <View style={styles.top}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.issuer, { fontSize: 15 * scale }]} numberOfLines={1}>
              {summary.issuer || item.title}
            </Text>
            {summary.issuer && (
              <Text style={[styles.sub, { fontSize: 12 * scale }]} numberOfLines={1}>
                {item.title}
              </Text>
            )}
          </View>
          {summary.network ? (
            <NetworkMark network={summary.network} size={20 * scale} />
          ) : (
            <MaterialCommunityIcons name={def.icon as never} size={26 * scale} color="rgba(255,255,255,0.85)" />
          )}
        </View>

        {portrait && <View style={{ flex: 1 }} />}
        {item.category === 'payment_card' && (
          <View style={[styles.chip, portrait && { marginBottom: space.lg * scale }, { width: 40 * scale, height: 30 * scale, borderRadius: 6 * scale }]}>
            <View style={styles.chipLineH} />
            <View style={styles.chipLineV} />
          </View>
        )}

        <View style={styles.bottom}>
          {!!numberText && (
            <Text
              style={[styles.number, { fontSize: (item.category === 'payment_card' ? 19 : 17) * scale }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              accessibilityLabel={revealed ? numberText : `${number?.label} ending ${summary.last4 || 'hidden'}`}
            >
              {numberText}
            </Text>
          )}
          <View style={[styles.metaRow, portrait && styles.metaColumn]}>
            <View style={portrait ? undefined : { flex: 1 }}>
              {summary.holder ? (
                <>
                  <Text style={[styles.metaLabel, { fontSize: 9 * scale }]}>
                    {item.category === 'payment_card' ? 'CARDHOLDER' : 'NAME'}
                  </Text>
                  <Text style={[styles.metaValue, { fontSize: 13 * scale }]} numberOfLines={1}>
                    {summary.holder.toUpperCase()}
                  </Text>
                </>
              ) : null}
            </View>
            {summary.expiresAt && (
              <View style={{ alignItems: portrait ? 'flex-start' : 'flex-end' }}>
                <Text style={[styles.metaLabel, { fontSize: 9 * scale }]}>
                  {summary.expiry === 'expired' ? 'EXPIRED' : 'VALID THRU'}
                </Text>
                <Text
                  style={[
                    styles.metaValue,
                    { fontSize: 13 * scale },
                    summary.expiry === 'expired' && { color: '#FFB4B4' },
                  ]}
                >
                  {item.category === 'payment_card'
                    ? fieldByRole(item, 'expiry')?.value
                    : formatMonthYear(summary.expiresAt)}
                </Text>
              </View>
            )}
          </View>
        </View>
      </LinearGradient>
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
  const s = swatch(color);
  return (
    <LinearGradient
      colors={[s.from, s.to]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.mini, portrait && styles.miniPortrait]}
    >
      {network ? (
        <NetworkMark network={network} size={9} />
      ) : (
        <MaterialCommunityIcons name={icon as never} size={16} color="rgba(255,255,255,0.9)" />
      )}
    </LinearGradient>
  );
});

const styles = StyleSheet.create({
  shadowWrap: { borderRadius: radii.lg, alignSelf: 'center' },
  card: { flex: 1, borderRadius: radii.lg, overflow: 'hidden', justifyContent: 'space-between' },
  sheen: {
    position: 'absolute',
    top: '-55%',
    right: '-30%',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  issuer: { color: '#fff', fontWeight: '700', letterSpacing: 0.2 },
  sub: { color: 'rgba(255,255,255,0.7)', fontWeight: '500', marginTop: 2 },
  wordmark: { color: '#fff', fontWeight: '800', letterSpacing: 1 },
  visa: { fontStyle: 'italic', letterSpacing: 0.5 },
  mcCircle: { borderRadius: 999 },
  chip: {
    backgroundColor: '#D9B46A',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.15)',
    overflow: 'hidden',
    justifyContent: 'center',
  },
  chipLineH: { position: 'absolute', left: 0, right: 0, top: '50%', height: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  chipLineV: { position: 'absolute', top: 0, bottom: 0, left: '45%', width: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  bottom: { gap: space.md },
  number: {
    color: '#fff',
    fontWeight: '600',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
    textShadowColor: 'rgba(0,0,0,0.3)',
    textShadowRadius: 2,
    textShadowOffset: { width: 0, height: 1 },
  },
  metaRow: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md },
  metaColumn: { flexDirection: 'column', alignItems: 'stretch', gap: space.sm },
  metaLabel: { color: 'rgba(255,255,255,0.6)', fontWeight: '700', letterSpacing: 1 },
  metaValue: { color: '#fff', fontWeight: '600', letterSpacing: 0.8, marginTop: 2, fontVariant: ['tabular-nums'] },
  mini: { width: 46, height: 30, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  // Same footprint in the row: a 30×46 card centred in the 46-wide slot.
  miniPortrait: { width: 30, height: 46, marginHorizontal: 8, marginVertical: -8 },
});
