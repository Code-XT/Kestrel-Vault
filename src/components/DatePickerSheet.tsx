import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';
import {
  hasTime,
  monthGrid,
  parseCardExpiry,
  parseDateTime,
  sameDay,
  toDateTimeValue,
  toDateValue,
  toExpiryValue,
} from '@/domain/dates';
import { Sheet } from './ui/Sheet';
import { Button } from './ui/Button';
import { Tap } from './ui/Tap';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

export type PickerKind = 'date' | 'datetime' | 'expiry';

const MONTHS_SHORT = Array.from({ length: 12 }, (_, m) =>
  new Date(2000, m, 1).toLocaleDateString(undefined, { month: 'short' }),
);
// 3 Jan 2000 was a Monday.
const WEEKDAYS = Array.from({ length: 7 }, (_, i) =>
  new Date(2000, 0, 3 + i).toLocaleDateString(undefined, { weekday: 'narrow' }),
);
const HOURS = Array.from({ length: 24 }, (_, h) => h);
const MINUTES = Array.from({ length: 12 }, (_, i) => i * 5);
const pad2 = (n: number) => String(n).padStart(2, '0');

/**
 * Picker for date-like fields. Mounted only while open (the parent renders it
 * conditionally), so each opening starts from the field's current value.
 */
export function DatePickerSheet({
  kind,
  title,
  value,
  onPick,
  onClose,
}: {
  kind: PickerKind;
  title: string;
  value: string;
  onPick: (value: string) => void;
  onClose: () => void;
}) {
  const styles = useStyles();
  const pick = (v: string) => {
    onPick(v);
    onClose();
  };
  return (
    <Sheet visible onClose={onClose} title={title}>
      {kind === 'expiry' ? (
        <ExpiryPicker value={value} onPick={pick} />
      ) : (
        <CalendarPicker withTime={kind === 'datetime'} value={value} onPick={pick} />
      )}
      {!!value && <Button label="Clear" icon="x" variant="ghost" onPress={() => pick('')} style={styles.clear} />}
    </Sheet>
  );
}

// ---- calendar --------------------------------------------------------------

