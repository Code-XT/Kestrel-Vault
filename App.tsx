import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_500Medium } from '@expo-google-fonts/atkinson-hyperlegible-next/500Medium';
import { AtkinsonHyperlegibleNext_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { AtkinsonHyperlegibleNext_800ExtraBold } from '@expo-google-fonts/atkinson-hyperlegible-next/800ExtraBold';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import RootNavigator from '@/navigation/RootNavigator';
import { ToastHost } from '@/components/ui/Toast';
import { DialogHost } from '@/components/ui/Dialog';
import { PrivacyShield } from '@/components/ui/PrivacyShield';
import { ThemeProvider } from '@/theme/ThemeProvider';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';
import { useSession } from '@/store/sessionStore';
import { configureGoogleSignIn } from '@/services/googleDrive';
import { font } from '@/theme/theme';
import { themed, useTheme } from '@/theme/useTheme';

// Google Cloud OAuth client IDs for Drive backup (see README › Google Drive backup).
const GOOGLE_WEB_CLIENT_ID = '79907795990-bvslm7gvfj9q62euiulj72r1c2iqgds2.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID = 'REPLACE_WITH_YOUR_IOS_CLIENT_ID.apps.googleusercontent.com';

export default function App() {
  return (
    <ThemeProvider>
      <Shell />
    </ThemeProvider>
  );
}

function Shell() {
  const { colors, scheme } = useTheme();
  const styles = useStyles();
  const status = useSession((s) => s.status);
  const { obscured } = useAppLifecycle();
  // Bundled with the app, so this is a disk read. If it ever fails, system type is fine.
  const [fontsLoaded, fontError] = useFonts({
    [font.regular]: AtkinsonHyperlegibleNext_400Regular,
    [font.medium]: AtkinsonHyperlegibleNext_500Medium,
    [font.semibold]: AtkinsonHyperlegibleNext_600SemiBold,
    [font.bold]: AtkinsonHyperlegibleNext_700Bold,
    [font.heavy]: AtkinsonHyperlegibleNext_800ExtraBold,
  });
  const booting = status === 'booting' || !(fontsLoaded || fontError);

  useEffect(() => {
    useSession.getState().bootstrap();
    try {
      configureGoogleSignIn(GOOGLE_WEB_CLIENT_ID, GOOGLE_IOS_CLIENT_ID);
    } catch {
      // Native module missing (e.g. Expo Go): Drive backup is simply unavailable.
    }
  }, []);

  return (
    <GestureHandlerRootView style={styles.root}>
      <SafeAreaProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        {booting ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accentInk} />
          </View>
        ) : (
          <RootNavigator />
        )}
        <DialogHost />
        <ToastHost />
        {/* Privacy shield: what the app switcher snapshot shows. */}
        {obscured && <PrivacyShield />}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const useStyles = themed(({ colors }) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent },
  }),
);
