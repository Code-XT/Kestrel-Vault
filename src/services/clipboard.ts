import { AppState, Platform } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

/**
 * Copy with auto-clear for secrets: after `clearAfterMs` the clipboard is
 * wiped, but only if it still holds what we put there, so we never clobber
 * something the user copied from another app in the meantime.
 *
 * Android 10+ won't let an app read the clipboard while it's in the
 * background, which is exactly when the timer usually fires (the user copied
 * a number to paste it elsewhere). There an empty read means "can't tell", and
 * we clear anyway: leaving a card number on the clipboard is the worse failure.
 */

let pending: { value: string; timer: ReturnType<typeof setTimeout> } | null = null;

const cannotRead = () => Platform.OS === 'android' && AppState.currentState !== 'active';

async function clearIfOurs(value: string) {
  let current: string | null = null;
  try {
    current = await Clipboard.getStringAsync();
  } catch {
    current = null;
  }
  // A different, readable value means the user copied something else: keep it.
  const ours = current === value || (!current && cannotRead());
  if (!ours) return;
  try {
    await Clipboard.setStringAsync('');
  } catch {
    // clipboard unavailable; nothing more we can do
  }
}

export async function copyText(value: string, opts: { sensitive: boolean; clearAfterMs: number }): Promise<void> {
  if (pending) {
    clearTimeout(pending.timer);
    pending = null;
  }
  await Clipboard.setStringAsync(value);
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  if (opts.sensitive && opts.clearAfterMs > 0) {
    const timer = setTimeout(() => {
      pending = null;
      clearIfOurs(value);
    }, opts.clearAfterMs);
    pending = { value, timer };
  }
}

/** Called on lock: anything secret we copied shouldn't outlive the session. */
export async function flushSensitiveClipboard(): Promise<void> {
  if (!pending) return;
  clearTimeout(pending.timer);
  const { value } = pending;
  pending = null;
  await clearIfOurs(value);
}