function CalendarPicker({
  withTime,
  value,
  onPick,
}: {
  withTime: boolean;
  value: string;
  onPick: (v: string) => void;
}) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const today = useMemo(() => new Date(), []);
  const initial = parseDateTime(value);
  const [selected, setSelected] = useState<Date | null>(initial);
  const [view, setView] = useState(() => ({
    year: (initial ?? today).getFullYear(),
    month: (initial ?? today).getMonth(),
  }));
  const [years, setYears] = useState(false);
  const [time, setTime] = useState<{ hour: number; minute: number } | null>(
    initial && hasTime(value) ? { hour: initial.getHours(), minute: initial.getMinutes() } : null,
  );

  const shift = (delta: number) =>
    setView((v) => {
      const d = new Date(v.year, v.month + delta, 1);
      return { year: d.getFullYear(), month: d.getMonth() };
    });

  const chooseDay = (day: number) => {
    const d = new Date(view.year, view.month, day);
    // A date on its own is done in one tap; with a time, wait for Done.
    if (!withTime) onPick(toDateValue(d));
    else setSelected(d);
  };

  const monthLabel = new Date(view.year, view.month, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  });

  return (
    <View style={{ gap: space.md }}>
      <View style={styles.calHead}>
        <Tap
          onPress={() => setYears((y) => !y)}
          style={styles.monthBtn}
          accessibilityLabel={`${monthLabel}. Choose year`}
        >
          <Text style={type.heading}>{monthLabel}</Text>
          <Feather name={years ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textDim} />
        </Tap>
        {!years && (
          <View style={styles.arrows}>
            <Tap onPress={() => shift(-1)} style={styles.arrow} accessibilityLabel="Previous month">
              <Feather name="chevron-left" size={20} color={colors.text} />
            </Tap>
            <Tap onPress={() => shift(1)} style={styles.arrow} accessibilityLabel="Next month">
              <Feather name="chevron-right" size={20} color={colors.text} />
            </Tap>
          </View>
        )}
      </View>

      {years ? (
        <YearGrid
          selected={view.year}
          from={1920}
          to={today.getFullYear() + 30}
          onPick={(year) => {
            setView((v) => ({ ...v, year }));
            setYears(false);
          }}
        />
      ) : (
        <View>
          <View style={styles.week}>
            {WEEKDAYS.map((w, i) => (
              <Text key={i} style={[type.caption, styles.weekday]}>
                {w}
              </Text>
            ))}
          </View>
          {monthGrid(view.year, view.month).map((week, wi) => (
            <View key={wi} style={styles.week}>
              {week.map((day, di) => {
                if (!day) return <View key={di} style={styles.cell} />;
                const d = new Date(view.year, view.month, day);
                const isSel = !!selected && sameDay(d, selected);
                const isToday = sameDay(d, today);
                return (
                  <Tap
                    key={di}
                    onPress={() => chooseDay(day)}
                    style={styles.cell}
                    pressedStyle={{ opacity: 0.6 }}
                    accessibilityLabel={d.toLocaleDateString(undefined, {
                      dateStyle: 'full',
                    })}
                    accessibilityState={{ selected: isSel }}
                  >
                    <View style={[styles.day, isToday && styles.today, isSel && styles.daySel]}>
                      <Text style={[styles.dayText, isSel && styles.dayTextSel]}>{day}</Text>
                    </View>
                  </Tap>
                );
              })}
            </View>
          ))}
        </View>
      )}

      {withTime && !years && (
        <View style={{ gap: space.sm }}>
          <Text style={type.overline}>Time {time ? `· ${pad2(time.hour)}:${pad2(time.minute)}` : '· optional'}</Text>
          <ChipRow
            items={[{ key: 'none', label: 'No time' }, ...HOURS.map((h) => ({ key: String(h), label: pad2(h) }))]}
            selected={time ? String(time.hour) : 'none'}
            onPick={(k) => setTime(k === 'none' ? null : { hour: Number(k), minute: time?.minute ?? 0 })}
          />
          {time && (
            <ChipRow
              items={MINUTES.map((m) => ({
                key: String(m),
                label: `:${pad2(m)}`,
              }))}
              selected={String(time.minute - (time.minute % 5))}
              onPick={(k) => setTime({ hour: time.hour, minute: Number(k) })}
            />
          )}
          <Button
            label={selected ? 'Done' : 'Pick a day'}
            disabled={!selected}
            onPress={() => selected && onPick(toDateTimeValue(selected, time))}
          />
        </View>
      )}
    </View>
  );
}

function ChipRow({
  items,
  selected,
  onPick,
}: {
  items: { key: string; label: string }[];
  selected: string;
  onPick: (key: string) => void;
}) {
  const styles = useStyles();
  const index = Math.max(
    0,
    items.findIndex((i) => i.key === selected),
  );
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
      // Bring the current choice into view (chips are ~52pt wide).
      contentOffset={{ x: Math.max(0, index * 52 - 104), y: 0 }}
    >
      {items.map((i) => {
        const on = i.key === selected;
        return (
          <Tap
            key={i.key}
            onPress={() => onPick(i.key)}
            style={[styles.chip, on && styles.chipOn]}
            accessibilityState={{ selected: on }}
            accessibilityLabel={i.label}
          >
            <Text style={[styles.chipText, on && styles.chipTextOn]}>{i.label}</Text>
          </Tap>
        );
      })}
    </ScrollView>
  );
}

