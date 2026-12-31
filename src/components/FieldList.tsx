import React, { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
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
import { Feather } from '@expo/vector-icons';
import type { VaultField } from '@/domain/types';
import { radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

/** Vertical gap between rows. The drag maths assumes this exact spacing. */
const GAP = space.md;
const SPRING = { damping: 20, stiffness: 220, mass: 0.7 };
/** Hold this long before a row lifts, so scrolling and taps are unaffected. */
const HOLD_MS = 200;

/**
 * Editable list of fields that can be reordered by long-pressing a row and
 * dragging it. Rows keep their own identity (and any focused input) as they
 * move; the order is handed back to the caller on every swap.
 */
export function FieldList({
  fields,
  onReorder,
  renderRow,
}: {
  fields: VaultField[];
  onReorder: (next: VaultField[]) => void;
  renderRow: (field: VaultField, handle: React.ReactNode) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const [dragId, setDragId] = useState<string | null>(null);
  const ty = useSharedValue(0);
  const rebase = useSharedValue(0);
  const dragIdSV = useSharedValue<string | null>(null);

  /** Row heights, measured from layout, and the field being dragged. */
  const heights = useRef<Record<string, number>>({});
  const drag = useRef<{ id: string; height: number; base: number } | null>(null);
  /** Working copy of the order: swaps land here before the draft re-renders. */
  const order = useRef(fields);
  const onReorderRef = useRef(onReorder);
  onReorderRef.current = onReorder;

  // Keep the working copy in step with the draft (also right after a reorder).
  useLayoutEffect(() => {
    order.current = fields;
  });

  const moveField = useCallback((from: number, to: number) => {
    const current = order.current;
    if (from === to || to < 0 || to >= current.length) return;
    const next = [...current];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    order.current = next;
    onReorderRef.current(next);
  }, []);

  const start = useCallback((id: string) => {
    drag.current = { id, height: heights.current[id] ?? 0, base: 0 };
    setDragId(id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  }, []);

  const move = useCallback(
    (dy: number) => {
      const d = drag.current;
      if (!d) return;
      let index = order.current.findIndex((f) => f.id === d.id);
      if (index < 0) return;
      // Where the row's middle sits on screen, accounting for layout shifts.
      let visual = dy + d.base;
      let swapped = false;
      for (;;) {
        const prev = order.current[index - 1];
        const next = order.current[index + 1];
        if (prev) {
          const h = heights.current[prev.id] ?? 0;
          if (visual < -(d.height / 2 + GAP + h / 2)) {
            moveField(index, index - 1);
            d.base += h + GAP;
            visual += h + GAP;
            index -= 1;
            swapped = true;
            continue;
          }
        }
        if (next) {
          const h = heights.current[next.id] ?? 0;
          if (visual > d.height / 2 + GAP + h / 2) {
            moveField(index, index + 1);
            d.base -= h + GAP;
            visual -= h + GAP;
            index += 1;
            swapped = true;
            continue;
          }
        }
        break;
      }
      if (swapped) {
        // The row's layout jumped; shift it back so it stays under the finger.
        rebase.value = d.base;
        Haptics.selectionAsync().catch(() => {});
      }
    },
    [moveField, rebase],
  );

  const end = useCallback(
    (id: string) => {
      if (!drag.current) return;
      drag.current = null;
      setDragId(null);
      Haptics.selectionAsync().catch(() => {});
      // Settle into whichever slot the row ended up in.
      ty.value = withSpring(0, SPRING, (finished) => {
        if (finished && dragIdSV.value === id) {
          dragIdSV.value = null;
          rebase.value = 0;
        }
      });
      rebase.value = withSpring(0, SPRING);
    },
    [ty, rebase, dragIdSV],
  );

  const setHeight = useCallback((id: string, height: number) => {
    heights.current[id] = height;
  }, []);

  const transition = useMemo(() => LinearTransition.springify().damping(24).stiffness(220), []);
  const canReorder = fields.length > 1;

  return (
    <View style={styles.list}>
      {fields.map((f, index) => (
        <Row
          key={f.id}
          id={f.id}
          dragging={dragId === f.id}
          reorderable={canReorder}
          transition={transition}
          ty={ty}
          rebase={rebase}
          dragIdSV={dragIdSV}
          onHeight={setHeight}
          onStart={start}
          onMove={move}
          onEnd={end}
        >
          {renderRow(
            f,
            <View
              accessible
              accessibilityRole="adjustable"
              accessibilityLabel={`Reorder ${f.label || 'field'}`}
              accessibilityValue={{ text: `${index + 1} of ${fields.length}` }}
              accessibilityActions={[
                { name: 'increment', label: 'Move down' },
                { name: 'decrement', label: 'Move up' },
              ]}
              onAccessibilityAction={(e) => {
                if (e.nativeEvent.actionName === 'increment') moveField(index, index + 1);
                else if (e.nativeEvent.actionName === 'decrement') moveField(index, index - 1);
              }}
              style={[styles.grip, !canReorder && styles.gripIdle]}
            >
              <Feather name="menu" size={15} color={colors.textMute} />
            </View>,
          )}
        </Row>
      ))}
    </View>
  );
}

interface DragShared {
  ty: SharedValue<number>;
  rebase: SharedValue<number>;
  dragIdSV: SharedValue<string | null>;
  lift: SharedValue<number>;
}

interface DragCallbacks {
  onStart: (id: string) => void;
  onMove: (dy: number) => void;
  onEnd: (id: string) => void;
}

/**
 * Gesture for one row. Kept out of the component so mutating the shared
 * values inside its worklets isn't mistaken for mutating props by the linter.
 */
function makeRowGesture(id: string, enabled: boolean, sv: DragShared, cb: DragCallbacks) {
  return (
    Gesture.Pan()
      // Only a deliberate hold starts a drag; a swipe scrolls as usual.
      .activateAfterLongPress(HOLD_MS)
      .enabled(enabled)
      .onStart(() => {
        sv.ty.value = 0;
        sv.rebase.value = 0;
        sv.dragIdSV.value = id;
        sv.lift.value = withSpring(1, SPRING);
        scheduleOnRN(cb.onStart, id);
      })
      .onUpdate((e) => {
        sv.ty.value = e.translationY;
        scheduleOnRN(cb.onMove, e.translationY);
      })
      .onFinalize(() => {
        sv.lift.value = withSpring(0, SPRING);
        scheduleOnRN(cb.onEnd, id);
      })
  );
}

function Row({
  id,
  dragging,
  reorderable,
  transition,
  ty,
  rebase,
  dragIdSV,
  onHeight,
  onStart,
  onMove,
  onEnd,
  children,
}: {
  id: string;
  dragging: boolean;
  reorderable: boolean;
  transition: LinearTransition;
  ty: SharedValue<number>;
  rebase: SharedValue<number>;
  dragIdSV: SharedValue<string | null>;
  onHeight: (id: string, height: number) => void;
  onStart: (id: string) => void;
  onMove: (dy: number) => void;
  onEnd: (id: string) => void;
  children: React.ReactNode;
}) {
  const styles = useStyles();
  const lift = useSharedValue(0);

  const gesture = useMemo(
    () => makeRowGesture(id, reorderable, { ty, rebase, dragIdSV, lift }, { onStart, onMove, onEnd }),
    [id, reorderable, ty, rebase, dragIdSV, lift, onStart, onMove, onEnd],
  );

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: dragIdSV.value === id ? ty.value + rebase.value : 0 }, { scale: 1 + lift.value * 0.02 }],
  }));

  const handleLayout = (e: LayoutChangeEvent) => onHeight(id, e.nativeEvent.layout.height);

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        // The dragged row moves with the finger, so its own layout must jump
        // immediately; the others slide into their new slots.
        layout={dragging ? undefined : transition}
        onLayout={handleLayout}
        style={[styles.row, dragging && styles.rowActive, style]}
      >
        {children}
      </Animated.View>
    </GestureDetector>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    list: { gap: GAP },
    row: { borderRadius: radii.md },
    rowActive: {
      zIndex: 1,
      backgroundColor: colors.bg,
      shadowColor: '#000',
      shadowOpacity: 0.5,
      shadowRadius: 14,
      shadowOffset: { width: 0, height: 6 },
      elevation: 8,
    },
    grip: { width: 24, height: 30, alignItems: 'center', justifyContent: 'center' },
    gripIdle: { opacity: 0.35 },
  }),
);
