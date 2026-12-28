import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FlashList } from '@shopify/flash-list';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useShallow } from 'zustand/react/shallow';
import { categoryDef, CATEGORY_LIST, GROUPS } from '@/domain/categories';
import { sortCards } from '@/domain/order';
import { matchesQuery, type ItemSummary } from '@/domain/summary';
import type { Category, CategoryGroup, VaultItem } from '@/domain/types';
import { useVault } from '@/store/vaultStore';
import { confirm, showMenu, type MenuItem } from '@/components/ui/Dialog';
import { WalletStack } from '@/components/WalletStack';
import { confirmEdit, useSession } from '@/store/sessionStore';
import { UpNextCard, VaultRow } from '@/components/VaultRow';
import { Chip, CategoryTile, IconButton } from '@/components/ui/primitives';
import { TextField } from '@/components/ui/TextField';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Tap } from '@/components/ui/Tap';
import { toast } from '@/components/ui/Toast';
import { colors, radii, shadow, space, type } from '@/theme/theme';
import type { RootStackParamList } from '@/navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;
type Filter = 'all' | CategoryGroup | 'starred';

type Row =
  | { kind: 'header'; key: string; title: string }
  | { kind: 'stack'; key: string; group: CategoryGroup; ids: string[] }
  | { kind: 'item'; key: string; id: string; first: boolean; last: boolean };

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'cards', label: 'Cards' },
  { key: 'ids', label: 'IDs' },
  { key: 'tickets', label: 'Tickets' },
  { key: 'starred', label: 'Starred' },
];