function YearGrid({
  selected,
  from,
  to,
  onPick,
}: {
  selected: number;
  from: number;
  to: number;
  onPick: (y: number) => void;
}) {
  const styles = useStyles();
  const years = Array.from({ length: to - from + 1 }, (_, i) => to - i); // newest first
  const row = Math.floor(years.indexOf(selected) / 4);
  return (
    <ScrollView style={styles.yearScroll} contentOffset={{ x: 0, y: Math.max(0, row * 52 - 104) }}>
      <View style={styles.grid}>
        {years.map((y) => (
          <Tap
            key={y}
            onPress={() => onPick(y)}
            style={[styles.gridCell, y === selected && styles.chipOn]}
            accessibilityState={{ selected: y === selected }}
          >
            <Text style={[styles.chipText, y === selected && styles.chipTextOn]}>{y}</Text>
          </Tap>
        ))}
      </View>
    </ScrollView>
  );
}

// ---- card expiry -------------------------------------------------------------

function ExpiryPicker({ value, onPick }: { value: string; onPick: (v: string) => void }) {
  const { type } = useTheme();
  const styles = useStyles();
  const now = new Date();
  const initial = parseCardExpiry(value);
  const [month, setMonth] = useState<number | null>(initial ? initial.getMonth() + 1 : null);
  const [year, setYear] = useState<number>(initial ? initial.getFullYear() : now.getFullYear());
  // Cards are issued for up to ~10 years; a few past years cover expired ones.
  const years = Array.from({ length: 16 }, (_, i) => now.getFullYear() - 3 + i);

  return (
    <View style={{ gap: space.md }}>
      <Text style={type.overline}>Month</Text>
      <View style={styles.grid}>
        {MONTHS_SHORT.map((label, i) => {
          const m = i + 1;
          const on = m === month;
          return (
            <Tap
              key={m}
              onPress={() => setMonth(m)}
              style={[styles.gridCell, on && styles.chipOn]}
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
            >
              <Text style={[styles.chipText, on && styles.chipTextOn]}>{pad2(m)}</Text>
              <Text style={[styles.gridSub, on && styles.chipTextOn]}>{label}</Text>
            </Tap>
          );
        })}
      </View>
      <Text style={type.overline}>Year</Text>
      <ChipRow
        items={years.map((y) => ({ key: String(y), label: String(y) }))}
        selected={String(year)}
        onPick={(k) => setYear(Number(k))}
      />
      <Button
        label={month ? `Use ${toExpiryValue(month, year)}` : 'Pick a month'}
        disabled={!month}
        onPress={() => month && onPick(toExpiryValue(month, year))}
      />
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    clear: { marginTop: space.xs },
    calHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    monthBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 6,
    },
    arrows: { flexDirection: 'row', gap: space.xs },
    arrow: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    week: { flexDirection: 'row' },
    weekday: { flex: 1, textAlign: 'center', paddingVertical: 6 },
    cell: {
      flex: 1,
      aspectRatio: 1,
      maxHeight: 46,
      alignItems: 'center',
      justifyContent: 'center',
    },
    day: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
    },
    today: { borderWidth: 1, borderColor: colors.lineStrong },
    daySel: { backgroundColor: colors.accent, borderWidth: 0 },
    dayText: { color: colors.text, fontSize: 15, fontFamily: font.medium },
    dayTextSel: { color: colors.accentInk, fontFamily: font.bold },
    chips: { gap: 6, paddingRight: space.lg },
    chip: {
      minWidth: 46,
      height: 38,
      paddingHorizontal: 10,
      borderRadius: radii.sm,
      backgroundColor: colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    chipOn: { backgroundColor: colors.accent },
    chipText: {
      color: colors.text,
      fontSize: 14,
      fontFamily: font.semibold,
      fontVariant: ['tabular-nums'],
    },
    chipTextOn: { color: colors.accentInk },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    gridCell: {
      width: '22.6%',
      height: 46,
      borderRadius: radii.sm,
      backgroundColor: colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    gridSub: {
      color: colors.textMute,
      fontSize: 10.5,
      fontFamily: font.semibold,
      marginTop: 1,
    },
    yearScroll: { maxHeight: 300 },
  }),
);
