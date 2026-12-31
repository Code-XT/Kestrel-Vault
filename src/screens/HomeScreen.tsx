import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { BackHandler, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { useIsFocused } from '@react-navigation/native';
import { ReduceMotion, useSharedValue, withDelay, withSpring, type SharedValue } from 'react-native-reanimated';
import { Feather } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useShallow } from 'zustand/react/shallow';
import { categoryDef, CATEGORY_LIST, GROUPS } from '@/domain/categories';
import { sortCards } from '@/domain/order';
import { matchesQuery, type ItemSummary } from '@/domain/summary';
import type { Category, CategoryGroup, VaultItem } from '@/domain/types';
import { useVault } from '@/store/vaultStore';
import { confirm, showMenu, type MenuItem } from '@/components/ui/Dialog';
import { CardFace } from '@/components/CardFace';
import { isNear, NextUp } from '@/components/TicketView';
import { STUB_HEIGHT, STUB_STRIP, TicketStub } from '@/components/TicketStub';
import { NOTCH, Pocket, PocketShape, usePocketSize, WalletMark } from '@/components/Wallet';
import { useStackMetrics, WalletStack } from '@/components/WalletStack';
import { confirmEdit, useSession } from '@/store/sessionStore';
import { VaultRow } from '@/components/VaultRow';
import { Chip, CategoryTile, IconButton } from '@/components/ui/primitives';
import { TextField } from '@/components/ui/TextField';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Tap } from '@/components/ui/Tap';
import { toast } from '@/components/ui/Toast';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;
type Filter = 'all' | CategoryGroup | 'starred';

type Row =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'pocket'; key: string; group: CategoryGroup | 'starred'; title: string; ids: string[] }
  | { kind: 'item'; key: string; id: string; first: boolean; last: boolean };

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'cards', label: 'Cards' },
  { key: 'ids', label: 'IDs' },
  { key: 'tickets', label: 'Tickets' },
  { key: 'other', label: 'Other' },
  { key: 'starred', label: 'Starred' },
];

const UP_NEXT_DAYS = 30;
/** Tickets standing in a pocket before the rest move to its list. Card stacks always show every card. */
const POCKET_MAX = 6;
/** One word each: they are set large on the pocket fronts. */
const POCKET_TITLE: Record<CategoryGroup | 'starred', string> = {
  cards: 'Cards',
  ids: 'IDs',
  tickets: 'Tickets',
  other: 'Other',
  starred: 'Starred',
};

/** Tickets: upcoming soonest-first, then undated, then past most-recent-first. */
function ticketSort(a: ItemSummary, b: ItemSummary) {
  const rank = (s: ItemSummary) => (!s.when ? 1 : s.event === 'past' ? 2 : 0);
  const ra = rank(a);
  const rb = rank(b);
  if (ra !== rb) return ra - rb;
  if (!a.when || !b.when) return 0;
  return ra === 2 ? b.when.getTime() - a.when.getTime() : a.when.getTime() - b.when.getTime();
}

