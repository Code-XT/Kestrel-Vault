import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from '@/store/sessionStore';

/**
 * Reveal state for a masked value or photo. Optionally re-authenticates
 * first (Settings › Ask before revealing) and re-masks after the configured
 * timeout so a value doesn't stay on screen when the phone is set down.
 */
export function useReveal(reason: string) {
  const [revealed, setRevealed] = useState(false);
  const autoHideSeconds = useSession((s) => s.settings.autoHideSeconds);
  const confirmSensitive = useSession((s) => s.confirmSensitive);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => clear, []);

  const hide = useCallback(() => {
    clear();
    setRevealed(false);
  }, []);

  const reveal = useCallback(async () => {
    if (!(await confirmSensitive(reason))) return false;
    setRevealed(true);
    clear();
    if (autoHideSeconds > 0) timer.current = setTimeout(() => setRevealed(false), autoHideSeconds * 1000);
    return true;
  }, [autoHideSeconds, confirmSensitive, reason]);

  const toggle = useCallback(() => (revealed ? (hide(), Promise.resolve(false)) : reveal()), [revealed, hide, reveal]);

  return { revealed, reveal, hide, toggle };
}
