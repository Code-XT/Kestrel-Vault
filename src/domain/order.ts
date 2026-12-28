import type { VaultItem } from './types';

type CardPosition = Pick<VaultItem, 'id' | 'updatedAt' | 'sortOrder'>;

const hasPosition = (item: CardPosition) => typeof item.sortOrder === 'number' && Number.isFinite(item.sortOrder);

/**
 * Order of cards in a wallet stack. Cards without a manual position (new or
 * never arranged) sit above the arranged ones, newest first; arranged cards
 * follow their saved `sortOrder`.
 */
export function sortCards<T extends CardPosition>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const am = hasPosition(a);
    const bm = hasPosition(b);
    if (am !== bm) return am ? 1 : -1;
    if (am && bm && a.sortOrder !== b.sortOrder) return a.sortOrder! - b.sortOrder!;
    if (a.updatedAt !== b.updatedAt) return b.updatedAt - a.updatedAt;
    return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
  });
}

/**
 * Works out the saved position of every card in a group after one stack has
 * been dragged into `orderedIds`. `groupCards` is every card in the group,
 * including ones not shown in that stack (starred cards are rows elsewhere on
 * the home screen); those keep their places while the dragged cards fill
 * their slots in the new order.
 *
 * Returns card id → `sortOrder` for the whole group (0…n-1).
 */
export function assignCardOrder<T extends CardPosition>(groupCards: T[], orderedIds: string[]): Map<string, number> {
  const current = sortCards(groupCards);
  const present = new Set(current.map((c) => c.id));
  const wanted: string[] = [];
  const wantedSet = new Set<string>();
  for (const id of orderedIds) {
    if (present.has(id) && !wantedSet.has(id)) {
      wantedSet.add(id);
      wanted.push(id);
    }
  }
  if (!wanted.length) return new Map(current.map((c, i) => [c.id, i]));

  let next = 0;
  const merged = current.map((c) => (wantedSet.has(c.id) ? wanted[next++] : c.id));
  return new Map(merged.map((id, index) => [id, index]));
}