export default function HomeScreen({ navigation }: Props) {
  const { colors, shadow, type } = useTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { items, summaries, order } = useVault(
    useShallow((s) => ({ items: s.items, summaries: s.summaries, order: s.order })),
  );
  const unreadable = useVault((s) => s.unreadable);
  const reorderCards = useVault((s) => s.reorderCards);
  const notice = useSession((s) => s.notice);
  const dismissNotice = useSession((s) => s.dismissNotice);
  const lock = useSession((s) => s.lock);

  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const [filter, setFilter] = useState<Filter>('all');
  const [adding, setAdding] = useState(false);
  /** Searching, or looking at one pocket as a list. */
  const [browsing, setBrowsing] = useState(false);
  const [focusSearch, setFocusSearch] = useState(false);

  // The one flourish: on unlock the cards come up out of their pockets.
  const standing = useSharedValue(0);
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettled(true), 1100);
    standing.value = withDelay(80, withSpring(1, { damping: 17, stiffness: 120, reduceMotion: ReduceMotion.System }));
    return () => clearTimeout(t);
  }, [standing]);

  const browse = useCallback((f: Filter, focus: boolean) => {
    setFilter(f);
    setFocusSearch(focus);
    setBrowsing(true);
  }, []);
  const closeBrowse = useCallback(() => {
    setBrowsing(false);
    setQuery('');
    setFilter('all');
  }, []);
  const focused = useIsFocused();
  useEffect(() => {
    if (!browsing || !focused) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      closeBrowse();
      return true;
    });
    return () => sub.remove();
  }, [browsing, focused, closeBrowse]);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: order.length, cards: 0, ids: 0, tickets: 0, other: 0, starred: 0 };
    for (const id of order) {
      const it = items[id];
      c[categoryDef(it.category).group]++;
      if (it.favorite) c.starred++;
    }
    return c;
  }, [items, order]);

  const next = useMemo(
    () =>
      order
        .map((id) => summaries[id])
        .filter((s) => s.when && s.event !== 'past' && (s.daysAway ?? Infinity) <= UP_NEXT_DAYS)
        .sort((a, b) => a.when!.getTime() - b.when!.getTime())[0],
    [order, summaries],
  );

  const rows = useMemo<Row[]>(() => {
    const out: Row[] = [];
    const sorted = (key: CategoryGroup, list: VaultItem[]) =>
      key === 'tickets' ? [...list].sort((x, y) => ticketSort(summaries[x.id], summaries[y.id])) : sortCards(list);

    // ---- the wallet: one pocket per group, starred items in their own
    if (!browsing) {
      const all = order.map((id) => items[id]);
      const pocket = (group: CategoryGroup | 'starred', list: VaultItem[]) => {
        if (list.length)
          out.push({
            kind: 'pocket',
            key: `p-${group}`,
            group,
            title: POCKET_TITLE[group],
            ids: list.map((i) => i.id),
          });
      };
      pocket(
        'starred',
        all.filter((i) => i.favorite),
      );
      // Today's or tomorrow's ticket is already out, on top of the wallet.
      const taken = next && isNear(next) ? next.id : null;
      for (const g of GROUPS)
        pocket(
          g.key,
          sorted(
            g.key,
            all.filter((i) => !i.favorite && i.id !== taken && categoryDef(i.category).group === g.key),
          ),
        );
      return out;
    }

    // ---- browsing: a plain list, filtered and searched
    const q = deferredQuery.trim();
    const visible = order
      .map((id) => items[id])
      .filter((it) => {
        if (filter === 'starred' && !it.favorite) return false;
        if (filter !== 'all' && filter !== 'starred' && categoryDef(it.category).group !== filter) return false;
        return !q || matchesQuery(summaries[it.id], q);
      });
    const list = (key: string, title: string, group: VaultItem[]) => {
      if (!group.length) return;
      out.push({ kind: 'header', key: `h-${key}`, title });
      group.forEach((it, i) =>
        out.push({ kind: 'item', key: `${key}-${it.id}`, id: it.id, first: i === 0, last: i === group.length - 1 }),
      );
    };
    if (q) list('results', `${visible.length} result${visible.length === 1 ? '' : 's'}`, visible);
    else
      for (const g of GROUPS)
        list(
          g.key,
          g.label,
          sorted(
            g.key,
            visible.filter((i) => categoryDef(i.category).group === g.key),
          ),
        );
    return out;
  }, [items, order, summaries, deferredQuery, filter, browsing, next]);

  const open = useCallback((id: string) => navigation.navigate('Detail', { id }), [navigation]);
  const present = useCallback((id: string) => navigation.navigate('Present', { id }), [navigation]);

  const quickActions = useCallback(
    (id: string) => {
      const it = useVault.getState().items[id];
      if (!it) return;
      const summary = useVault.getState().summaries[id];
      const def = categoryDef(it.category);
      const items: MenuItem[] = [
        {
          label: it.favorite ? 'Remove star' : 'Star',
          icon: 'star',
          onPress: () => useVault.getState().toggleFavorite(id),
        },
        {
          label: 'Edit',
          icon: 'edit-3',
          onPress: async () => {
            if (await confirmEdit(it)) navigation.navigate('Editor', { id });
          },
        },
      ];
      if (it.barcode?.value)
        items.push({
          label: 'Show code full screen',
          icon: 'maximize',
          onPress: () => navigation.navigate('Present', { id }),
        });
      items.push({
        label: 'Delete',
        icon: 'trash-2',
        destructive: true,
        onPress: async () => {
          const ok = await confirm({
            title: 'Delete item?',
            message: `“${it.title}” and its photos will be permanently removed from this device.`,
            confirmLabel: 'Delete',
            destructive: true,
            icon: 'trash-2',
          });
          if (!ok) return;
          await useVault.getState().remove(id);
          toast('Deleted', 'trash-2');
        },
      });
      showMenu({ title: it.title, subtitle: [def.label, summary?.line].filter(Boolean).join(', '), items });
    },
    [navigation],
  );

  const startAdd = (category: Category) => {
    setAdding(false);
    navigation.navigate('Editor', { category });
  };

  const isEmpty = order.length === 0;

  const noticeBar = (notice || unreadable > 0) && (
    <Tap style={styles.notice} onPress={dismissNotice} accessibilityHint="Dismiss">
      <Feather name="info" size={17} color={colors.link} />
      <Text style={[type.small, { flex: 1, color: colors.text }]}>
        {notice ??
          `${unreadable} item${unreadable === 1 ? '' : 's'} couldn’t be decrypted and ${unreadable === 1 ? 'is' : 'are'} hidden.`}
      </Text>
      {notice && <Feather name="x" size={17} color={colors.textMute} />}
    </Tap>
  );

  const header = browsing ? (
    <View style={styles.chipsWrap}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
        keyboardShouldPersistTaps="handled"
      >
        {FILTERS.filter((f) => f.key === 'all' || counts[f.key] > 0).map((f) => (
          <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
        ))}
      </ScrollView>
    </View>
  ) : (
    <View>
      <View style={styles.titleRow}>
        <WalletMark size={38} />
        <Text style={styles.wordmark} accessibilityRole="header">
          Kestrel
        </Text>
        <IconButton icon="settings" label="Settings" size={44} onPress={() => navigation.navigate('Settings')} />
        <IconButton icon="lock" label="Lock vault" size={44} onPress={lock} />
      </View>
      {noticeBar}
      {next && <NextUp item={items[next.id]} summary={next} onOpen={open} onPresent={present} />}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {browsing && (
        <View style={styles.searchBar}>
          <IconButton icon="chevron-left" label="Back to wallet" size={44} onPress={closeBrowse} />
          <View style={{ flex: 1 }}>
            <TextField
              placeholder="Name, route, venue, last 4"
              value={query}
              onChangeText={setQuery}
              autoFocus={focusSearch}
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search vault"
              right={
                query ? (
                  <IconButton icon="x" label="Clear search" tone="bare" size={36} onPress={() => setQuery('')} />
                ) : null
              }
            />
          </View>
        </View>
      )}
      <FlashList
        // Pockets and rows have nothing in common to recycle or scroll back to.
        key={browsing ? 'browse' : 'wallet'}
        data={rows}
        keyExtractor={(r) => r.key}
        getItemType={(r) => r.kind}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: space.lg, paddingBottom: insets.bottom + 120 }}
        ListHeaderComponent={header}
        ListEmptyComponent={
          isEmpty ? (
            <EmptyVault onAdd={startAdd} />
          ) : (
            <Text style={[type.body, styles.noResults]}>
              {query
                ? `Nothing matches “${query}”. Masked numbers can only be found by their last 4 digits.`
                : 'Nothing here.'}
            </Text>
          )
        }
        extraData={settled}
        renderItem={({ item: row }) =>
          row.kind === 'header' ? (
            <Text style={[type.heading, styles.groupHeader]} accessibilityRole="header">
              {row.title}
            </Text>
          ) : row.kind === 'pocket' ? (
            <PocketRow
              row={row}
              items={items}
              summaries={summaries}
              standing={standing}
              settled={settled}
              onOpen={open}
              onLongPress={quickActions}
              onReorder={reorderCards}
              onBrowse={browse}
            />
          ) : (
            <VaultRow
              first={row.first}
              last={row.last}
              summary={summaries[row.id]}
              category={items[row.id].category}
              color={items[row.id].color}
              favorite={items[row.id].favorite}
              portrait={items[row.id].orientation === 'portrait'}
              onPress={open}
              onLongPress={quickActions}
            />
          )
        }
      />

      {!isEmpty && !browsing && (
        <View style={[styles.dock, shadow.float, { bottom: insets.bottom + space.lg }]}>
          <Tap style={styles.dockSearch} onPress={() => browse('all', true)} accessibilityLabel="Search vault">
            <Feather name="search" size={20} color={colors.dockInk} />
            <Text style={styles.dockText}>Search</Text>
          </Tap>
          <Tap style={styles.dockAdd} onPress={() => setAdding(true)} haptic accessibilityLabel="Add item">
            <Feather name="plus" size={22} color={colors.accentInk} />
            <Text style={styles.dockText}>Add</Text>
          </Tap>
        </View>
      )}

      <Sheet visible={adding} onClose={() => setAdding(false)} title="What are you adding?">
        <AddGrid onPick={startAdd} />
      </Sheet>
    </SafeAreaView>
  );
}

