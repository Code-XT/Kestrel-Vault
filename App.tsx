import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import RootNavigator from '@/navigation/RootNavigator';
import { ToastHost } from '@/components/ui/Toast';
import { DialogHost } from '@/components/ui/Dialog';
import { useAppLifecycle } from '@/hooks/useAppLifecycle';
import { useSession } from '@/store/sessionStore';
import { configureGoogleSignIn } from '@/services/googleDrive';
import { colors } from '@/theme/theme';

// Google Cloud OAuth client IDs for Drive backup (see README › Google Drive backup).
const GOOGLE_WEB_CLIENT_ID = '79907795990-bvslm7gvfj9q62euiulj72r1c2iqgds2.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID = 'REPLACE_WITH_YOUR_IOS_CLIENT_ID.apps.googleusercontent.com';

export default function App() {
  const status = useSession((s) => s.status);
  const { obscured } = useAppLifecycle();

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
        <StatusBar style="light" />
        {status === 'booting' ? (
          <View style={styles.center}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : (
          <RootNavigator />
        )}
        <DialogHost />
        <ToastHost />
        {/* Privacy shield: what the app switcher snapshot shows. */}
        {obscured && (
          <View style={[StyleSheet.absoluteFill, styles.center, styles.shield]} pointerEvents="none">
            <MaterialCommunityIcons name="shield-lock-outline" size={48} color={colors.accent} />
          </View>
        )}
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  shield: { zIndex: 100 },
});
