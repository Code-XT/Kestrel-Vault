import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';

/**
 * Copy with auto-clear for secrets: after `clearAfterMs` the clipboard is
 * wiped — but only if it still holds what we put there, so we never clobber
 * something the user copied from another app in the meantime.
 */

let pending: { value: string; timer: ReturnType<typeof setTimeout> } | null = null;

async function clearIfOurs(value: string) {
  try {
    const current = await Clipboard.getStringAsync();
    if (current === value) await Clipboard.setStringAsync('');
  } catch {
    // clipboard unavailable (backgrounded on iOS); nothing to do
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