function PocketRow({
  row,
  items,
  summaries,
  standing,
  settled,
  onOpen,
  onLongPress,
  onReorder,
  onBrowse,
}: {
  row: Extract<Row, { kind: 'pocket' }>;
  items: Record<string, VaultItem>;
  summaries: Record<string, ItemSummary>;
  standing: SharedValue<number>;
  settled: boolean;
  onOpen: (id: string) => void;
  onLongPress: (id: string) => void;
  onReorder: (group: CategoryGroup, ids: string[]) => void;
  onBrowse: (filter: Filter, focus: boolean) => void;
}) {
  const { width, height, strip } = useStackMetrics();
  const { group, ids, title } = row;
  const list = ids.map((id) => items[id]);
  const cardsOnly = group === 'cards' || group === 'ids';
  const shown = cardsOnly ? list : list.slice(0, POCKET_MAX);
  const lastIsCard = cardsOnly || categoryDef(shown[shown.length - 1].category).shape === 'card';
  // The last item shows its strip plus the depth of the notch.
  const overlap = lastIsCard ? height - strip - NOTCH + 6 : STUB_HEIGHT - STUB_STRIP - NOTCH + 6;
  const detail = shown.length < list.length ? `all ${list.length}` : String(list.length);

  return (
    <Pocket
      title={title}
      detail={detail}
      overlap={overlap}
      open={standing}
      settled={settled}
      onPress={() => onBrowse(group, false)}
    >
      {cardsOnly ? (
        <WalletStack
          items={list}
          summaries={summaries}
          onOpen={onOpen}
          onLongPress={onLongPress}
          onReorder={(next) => onReorder(group, next)}
        />
      ) : (
        shown.map((it, i) => {
          const card = categoryDef(it.category).shape === 'card';
          const full = card ? height : STUB_HEIGHT;
          return (
            <View key={it.id} style={{ width, height: i === shown.length - 1 ? full : card ? strip : STUB_STRIP }}>
              {card ? (
                <Tap
                  onPress={() => onOpen(it.id)}
                  onLongPress={() => onLongPress(it.id)}
                  delayLongPress={300}
                  pressedStyle={{ opacity: 1, transform: [{ translateY: -4 }] }}
                  accessibilityLabel={`${it.title}. ${summaries[it.id].line}`}
                >
                  <CardFace
                    item={it.orientation ? { ...it, orientation: undefined } : it}
                    summary={summaries[it.id]}
                    width={width}
                    filed
                  />
                </Tap>
              ) : (
                <TicketStub
                  item={it}
                  summary={summaries[it.id]}
                  width={width}
                  onPress={onOpen}
                  onLongPress={onLongPress}
                />
              )}
            </View>
          );
        })
      )}
    </Pocket>
  );
}

