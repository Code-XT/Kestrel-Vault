import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { categoryDef } from '@/domain/categories';
import { formatDate, formatTime } from '@/domain/dates';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { swatch } from '@/theme/palette';
import { font, space } from '@/theme/theme';
import { useTheme } from '@/theme/useTheme';
import { Tap } from './ui/Tap';

export const STUB_HEIGHT = 150;
export const STUB_STRIP = 80;

const BITE = 5;

/** A strip of paper torn along a perforation: bites out of the top edge. */
function torn(w: number, h: number) {
  const n = Math.floor(w / (BITE * 3.4));
  const gap = (w - n * BITE * 2) / (n + 1);
  let d = 'M0 0';
  for (let i = 0; i < n; i++) d += `h${gap}a${BITE} ${BITE} 0 0 0 ${BITE * 2} 0`;
  return `${d}H${w}V${h}H0Z`;
}

/** A sheet with its corner folded over. */
const FOLD = 22;
const sheet = (w: number, h: number) => `M0 10Q0 0 10 0H${w - FOLD}L${w} ${FOLD}V${h}H0Z`;

/**
 * A ticket (or any other non-card item) standing in a pocket: only the top
 * strip shows, so that is where the route or name, date and countdown go.
 */
export const TicketStub = React.memo(function TicketStub({
  item,
  summary,
  width,
  onPress,
  onLongPress,
}: {
  item: VaultItem;
  summary: ItemSummary;
  width: number;
  onPress: (id: string) => void;
  onLongPress: (id: string) => void;
}) {
  const { colors } = useTheme();
  const def = categoryDef(item.category);
  const ticket = def.shape === 'ticket';
  const past = summary.event === 'past';
  const s = swatch(item.color ?? def.color);
  const base = !ticket ? colors.surface : past ? colors.faded : s.base;
  const ink = !ticket ? colors.text : past ? colors.textDim : s.ink;
  // Airport codes fit on one line; station names don't, so those go by the ticket's name.
  const route = !!summary.from && !!summary.to && summary.from.length <= 4 && summary.to.length <= 4;
  const line = ticket
    ? summary.when
      ? `${formatDate(summary.when)}${summary.whenHasTime ? `, ${formatTime(summary.when)}` : ''}`
      : (summary.venue ?? def.label)
    : (item.subtitle ?? def.label);

  return (
    <Tap
      onPress={() => onPress(item.id)}
      onLongPress={() => onLongPress(item.id)}
      delayLongPress={300}
      pressedStyle={{ opacity: 1, transform: [{ translateY: -4 }] }}
      style={{ width, height: STUB_HEIGHT }}
      accessibilityLabel={`${summary.title}. ${summary.line}${summary.badge ? `. ${summary.badge.text}` : ''}`}
    >
      <Svg width={width} height={STUB_HEIGHT} style={StyleSheet.absoluteFill}>
        <Path d={ticket ? torn(width, STUB_HEIGHT) : sheet(width, STUB_HEIGHT)} fill={base} />
        {ticket ? (
          <Path d={`M0 ${STUB_STRIP - 1}H${width}`} stroke={ink} strokeOpacity={0.25} strokeWidth={1} />
        ) : (
          <Path
            d={`M${width - FOLD} 0V${FOLD - 6}Q${width - FOLD} ${FOLD} ${width - FOLD + 6} ${FOLD}H${width}Z`}
            fill={colors.raised}
          />
        )}
      </Svg>
      <View style={styles.strip}>
        <MaterialCommunityIcons name={def.icon as never} size={24} color={ink} />
        <View style={styles.text}>
          {route ? (
            <View style={styles.route}>
              <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
                {summary.from}
              </Text>
              <MaterialCommunityIcons name="arrow-right" size={17} color={ink} />
              <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
                {summary.to}
              </Text>
            </View>
          ) : (
            <Text style={[styles.title, { color: ink }]} numberOfLines={1}>
              {summary.title}
            </Text>
          )}
          <Text style={[styles.line, { color: ink }]} numberOfLines={1}>
            {line}
          </Text>
        </View>
        {summary.badge && !past && (
          <Text style={[styles.badge, { color: ink }]}>{summary.event === 'today' ? 'Today' : summary.badge.text}</Text>
        )}
      </View>
    </Tap>
  );
});

const styles = StyleSheet.create({
  strip: {
    height: STUB_STRIP,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingTop: 6,
  },
  text: { flex: 1, gap: 1 },
  route: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  title: { fontFamily: font.heavy, fontSize: 19, letterSpacing: -0.3, flexShrink: 1 },
  line: { fontFamily: font.medium, fontSize: 14, fontVariant: ['tabular-nums'] },
  badge: { fontFamily: font.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
});