const UP_NEXT_DAYS = 30;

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
  const insets = useSafeAreaInsets();
  const { items, summaries, order } = useVault(
    useShallow((s) => ({ items: s.items, summaries: s.summaries, order: s.order }))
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

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: order.length, cards: 0, ids: 0, tickets: 0, other: 0, starred: 0 };
    for (const id of order) {
      const it = items[id];
      c[categoryDef(it.category).group]++;
      if (it.favorite) c.starred++;
    }
    return c;
  }, [items, order]);

  const upNext = useMemo(() => {
    if (deferredQuery || (filter !== 'all' && filter !== 'tickets')) return [];
    return order
      .map((id) => summaries[id])
      .filter((s) => s.when && s.event !== 'past' && (s.daysAway ?? Infinity) <= UP_NEXT_DAYS)
      .sort((a, b) => a.when!.getTime() - b.when!.getTime())
      .slice(0, 8);
  }, [order, summaries, deferredQuery, filter]);

  const rows = useMemo<Row[]>(() => {
    const q = deferredQuery.trim();
    const pass = (it: VaultItem) => {
      if (filter === 'starred' && !it.favorite) return false;
      if (filter !== 'all' && filter !== 'starred' && categoryDef(it.category).group !== filter) return false;
      return !q || matchesQuery(summaries[it.id], q);
    };
    const visible = order.map((id) => items[id]).filter(pass);

    const out: Row[] = [];
    /** A titled group: card-shaped items as a wallet stack, the rest as one grouped list. */
    const pushGroup = (key: string, title: string, list: VaultItem[], allowStack: boolean, group?: CategoryGroup) => {
      if (!list.length) return;
      out.push({ kind: 'header', key: `h-${key}`, title });
      const cards =
        allowStack && group ? sortCards(list.filter((i) => categoryDef(i.category).shape === 'card')) : [];
      if (cards.length && group) out.push({ kind: 'stack', key: `st-${key}`, group, ids: cards.map((i) => i.id) });
      const rest = cards.length ? list.filter((i) => categoryDef(i.category).shape !== 'card') : list;
      rest.forEach((it, i) =>
        out.push({ kind: 'item', key: `${key}-${it.id}`, id: it.id, first: i === 0, last: i === rest.length - 1 })
      );
    };

    if (q) {
      pushGroup('results', visible.length ? `${visible.length} result${visible.length === 1 ? '' : 's'}` : '', visible, false);
      return out;
    }
    if (filter === 'all') pushGroup('starred', 'Starred', visible.filter((i) => i.favorite), false);
    for (const g of GROUPS) {
      let group = visible.filter((i) => categoryDef(i.category).group === g.key);
      if (filter === 'all') group = group.filter((i) => !i.favorite);
      if (g.key === 'tickets') group = group.sort((x, y) => ticketSort(summaries[x.id], summaries[y.id]));
      pushGroup(g.key, g.label, group, true, g.key);
    }
    return out;
  }, [items, order, summaries, deferredQuery, filter]);

  const open = useCallback((id: string) => navigation.navigate('Detail', { id }), [navigation]);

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
        items.push({ label: 'Show code full screen', icon: 'maximize', onPress: () => navigation.navigate('Present', { id }) });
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
      showMenu({ title: it.title, subtitle: [def.label, summary?.line].filter(Boolean).join(' · '), items });
    },
    [navigation]
  );

  const startAdd = (category: Category) => {
    setAdding(false);
    navigation.navigate('Editor', { category });
  };

  const isEmpty = order.length === 0;

  const header = (
    <View>
      <View style={styles.titleRow}>
        <View style={{ flex: 1 }}>
          <Text style={type.display} accessibilityRole="header">
            Vault
          </Text>
          <View style={styles.subRow}>
            <Feather name="lock" size={12} color={colors.textMute} />
            <Text style={type.caption}>
              {order.length} item{order.length === 1 ? '' : 's'}, encrypted on this device
            </Text>
          </View>
        </View>
        <IconButton icon="settings" label="Settings" onPress={() => navigation.navigate('Settings')} />
        <IconButton icon="lock" label="Lock vault" onPress={lock} />
      </View>

      {!isEmpty && (
        <>
          <TextField
            placeholder="Search names, routes, venues, last 4…"
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            accessibilityLabel="Search vault"
            right={
              query ? (
                <IconButton icon="x" label="Clear search" tone="bare" size={34} onPress={() => setQuery('')} />
              ) : (
                <Feather name="search" size={16} color={colors.textMute} style={{ marginRight: space.md }} />
              )
            }
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
            style={styles.chipsScroll}
            keyboardShouldPersistTaps="handled"
          >
            {FILTERS.filter((f) => f.key === 'all' || counts[f.key] > 0).map((f) => (
              <Chip key={f.key} label={f.label} active={filter === f.key} onPress={() => setFilter(f.key)} />
            ))}
          </ScrollView>
        </>
      )}

      {(notice || unreadable > 0) && (
        <Tap style={styles.notice} onPress={dismissNotice} accessibilityHint="Dismiss">
          <Feather name="info" size={15} color={colors.accent} />
          <Text style={[type.small, { flex: 1, color: colors.text }]}>
            {notice ?? `${unreadable} item${unreadable === 1 ? '' : 's'} couldn’t be decrypted and ${unreadable === 1 ? 'is' : 'are'} hidden.`}
          </Text>
          {notice && <Feather name="x" size={15} color={colors.textMute} />}
        </Tap>
      )}

      {upNext.length > 0 && (
        <View style={styles.upNext}>
          <Text style={[type.overline, styles.sectionTitle]}>Up next</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.upNextRow}>
            {upNext.map((s) => (
              <UpNextCard key={s.id} summary={s} category={items[s.id].category} color={items[s.id].color} onPress={open} />
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <FlashList
        data={isEmpty ? [] : rows}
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
            <View style={styles.noResults}>
              <Feather name="search" size={22} color={colors.textMute} />
              <Text style={type.small}>Nothing matches “{query}”.</Text>
            </View>
          )
        }
        renderItem={({ item: row }) =>
          row.kind === 'header' ? (
            <Text style={[type.heading, styles.groupHeader]} accessibilityRole="header">
              {row.title}
            </Text>
          ) : row.kind === 'stack' ? (
            <WalletStack
              items={row.ids.map((id) => items[id])}
              summaries={summaries}
              onOpen={open}
              onLongPress={quickActions}
              onReorder={(ids) => reorderCards(row.group, ids)}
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

      {!isEmpty && (
        <Tap
          style={[styles.fab, shadow.float, { bottom: insets.bottom + space.xl }]}
          onPress={() => setAdding(true)}
          haptic
          accessibilityLabel="Add item"
        >
          <Feather name="plus" size={26} color={colors.accentInk} />
        </Tap>
      )}

      <Sheet visible={adding} onClose={() => setAdding(false)} title="Add to vault" subtitle="Pick what you’re storing — fields adapt to it.">
        <AddGrid onPick={startAdd} />
      </Sheet>
    </SafeAreaView>
  );
}

function AddGrid({ onPick }: { onPick: (c: Category) => void }) {
  return (
    <ScrollView style={{ maxHeight: 520 }} showsVerticalScrollIndicator={false}>
      {GROUPS.map((g) => (
        <View key={g.key} style={{ marginBottom: space.lg }}>
          <Text style={[type.overline, { marginBottom: space.sm }]}>{g.label}</Text>
          <View style={styles.grid}>
            {CATEGORY_LIST.filter((c) => c.group === g.key).map((c) => (
              <Tap key={c.key} style={styles.gridItem} onPress={() => onPick(c.key)} accessibilityLabel={`Add ${c.label}`}>
                <CategoryTile icon={c.icon} color={c.color} size={40} />
                <Text style={[type.small, { color: colors.text }]} numberOfLines={1}>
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
  const quick: { c: Category; label: string }[] = [
    { c: 'payment_card', label: 'Add a payment card' },
    { c: 'identity', label: 'Add an ID document' },
    { c: 'flight', label: 'Add a boarding pass' },
    { c: 'membership', label: 'Add a loyalty card' },
  ];
  return (
    <View style={styles.empty}>
      <View style={styles.emptyMark}>
        <MaterialCommunityIcons name="wallet-outline" size={32} color={colors.accent} />
      </View>
      <Text style={[type.title, { textAlign: 'center' }]}>Nothing here yet</Text>
      <Text style={[type.small, { textAlign: 'center', lineHeight: 20 }]}>
        Scan a card to fill it in automatically, or add a ticket and see it laid out like the real thing.
      </Text>
      <View style={{ alignSelf: 'stretch', gap: space.sm, marginTop: space.lg }}>
        {quick.map((q, i) => (
          <Button key={q.c} label={q.label} variant={i === 0 ? 'primary' : 'secondary'} onPress={() => onAdd(q.c)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingTop: space.md, paddingBottom: space.lg },
  subRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 2 },
  chipsScroll: { marginHorizontal: -space.lg, marginTop: space.md },
  chips: { gap: space.sm, paddingHorizontal: space.lg },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.md,
    padding: space.md,
    marginTop: space.lg,
  },
  upNext: { marginTop: space.xl },
  upNextRow: { gap: space.md, paddingRight: space.lg },
  sectionTitle: { marginBottom: space.sm, paddingHorizontal: space.xs },
  groupHeader: { paddingHorizontal: space.xs, paddingTop: space.xl + space.xs, paddingBottom: space.md },
  noResults: { alignItems: 'center', gap: space.sm, paddingTop: space.xxxl },
  fab: {
    position: 'absolute',
    right: space.xl,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  gridItem: {
    width: '31.5%',
    alignItems: 'center',
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.xs,
    borderRadius: radii.md,
    backgroundColor: colors.raised,
  },
  empty: { alignItems: 'center', gap: space.sm, paddingTop: space.xxl, paddingHorizontal: space.md },
  emptyMark: {
    width: 72,
    height: 72,
    borderRadius: radii.xl,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
  },
});
