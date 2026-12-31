import React, { useEffect } from 'react';
import { AppState, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Button } from '@/components/ui/Button';
import { methodLabel, unlockPhrase } from '@/services/biometrics';
import { useSession } from '@/store/sessionStore';
import { NOTCH, PocketShape } from '@/components/Wallet';
import { swatch } from '@/theme/palette';
import { font, radii, space } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

const UNLOCK_ICON = {
  face: 'face-recognition',
  fingerprint: 'fingerprint',
  biometric: 'fingerprint',
  iris: 'eye-outline',
  passcode: 'dialpad',
  none: 'lock-open-outline',
} as const;

/**
 * The closed wallet: its lining at the top, blank cards showing over the
 * edge, and the cobalt front filling the rest of the screen. The cards are
 * decoration only; nothing about the vault's contents is known while locked.
 */
function ClosedWallet({ top, children }: { top: number; children: React.ReactNode }) {
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const cards = ['amber', 'ember', 'teal'];
  return (
    <View style={styles.container}>
      <StatusBar style="light" />
      <View
        style={[styles.cards, { top: top - 124 }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {cards.map((c, i) => (
          <Animated.View
            key={c}
            entering={FadeInDown.delay(60 + i * 70)
              .springify()
              .damping(17)
              .withInitialValues({ opacity: 1, transform: [{ translateY: 130 }] })}
            style={[styles.card, { top: i * 38, backgroundColor: swatch(c).base }]}
          />
        ))}
      </View>
      <View style={{ position: 'absolute', left: 0, top }}>
        <PocketShape width={width} height={Math.max(0, height - top) + 80} square />
      </View>
      <View style={[styles.front, { marginTop: top + NOTCH }]}>{children}</View>
    </View>
  );
}

export default function LockScreen() {
  const { colors } = useTheme();
  const styles = useStyles();
  const status = useSession((s) => s.status);
  const caps = useSession((s) => s.caps);
  const error = useSession((s) => s.error);
  const unlock = useSession((s) => s.unlock);
  const createVault = useSession((s) => s.createVault);
  const busy = useSession((s) => s.busy);
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();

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

  const footer = { paddingBottom: insets.bottom + space.xl };

  if (status === 'setup') {
    return (
      <ClosedWallet top={insets.top + Math.max(96, height * 0.15)}>
        <ScrollView contentContainerStyle={styles.setup} showsVerticalScrollIndicator={false}>
          <Text style={styles.display} accessibilityRole="header">
            Everything in your wallet, locked to you
          </Text>
          <View style={styles.points}>
            <Point
              icon="lock"
              title="Encrypted on this phone"
              body="AES-256, with a key held in the phone’s secure hardware."
            />
            <Point
              icon="eye-off"
              title="Private by default"
              body="Card and ID numbers stay masked. Tickets stay readable at a glance."
            />
            <Point
              icon="cloud-off"
              title="No account, no server"
              body="Backups are optional, and encrypted with your own passphrase first."
            />
          </View>
          {!caps.secured && (
            <View style={styles.warn}>
              <Feather name="alert-triangle" size={18} color={swatch('amber').ink} />
              <Text style={styles.warnText}>
                This phone has no screen lock, so anyone holding it could open the vault. Set a PIN or biometrics in
                system settings for real protection.
              </Text>
            </View>
          )}
          {error && <Text style={styles.error}>{error}</Text>}
        </ScrollView>
        <View style={[styles.footer, footer]}>
          <Button
            label={caps.secured ? 'Create my vault' : 'Continue without screen lock'}
            variant="inverse"
            size="lg"
            onPress={createVault}
            loading={busy}
          />
        </View>
      </ClosedWallet>
    );
  }

  return (
    <ClosedWallet top={height * 0.36}>
      <View style={styles.locked}>
        <Text style={styles.display} accessibilityRole="header">
          Kestrel Vault
        </Text>
        <Text style={styles.lede}>{caps.secured ? unlockPhrase(caps.method) : 'Tap to open'}</Text>
        {error && <Text style={styles.error}>{error}</Text>}
      </View>
      <View style={[styles.footer, footer]}>
        <Button
          label="Unlock"
          variant="inverse"
          size="lg"
          onPress={unlock}
          loading={busy}
          accessibilityHint="Opens the system authentication prompt"
        />
        <View style={styles.methodRow}>
          <MaterialCommunityIcons name={UNLOCK_ICON[caps.method]} size={18} color={colors.onAccentDim} />
          <Text style={styles.method}>{methodLabel(caps.method)}</Text>
        </View>
      </View>
    </ClosedWallet>
  );
}

function Point({ icon, title, body }: { icon: keyof typeof Feather.glyphMap; title: string; body: string }) {
  const { colors } = useTheme();
  const styles = useStyles();
  return (
    <View style={styles.point}>
      <Feather name={icon} size={20} color={colors.mint} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Text style={styles.pointTitle}>{title}</Text>
        <Text style={styles.pointBody}>{body}</Text>
      </View>
    </View>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.lining },
    cards: { position: 'absolute', left: space.xl, right: space.xl },
    card: { position: 'absolute', left: 0, right: 0, height: 220, borderRadius: radii.lg },
    front: { flex: 1 },
    display: { color: colors.accentInk, fontFamily: font.heavy, fontSize: 40, lineHeight: 43, letterSpacing: -1.2 },
    lede: { color: colors.onAccentDim, fontFamily: font.medium, fontSize: 18, lineHeight: 24 },
    locked: { flex: 1, paddingHorizontal: space.xl, paddingTop: space.xl, gap: space.sm },
    setup: { paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.lg, gap: space.xl },
    points: { gap: space.lg },
    point: { flexDirection: 'row', gap: space.md },
    pointTitle: { color: colors.accentInk, fontFamily: font.bold, fontSize: 17.5 },
    pointBody: { color: colors.onAccentDim, fontFamily: font.regular, fontSize: 16, lineHeight: 21 },
    warn: {
      flexDirection: 'row',
      gap: space.md,
      backgroundColor: swatch('amber').base,
      padding: space.lg,
      borderRadius: radii.md,
    },
    warnText: { flex: 1, color: swatch('amber').ink, fontFamily: font.medium, fontSize: 15, lineHeight: 20 },
    error: { color: colors.accentInk, fontFamily: font.semibold, fontSize: 16, lineHeight: 21, marginTop: space.sm },
    footer: { paddingHorizontal: space.xl, paddingTop: space.md, gap: space.lg },
    methodRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    method: { color: colors.onAccentDim, fontFamily: font.medium, fontSize: 14.5 },
  }),
);
