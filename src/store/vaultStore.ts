import { create } from 'zustand';
import * as storage from '@/services/storage';
import { deleteImage, sweepOrphanImages } from '@/services/images';
import { summarize, type ItemSummary } from '@/domain/summary';
import { newId } from '@/domain/ids';
import { normaliseForStorage } from '@/domain/fields';
import { categoryDef } from '@/domain/categories';
import { assignCardOrder } from '@/domain/order';
import type { CategoryGroup, DraftItem, VaultItem } from '@/domain/types';

/**
 * Decrypted items for the current session. Populated on unlock, emptied on
 * lock. Summaries (the derived list/detail presentation data) are computed
 * once per item revision here, not in render.
 */
interface VaultState {
  items: Record<string, VaultItem>;
  summaries: Record<string, ItemSummary>;
  /** Item ids ordered by most recently updated. */
  order: string[];
  loaded: boolean;
  /** Rows that could not be decrypted on load. */
  unreadable: number;

  load: () => Promise<void>;
  clear: () => void;
  save: (draft: DraftItem) => Promise<VaultItem>;
  remove: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  /** Save a new card order for one home-screen stack (ids in visible stack order). */
  reorderCards: (group: CategoryGroup, orderedIds: string[]) => Promise<void>;
  /** Bulk upsert (restore). */
  putMany: (items: VaultItem[]) => Promise<void>;
  /** Re-derive summaries (relative dates go stale across midnight). */
  refreshSummaries: () => void;
}

/**
 * Builds the in-memory view. An item that can't be summarised (malformed,
 * e.g. written by an older build) is left out and counted, never allowed to
 * throw: one bad row must not make the whole vault fail to unlock.
 */
function index(items: VaultItem[]) {
  const now = new Date();
  const byId: Record<string, VaultItem> = {};
  const summaries: Record<string, ItemSummary> = {};
  let broken = 0;
  for (const it of items) {
    try {
      summaries[it.id] = summarize(it, now);
      byId[it.id] = it;
    } catch {
      broken++;
    }
  }
  const order = Object.values(byId)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((i) => i.id);
  return { view: { items: byId, summaries, order }, broken };
}

function imageIds(item?: VaultItem): string[] {
  return item ? [item.images.front, item.images.back].filter((x): x is string => !!x) : [];
}

export const useVault = create<VaultState>((set, get) => ({
  items: {},
  summaries: {},
  order: [],
  loaded: false,
  unreadable: 0,

  load: async () => {
    const { items, failed } = await storage.loadAllItems();
    const { view, broken } = index(items);
    set({ ...view, loaded: true, unreadable: failed.length + broken });
    // Housekeeping off the critical path. Skipped if any row couldn't be read:
    // its photos aren't in the referenced set and must not be deleted.
    if (failed.length || broken) return;
    setTimeout(() => {
      try {
        sweepOrphanImages(new Set(items.flatMap(imageIds)));
      } catch {
        // non-fatal
      }
    }, 1500);
  },

  clear: () => set({ items: {}, summaries: {}, order: [], loaded: false, unreadable: 0 }),

  save: async (draft) => {
    const now = Date.now();
    const previous = draft.id ? get().items[draft.id] : undefined;
    const item: VaultItem = {
      ...draft,
      id: draft.id ?? newId('v_'),
      schema: 2,
      title: draft.title.trim() || 'Untitled',
      subtitle: draft.subtitle?.trim() || undefined,
      notes: draft.notes?.trim() || undefined,
      createdAt: previous?.createdAt ?? draft.createdAt ?? now,
      updatedAt: now,
      fields: draft.fields
        .map((f) => ({ ...f, label: f.label.trim() || 'Field', value: normaliseForStorage(f.kind, f.value) }))
        // Unfilled template fields are noise on the detail screen; the editor re-adds them.
        .filter((f) => f.value !== ''),
    };
    await storage.saveItem(item);

    // Drop images that were replaced or removed by this edit.
    const kept = new Set(imageIds(item));
    imageIds(previous).forEach((id) => !kept.has(id) && deleteImage(id));

    set((s) => {
      const items = { ...s.items, [item.id]: item };
      return {
        items,
        summaries: { ...s.summaries, [item.id]: summarize(item) },
        order: [item.id, ...s.order.filter((id) => id !== item.id)],
      };
    });
    return item;
  },

  remove: async (id) => {
    const item = get().items[id];
    await storage.deleteItem(id);
    imageIds(item).forEach(deleteImage);
    set((s) => {
      const { [id]: _i, ...items } = s.items;
      const { [id]: _s, ...summaries } = s.summaries;
      return { items, summaries, order: s.order.filter((x) => x !== id) };
    });
  },

  toggleFavorite: async (id) => {
    const item = get().items[id];
    if (!item) return;
    // Starring isn't an edit: keep updatedAt so ordering and restore merges are unaffected.
    const next = { ...item, favorite: !item.favorite };
    await storage.saveItem(next);
    set((s) => ({ items: { ...s.items, [id]: next }, summaries: { ...s.summaries, [id]: summarize(next) } }));
  },

  reorderCards: async (group, orderedIds) => {
    const groupCards = Object.values(get().items).filter((it) => {
      const def = categoryDef(it.category);
      return def.group === group && def.shape === 'card';
    });
    if (groupCards.length < 2) return;
    const positions = assignCardOrder(groupCards, orderedIds);
    const updates: VaultItem[] = [];
    const items = { ...get().items };
    for (const card of groupCards) {
      const sortOrder = positions.get(card.id);
      if (sortOrder === undefined || sortOrder === card.sortOrder) continue;
      // Arranging isn't an edit to the card itself: leave updatedAt alone.
      const next = { ...card, sortOrder };
      items[card.id] = next;
      updates.push(next);
    }
    if (!updates.length) return;
    set({ items });
    await storage.saveItems(updates);
  },

  putMany: async (incoming) => {
    await storage.saveItems(incoming);
    const merged = { ...get().items };
    incoming.forEach((i) => (merged[i.id] = i));
    set(index(Object.values(merged)).view);
  },

  refreshSummaries: () => set((s) => index(Object.values(s.items)).view),
}));
