import { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import { create } from 'zustand';
import { Tap } from '@/components/ui/Tap';
import { useSession } from '@/store/sessionStore';
import { PrivacyShield } from './PrivacyShield';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

/**
 * App-styled replacements for Alert.alert and long-press action menus.
 *
 * One host, one Modal: a menu item that opens a confirmation swaps the
 * content in place instead of stacking a second native window (which races on
 * iOS and flickers on Android).
 */

type Icon = keyof typeof Feather.glyphMap;

export interface DialogAction {
  label: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
}

export interface MenuItem {
  label: string;
  icon: Icon;
  destructive?: boolean;
  onPress: () => void;
}

type Entry =
  | {
      kind: 'dialog';
      id: number;
      title: string;
      message?: string;
      icon?: Icon;
      tone?: 'danger' | 'accent';
      actions: DialogAction[];
    }
  | { kind: 'menu'; id: number; title?: string; subtitle?: string; items: MenuItem[] };

type EntryInput = Entry extends infer E ? (E extends Entry ? Omit<E, 'id'> : never) : never;

interface DialogState {
  current: Entry | null;
  queue: Entry[];
  seq: number;
  push: (e: EntryInput) => void;
  close: () => void;
  cancelAll: () => void;
}

/** The action that back / tap-outside / lock maps to, so promise-based callers always settle. */
const cancelActionOf = (e: Entry) =>
  e.kind === 'dialog'
    ? (e.actions.find((a) => a.style === 'cancel') ?? (e.actions.length === 1 ? e.actions[0] : undefined))
    : undefined;

const useDialogs = create<DialogState>((set) => ({
  current: null,
  queue: [],
  seq: 0,
  push: (e) => {
    // Nothing is shown over the lock screen or carried into the next session:
    // a dialog asked for while locked (e.g. an error from work the lock
    // interrupted) settles as cancelled right away.
    if (useSession.getState().status !== 'unlocked') {
      cancelActionOf({ ...e, id: 0 } as Entry)?.onPress?.();
      return;
    }
    set((s) => {
      const entry = { ...e, id: s.seq + 1 } as Entry;
      return s.current ? { queue: [...s.queue, entry], seq: s.seq + 1 } : { current: entry, seq: s.seq + 1 };
    });
  },
  close: () => set((s) => ({ current: s.queue[0] ?? null, queue: s.queue.slice(1) })),
  cancelAll: () =>
    set((s) => {
      [s.current, ...s.queue].forEach((e) => e && cancelActionOf(e)?.onPress?.());
      return { current: null, queue: [] };
    }),
}));

/** General dialog. Close happens before the action runs, so an action may open another dialog. */
export function showDialog(d: Omit<Extract<Entry, { kind: 'dialog' }>, 'id' | 'kind'>) {
  useDialogs.getState().push({ kind: 'dialog', ...d });
}

/** Message with a single OK. */
export function notify(title: string, message?: string, icon: Icon = 'info') {
  return new Promise<void>((resolve) =>
    showDialog({ title, message, icon, actions: [{ label: 'OK', onPress: resolve }] }),
  );
}

/** Resolves true when the confirm button is pressed; false on cancel, back button or tapping outside. */
export function confirm(opts: {
  title: string;
  message?: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  icon?: Icon;
}) {
  return new Promise<boolean>((resolve) =>
    showDialog({
      title: opts.title,
      message: opts.message,
      icon: opts.icon ?? (opts.destructive ? 'alert-triangle' : undefined),
      tone: opts.destructive ? 'danger' : 'accent',
      actions: [
        { label: opts.cancelLabel ?? 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { label: opts.confirmLabel, style: opts.destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
    }),
  );
}

/** Bottom action menu, e.g. for long-press on a list row. */
export function showMenu(m: { title?: string; subtitle?: string; items: MenuItem[] }) {
  useDialogs.getState().push({ kind: 'menu', ...m });
}

/** Mount once near the root, after the navigator. */
export function DialogHost() {
  const { colors, shadow, type } = useTheme();
  const styles = useStyles();
  const current = useDialogs((s) => s.current);
  const close = useDialogs((s) => s.close);
  const unlocked = useSession((s) => s.status === 'unlocked');
  const insets = useSafeAreaInsets();

  // A dialog must never outlive the vault session: locking cancels it (and
  // anything queued), so e.g. a pending “Delete?” can't be confirmed over the lock screen.
  useEffect(() => {
    if (!unlocked) useDialogs.getState().cancelAll();
  }, [unlocked]);

  const run = (fn?: () => void) => {
    close();
    fn?.();
  };
  /** Back button / tap outside = the cancel action, so promise-based callers always settle. */
  const dismiss = () => run(current ? cancelActionOf(current)?.onPress : undefined);

  return (
    <Modal
      visible={!!current && unlocked}
      transparent
      animationType="fade"
      onRequestClose={dismiss}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <Pressable style={styles.scrim} onPress={dismiss} accessibilityLabel="Dismiss" />
      {current?.kind === 'dialog' && (
        <View style={styles.center} pointerEvents="box-none">
          <Animated.View
            key={current.id}
            entering={ZoomIn.duration(170).withInitialValues({ transform: [{ scale: 0.94 }] })}
            style={[styles.dialog, shadow.float]}
            accessibilityViewIsModal
          >
            {current.icon && (
              <View
                style={[
                  styles.iconWrap,
                  { backgroundColor: current.tone === 'danger' ? colors.dangerSoft : colors.accentSoft },
                ]}
              >
                <Feather
                  name={current.icon}
                  size={20}
                  color={current.tone === 'danger' ? colors.danger : colors.link}
                />
              </View>
            )}
            <Text style={[type.title, styles.dialogTitle]} accessibilityRole="header">
              {current.title}
            </Text>
            {!!current.message && <Text style={styles.message}>{current.message}</Text>}
            <View style={[styles.actions, current.actions.length > 2 && styles.actionsStacked]}>
              {current.actions.map((a) => (
                <Tap
                  key={a.label}
                  onPress={() => run(a.onPress)}
                  haptic={a.style === 'destructive'}
                  accessibilityRole="button"
                  style={[
                    styles.action,
                    current.actions.length <= 2 && styles.actionFlex,
                    a.style === 'cancel'
                      ? styles.actionCancel
                      : a.style === 'destructive'
                        ? styles.actionDanger
                        : styles.actionPrimary,
                  ]}
                >
                  <Text
                    style={[
                      styles.actionText,
                      a.style === 'cancel' && { color: colors.text },
                      a.style === 'destructive' && { color: '#fff' },
                    ]}
                  >
                    {a.label}
                  </Text>
                </Tap>
              ))}
            </View>
          </Animated.View>
        </View>
      )}
      {current?.kind === 'menu' && (
        <View style={styles.bottom} pointerEvents="box-none">
          <Animated.View
            key={current.id}
            entering={FadeInDown.duration(200)}
            style={[styles.menu, { paddingBottom: insets.bottom + space.md }]}
            accessibilityViewIsModal
          >
            <View style={styles.grabber} />
            {(current.title || current.subtitle) && (
              <Animated.View entering={FadeIn.delay(40)} style={styles.menuHead}>
                {current.title && (
                  <Text style={type.heading} numberOfLines={1}>
                    {current.title}
                  </Text>
                )}
                {current.subtitle && (
                  <Text style={type.small} numberOfLines={1}>
                    {current.subtitle}
                  </Text>
                )}
              </Animated.View>
            )}
            <View style={styles.menuItems}>
              {current.items.map((it) => (
                <Tap key={it.label} onPress={() => run(it.onPress)} style={styles.menuItem} accessibilityRole="button">
                  <View style={[styles.menuIcon, it.destructive && { backgroundColor: colors.dangerSoft }]}>
                    <Feather name={it.icon} size={17} color={it.destructive ? colors.danger : colors.text} />
                  </View>
                  <Text style={[styles.menuLabel, it.destructive && { color: colors.danger }]}>{it.label}</Text>
                </Tap>
              ))}
            </View>
            <Tap onPress={dismiss} style={styles.menuCancel} accessibilityRole="button">
              <Text style={styles.menuCancelText}>Cancel</Text>
            </Tap>
          </Animated.View>
        </View>
      )}
      <PrivacyShield />
    </Modal>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xl },
    bottom: { flex: 1, justifyContent: 'flex-end' },
    dialog: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: colors.surface,
      borderRadius: radii.xl,
      padding: space.xl,
      gap: space.sm,
    },
    iconWrap: {
      width: 42,
      height: 42,
      borderRadius: 21,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: space.xs,
    },
    dialogTitle: { fontSize: 22, lineHeight: 27 },
    message: { color: colors.textDim, fontFamily: font.regular, fontSize: 16, lineHeight: 22 },
    actions: { flexDirection: 'row', gap: space.sm, marginTop: space.md },
    actionsStacked: { flexDirection: 'column-reverse' },
    action: {
      minHeight: 46,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: space.lg,
    },
    actionFlex: { flex: 1 },
    actionPrimary: { backgroundColor: colors.accent },
    actionCancel: { backgroundColor: colors.raised },
    actionDanger: { backgroundColor: colors.dangerFill },
    actionText: { color: colors.accentInk, fontSize: 15, fontFamily: font.bold },
    menu: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radii.xl,
      borderTopRightRadius: radii.xl,
      paddingHorizontal: space.lg,
      paddingTop: space.sm,
    },
    grabber: {
      alignSelf: 'center',
      width: 38,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.lineStrong,
      marginBottom: space.md,
    },
    menuHead: { paddingHorizontal: space.sm, paddingBottom: space.md, gap: 2 },
    menuItems: {
      backgroundColor: colors.sunken,
      borderRadius: radii.lg,
      overflow: 'hidden',
    },
    menuItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: space.md,
      paddingHorizontal: space.md,
      minHeight: 54,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.line,
    },
    menuIcon: {
      width: 32,
      height: 32,
      borderRadius: radii.sm,
      backgroundColor: colors.raised,
      alignItems: 'center',
      justifyContent: 'center',
    },
    menuLabel: { color: colors.text, fontSize: 15.5, fontFamily: font.semibold },
    menuCancel: {
      marginTop: space.sm,
      minHeight: 50,
      borderRadius: radii.pill,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.raised,
    },
    menuCancelText: { color: colors.textDim, fontSize: 15.5, fontFamily: font.semibold },
  }),
);
