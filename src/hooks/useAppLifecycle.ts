import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';
import { setObscured, usePrivacyShield } from '@/components/ui/PrivacyShield';
import { useSession } from '@/store/sessionStore';
import { useVault } from '@/store/vaultStore';

/** Max time away while a system camera/picker/share sheet is open before we lock anyway. */
const SUSPENDED_GRACE_SECONDS = 120;

/**
 * Auto-lock + privacy.
 *
 * - Records when the app leaves the foreground; on return, locks if the
 *   configured grace period has passed (0 = lock immediately). While we
 *   deliberately hand off to the camera, a picker or a share sheet the grace
 *   period is stretched to SUSPENDED_GRACE_SECONDS, never disabled.
 * - Returns `obscured` while the app is inactive/backgrounded so the root can
 *   draw a privacy shield over the content (what the app switcher shows).
 * - Applies screenshot / screen-recording protection when enabled.
 * - Refreshes relative dates ("Tomorrow") when coming back on a new day.
 */
export function useAppLifecycle() {
  const status = useSession((s) => s.status);
  const blockScreenshots = useSession((s) => s.settings.blockScreenshots);
  const obscured = usePrivacyShield((s) => s.obscured);
  const backgroundedAt = useRef<number | null>(null);
  const lastDay = useRef(new Date().toDateString());

  useEffect(() => {
    const onChange = (next: AppStateStatus) => {
      const session = useSession.getState();
      const suspended = session.autoLockSuspended > 0;

      if (next === 'active') {
        setObscured(false);
        const since = backgroundedAt.current;
        backgroundedAt.current = null;
        if (since != null && session.status === 'unlocked') {
          const elapsed = (Date.now() - since) / 1000;
          // While handed off to the camera / a picker / the share sheet we allow
          // a longer grace period, but never an unlimited one.
          const limit = suspended
            ? Math.max(session.settings.autoLockSeconds, SUSPENDED_GRACE_SECONDS)
            : session.settings.autoLockSeconds;
          if (elapsed >= limit) {
            session.lock();
            return;
          }
        }
        const today = new Date().toDateString();
        if (today !== lastDay.current) {
          lastDay.current = today;
          useVault.getState().refreshSummaries();
        }
        return;
      }

      // inactive (iOS app switcher, control centre) or background
      if (!suspended) setObscured(true);
      if (next === 'background' && backgroundedAt.current == null) {
        backgroundedAt.current = Date.now();
        if (session.settings.autoLockSeconds === 0 && !suspended) session.lock();
      }
    };
    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, []);

  useEffect(() => {
    const key = 'kestrel-vault';
    if (blockScreenshots) {
      ScreenCapture.preventScreenCaptureAsync(key).catch(() => {});
      ScreenCapture.enableAppSwitcherProtectionAsync(0.9).catch(() => {});
    } else {
      ScreenCapture.allowScreenCaptureAsync(key).catch(() => {});
      ScreenCapture.disableAppSwitcherProtectionAsync().catch(() => {});
    }
  }, [blockScreenshots]);

  return { obscured: obscured && status !== 'booting' };
}
