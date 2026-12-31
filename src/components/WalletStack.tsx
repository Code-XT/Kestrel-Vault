import React, { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type AccessibilityActionEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import * as Haptics from 'expo-haptics';
import type { ItemSummary } from '@/domain/summary';
import type { VaultItem } from '@/domain/types';
import { radii } from '@/theme/theme';
import { CardFace } from './CardFace';
import { CARD_ASPECT } from './FlipCard';
import { usePocketSize } from './Wallet';

const SPRING = { damping: 20, stiffness: 220, mass: 0.7 };
/** Card and strip sizes for a stack standing in a pocket. */
export function useStackMetrics() {
  const { inner: width } = usePocketSize();
  const height = width / CARD_ASPECT;
  // Enough of each card to read its top line.
  const strip = Math.round(height * 0.32);
  return { width, height, strip };
}
/** Hold this long before a card lifts off the stack, so swipes still scroll the list. */
const HOLD_MS = 220;

interface DragShared {
  ty: SharedValue<number>;
  rebase: SharedValue<number>;
  dragIdSV: SharedValue<string | null>;
  lift: SharedValue<number>;
}

interface RowCallbacks {
  onStart: (id: string) => void;
  onMove: (id: string, dy: number) => void;
  onEnd: (id: string, success: boolean) => void;
  onOpen: (id: string) => void;
}

function makeCardGesture(id: string, sv: DragShared, cb: RowCallbacks) {
  const pan = Gesture.Pan()
    // Only a deliberate hold starts a drag; a swipe scrolls as usual.
    .activateAfterLongPress(HOLD_MS)
    .onStart(() => {
      sv.ty.value = 0;
      sv.rebase.value = 0;
      sv.dragIdSV.value = id;
      sv.lift.value = withSpring(1, SPRING);
      scheduleOnRN(cb.onStart, id);
    })
    .onUpdate((e) => {
      sv.ty.value = e.translationY;
      scheduleOnRN(cb.onMove, id, e.translationY);
    })
    .onFinalize((_e, success) => {
      sv.lift.value = withSpring(0, SPRING);
      scheduleOnRN(cb.onEnd, id, success);
    });
  const tap = Gesture.Tap()
    .maxDuration(250)
    .onEnd((_e, ok) => {
      if (ok) scheduleOnRN(cb.onOpen, id);
    });
  return Gesture.Exclusive(pan, tap);
}

/**
 * Cards filed like a wallet: each one shows its top edge (issuer, name,
 * network), the last stands in the pocket front. Drawn faces only: no photos are
 * decrypted for the home screen, and numbers stay masked.
 *
 * Long-press a card to lift it, then drag it up or down to reorder the stack.
 * Holding and releasing without dragging opens the card's actions instead.
 */
export const WalletStack = React.memo(function WalletStack({
  items,
  summaries,
  onOpen,
  onLongPress,
  onReorder,
}: {
  items: VaultItem[];
  summaries: Record<string, ItemSummary>;
  onOpen: (id: string) => void;
  onLongPress: (id: string) => void;
  onReorder: (orderedIds: string[]) => void;
}) {
  const { width, height, strip } = useStackMetrics();
  // In the stack every card lies landscape, whatever its real shape.
  const flat = useMemo(() => items.map((it) => (it.orientation ? { ...it, orientation: undefined } : it)), [items]);

  /** Order while a drag or accessibility move is in flight; null = use props. */
  const [manual, setManual] = useState<string[] | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const ty = useSharedValue(0);
  const rebase = useSharedValue(0);
  const dragIdSV = useSharedValue<string | null>(null);

  const byId = useMemo(() => new Map(flat.map((it) => [it.id, it])), [flat]);
  const displayItems = useMemo(() => {
    if (!manual) return flat;
    const seen = new Set<string>();
    const out: VaultItem[] = [];
    for (const id of manual) {
      const it = byId.get(id);
      if (!it || seen.has(it.id)) continue;
      seen.add(it.id);
      out.push(it);
    }
    // Anything that arrived while the order was being dragged.
    for (const it of flat) if (!seen.has(it.id)) out.push(it);
    return out;
  }, [manual, byId, flat]);

  const orderRef = useRef<string[]>([]);
  orderRef.current = displayItems.map((it) => it.id);

  const dragRef = useRef<{ id: string; base: number; moved: boolean } | null>(null);
  const onOpenRef = useRef(onOpen);
  const onLongPressRef = useRef(onLongPress);
  const onReorderRef = useRef(onReorder);
  onOpenRef.current = onOpen;
  onLongPressRef.current = onLongPress;
  onReorderRef.current = onReorder;

  const openCard = useCallback((id: string) => onOpenRef.current(id), []);
  const longPressCard = useCallback((id: string) => onLongPressRef.current(id), []);

  const startDrag = useCallback((id: string) => {
    dragRef.current = { id, base: 0, moved: false };
    setDragId(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const moveDrag = useCallback(
    (id: string, dy: number) => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      let order = orderRef.current;
      let index = order.indexOf(id);
      if (index < 0) return;
      // Finger offset plus the compensation for slots that jumped on a swap.
      let visual = dy + d.base;
      let changed = false;
      for (;;) {
        if (index > 0 && visual < -strip / 2) {
          const next = [...order];
          [next[index - 1], next[index]] = [next[index], next[index - 1]];
          order = next;
          index -= 1;
          d.base += strip;
          visual += strip;
          changed = true;
        } else if (index < order.length - 1 && visual > strip / 2) {
          const next = [...order];
          [next[index + 1], next[index]] = [next[index], next[index + 1]];
          order = next;
          index += 1;
          d.base -= strip;
          visual -= strip;
          changed = true;
        } else {
          break;
        }
      }
      if (changed) {
        d.moved = true;
        orderRef.current = order;
        setManual(order);
        rebase.value = d.base;
        Haptics.selectionAsync().catch(() => {});
      }
    },
    [strip, rebase],
  );

  const endDrag = useCallback(
    (id: string, success: boolean) => {
      const d = dragRef.current;
      if (!d || d.id !== id) return;
      dragRef.current = null;
      setDragId(null);
      ty.value = withSpring(0, SPRING, (finished) => {
        if (finished && dragIdSV.value === id) {
          dragIdSV.value = null;
          rebase.value = 0;
        }
      });
      rebase.value = withSpring(0, SPRING);
      if (d.moved) {
        // The store updates synchronously, so dropping the local order here
        // hands straight over to the freshly sorted props.
        onReorderRef.current(orderRef.current);
        setManual(null);
      } else if (success) {
        // A long press that didn't turn into a drag opens the actions menu.
        onLongPressRef.current(id);
      }
    },
    [ty, rebase, dragIdSV],
  );

  const moveBy = useCallback((id: string, delta: -1 | 1) => {
    const current = orderRef.current;
    const from = current.indexOf(id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    onReorderRef.current(next);
    Haptics.selectionAsync().catch(() => {});
  }, []);

  const transition = useMemo(() => LinearTransition.springify().damping(24).stiffness(220), []);

  return (
    <View style={[styles.stack, { width }]}>
      {displayItems.map((it, i) => (
        <CardRow
          key={it.id}
          item={it}
          summary={summaries[it.id]}
          index={i}
          count={displayItems.length}
          width={width}
          height={height}
          strip={strip}
          dragging={dragId === it.id}
          transition={transition}
          ty={ty}
          rebase={rebase}
          dragIdSV={dragIdSV}
          onStart={startDrag}
          onMove={moveDrag}
          onEnd={endDrag}
          onOpen={openCard}
          onLongPress={longPressCard}
          onMoveBy={moveBy}
        />
      ))}
    </View>
  );
});

function CardRow({
  item,
  summary,
  index,
  count,
  width,
  height,
  strip,
  dragging,
  transition,
  ty,
  rebase,
  dragIdSV,
  onStart,
  onMove,
  onEnd,
  onOpen,
  onLongPress,
  onMoveBy,
}: {
  item: VaultItem;
  summary: ItemSummary;
  index: number;
  count: number;
  width: number;
  height: number;
  strip: number;
  dragging: boolean;
  transition: LinearTransition;
  ty: SharedValue<number>;
  rebase: SharedValue<number>;
  dragIdSV: SharedValue<string | null>;
  onStart: (id: string) => void;
  onMove: (id: string, dy: number) => void;
  onEnd: (id: string, success: boolean) => void;
  onOpen: (id: string) => void;
  onLongPress: (id: string) => void;
  onMoveBy: (id: string, delta: -1 | 1) => void;
}) {
  const lift = useSharedValue(0);

  const gesture = useMemo(
    () => makeCardGesture(item.id, { ty, rebase, dragIdSV, lift }, { onStart, onMove, onEnd, onOpen }),
    [item.id, ty, rebase, dragIdSV, lift, onStart, onMove, onEnd, onOpen],
  );

  const liftStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: dragIdSV.value === item.id ? ty.value + rebase.value : 0 },
      { scale: 1 + lift.value * 0.03 },
    ],
  }));

  const onAccessibilityAction = (e: AccessibilityActionEvent) => {
    const action = e.nativeEvent.actionName;
    if (action === 'activate') onOpen(item.id);
    else if (action === 'increment') onMoveBy(item.id, 1);
    else if (action === 'decrement') onMoveBy(item.id, -1);
    else if (action === 'more') onLongPress(item.id);
  };

  const actions = [
    { name: 'activate', label: 'Open' },
    { name: 'more', label: 'More actions' },
    ...(count > 1
      ? [
          { name: 'increment', label: 'Move down' },
          { name: 'decrement', label: 'Move up' },
        ]
      : []),
  ];

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`${item.title}. ${summary?.line ?? ''}`}
        accessibilityHint={
          count > 1
            ? 'Opens the card. Long press and drag to reorder, or hold and release for more actions.'
            : 'Opens the card. Long press for more actions.'
        }
        accessibilityActions={actions}
        onAccessibilityAction={onAccessibilityAction}
        onAccessibilityTap={() => onOpen(item.id)}
        // The dragged card follows the finger, so its own layout jumps at once;
        // the other cards slide into their new slots.
        layout={dragging ? undefined : transition}
        style={[styles.slot, index > 0 && { marginTop: strip - height }, dragging && styles.lifted, liftStyle]}
      >
        <CardFace item={item} summary={summary} width={width} filed />
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  stack: { alignSelf: 'center' },
  slot: { alignItems: 'center', borderRadius: radii.lg },
  lifted: { zIndex: 10 },
});