function AddGrid({ onPick }: { onPick: (c: Category) => void }) {
  const { type } = useTheme();
  const styles = useStyles();
  return (
    <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
      {GROUPS.map((g) => (
        <View key={g.key} style={{ marginBottom: space.lg }}>
          <Text style={[type.overline, { marginBottom: space.sm }]}>{g.label}</Text>
          <View style={styles.grid}>
            {CATEGORY_LIST.filter((c) => c.group === g.key).map((c) => (
              <Tap
                key={c.key}
                style={styles.gridItem}
                onPress={() => onPick(c.key)}
                accessibilityLabel={`Add ${c.label}`}
              >
                <CategoryTile icon={c.icon} color={c.color} size={40} />
                <Text style={[type.bodyStrong, { flex: 1, fontSize: 15.5 }]} numberOfLines={2}>
                  {c.label}
                </Text>
              </Tap>
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}

function EmptyVault({ onAdd }: { onAdd: (c: Category) => void }) {
  const { colors, type } = useTheme();
  const styles = useStyles();
  const quick: { c: Category; label: string }[] = [
    { c: 'payment_card', label: 'Add a payment card' },
    { c: 'identity', label: 'Add an ID document' },
    { c: 'flight', label: 'Add a boarding pass' },
    { c: 'membership', label: 'Add a loyalty card' },
  ];
  const { width } = usePocketSize();
  return (
    <View style={styles.empty}>
      <Text style={type.display}>Your wallet is empty</Text>
      <Text style={[type.body, { color: colors.textDim, lineHeight: 23 }]}>
        Scan a card and its details fill themselves in. Add a ticket and it moves to the top when the day comes.
      </Text>
      <View style={styles.emptyActions}>
        {quick.map((q) => (
          <Button key={q.c} label={q.label} variant="inverse" size="lg" onPress={() => onAdd(q.c)} />
        ))}
      </View>
      <View style={{ width, height: 400, position: 'absolute', bottom: 0 }} pointerEvents="none">
        <PocketShape width={width} height={400} />
      </View>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.bg },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingTop: space.sm,
      paddingBottom: space.lg,
    },
    wordmark: { flex: 1, color: colors.text, fontFamily: font.heavy, fontSize: 25, letterSpacing: -0.7, marginLeft: 2 },
    searchBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.lg,
      paddingVertical: space.sm,
    },
    chipsWrap: { marginHorizontal: -space.lg, paddingTop: space.xs },
    chips: { gap: space.sm, paddingHorizontal: space.lg },
    notice: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      backgroundColor: colors.surface,
      borderRadius: radii.md,
      padding: space.lg,
      marginBottom: space.lg,
    },
    groupHeader: { paddingHorizontal: space.xs, paddingTop: space.xl, paddingBottom: space.md },
    noResults: { color: colors.textDim, lineHeight: 23, paddingTop: space.xl, paddingHorizontal: space.xs },
    dock: {
      position: 'absolute',
      alignSelf: 'center',
      flexDirection: 'row',
      gap: space.xs,
      padding: 6,
      borderRadius: radii.pill,
      backgroundColor: colors.dock,
    },
    dockSearch: {
      height: 50,
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.sm,
      paddingHorizontal: space.xl,
      borderRadius: 25,
    },
    dockAdd: {
      height: 50,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingLeft: space.lg,
      paddingRight: 20,
      borderRadius: 25,
      backgroundColor: colors.accent,
    },
    dockText: { color: colors.dockInk, fontFamily: font.bold, fontSize: 17 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
    gridItem: {
      width: '48.5%',
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      padding: space.md,
      borderRadius: radii.md,
      backgroundColor: colors.sunken,
    },
    empty: { gap: space.md, paddingTop: space.lg, minHeight: 620 },
    emptyActions: { position: 'absolute', left: space.xl, right: space.xl, bottom: space.xl, gap: space.md, zIndex: 1 },
  }),
);
