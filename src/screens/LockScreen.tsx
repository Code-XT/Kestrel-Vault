import { useEffect } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { methodLabel, unlockPhrase } from '@/services/biometrics';
import { useSession } from '@/store/sessionStore';
import { colors, radii, space, type } from '@/theme/theme';

const UNLOCK_ICON = {
  face: 'face-recognition',
  fingerprint: 'fingerprint',
  biometric: 'fingerprint',
  iris: 'eye-outline',
  passcode: 'dialpad',
  none: 'lock-open-outline',
} as const;

function Mark() {
  return (
    <View style={styles.mark}>
      <MaterialCommunityIcons name="shield-lock-outline" size={34} color={colors.accent} />
    </View>
  );
}

export default function LockScreen() {
  const status = useSession((s) => s.status);
  const caps = useSession((s) => s.caps);
  const error = useSession((s) => s.error);
  const unlock = useSession((s) => s.unlock);
  const createVault = useSession((s) => s.createVault);
  const busy = useSession((s) => s.busy);

  // Prompt straight away when the app is in front — including when it comes
  // back to the front after an auto-lock. Never prompt from the background.
  useEffect(() => {
    const prompt = () => {
      const s = useSession.getState();
      if (AppState.currentState === 'active' && s.status === 'locked' && !s.busy && !s.error) s.unlock();
    };
    prompt();
    // Only after a real trip to the background: the biometric sheet itself
    // flips iOS to 'inactive' and back, which must not re-trigger a prompt
    // after the user cancelled it.
    let wasBackground = false;
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') wasBackground = true;
      else if (next === 'active' && wasBackground) {
        wasBackground = false;
        prompt();
      }
    });
    return () => sub.remove();
  }, []);

  if (status === 'setup') {
    return (
      <SafeAreaView style={styles.container}>
        <Animated.View entering={FadeIn.duration(300)} style={styles.setup}>
          <Mark />
          <Text style={[type.display, styles.center]}>Kestrel Vault</Text>
          <Text style={[type.body, styles.lede]}>
            Your cards, IDs and tickets — encrypted on this phone, unlocked only by you.
          </Text>

          <View style={styles.points}>
            <Point icon="lock" title="Encrypted on device" body="AES-256 with a key held in the phone’s secure hardware. Nothing is readable without it." />
            <Point icon="eye-off" title="Private by default" body="Card numbers and ID numbers stay masked. Tickets and passes stay readable at a glance." />
            <Point icon="cloud-off" title="No account, no server" body="Optional backups are encrypted with your own passphrase before they leave the phone." />
          </View>

          {!caps.secured && (
            <View style={styles.warn}>
              <Feather name="alert-triangle" size={16} color={colors.warning} />
              <Text style={[type.small, { color: colors.warning, flex: 1 }]}>
                This phone has no screen lock, so anyone holding it could open the vault. Set a PIN or biometrics in
                system settings for real protection.
              </Text>
            </View>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </Animated.View>
        <View style={styles.footer}>
          <Button
            label={caps.secured ? 'Create my vault' : 'Continue without screen lock'}
            icon="arrow-right"
            size="lg"
            onPress={createVault}
            loading={busy}
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <Animated.View entering={FadeIn.duration(250)} style={styles.lock}>
        <Mark />
        <Text style={[type.title, styles.center]}>Vault locked</Text>
        <Text style={[type.small, styles.center]}>
          {caps.secured ? unlockPhrase(caps.method) : 'Tap to open'}
        </Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </Animated.View>
      <View style={styles.footer}>
        <Button
          label="Unlock"
          size="lg"
          onPress={unlock}
          loading={busy}
          accessibilityHint="Opens the system authentication prompt"
        />
        <View style={styles.methodRow}>
          <MaterialCommunityIcons name={UNLOCK_ICON[caps.method]} size={16} color={colors.textMute} />
          <Text style={type.caption}>{methodLabel(caps.method)}</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

function Point({ icon, title, body }: { icon: keyof typeof Feather.glyphMap; title: string; body: string }) {
  return (
    <View style={styles.point}>
      <View style={styles.pointIcon}>
        <Feather name={icon} size={16} color={colors.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={type.bodyStrong}>{title}</Text>
        <Text style={[type.small, { lineHeight: 19 }]}>{body}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  setup: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.xxxl, gap: space.md },
  lock: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.sm, paddingHorizontal: space.xl },
  mark: {
    width: 76,
    height: 76,
    borderRadius: radii.xl,
    backgroundColor: colors.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: space.md,
    alignSelf: 'center',
  },
  center: { textAlign: 'center' },
  lede: { textAlign: 'center', color: colors.textDim, lineHeight: 22, marginBottom: space.lg },
  points: { gap: space.lg, marginTop: space.md },
  point: { flexDirection: 'row', gap: space.md },
  pointIcon: {
    width: 34,
    height: 34,
    borderRadius: radii.sm,
    backgroundColor: colors.raised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warn: {
    flexDirection: 'row',
    gap: space.sm,
    backgroundColor: colors.warningSoft,
    padding: space.md,
    borderRadius: radii.md,
    marginTop: space.lg,
  },
  error: { ...type.small, color: colors.danger, textAlign: 'center', marginTop: space.md },
  footer: { padding: space.xl, gap: space.md },
  methodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
});
