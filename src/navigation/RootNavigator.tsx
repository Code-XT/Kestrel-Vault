import { NavigationContainer, DefaultTheme, type Theme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTheme } from '@/theme/useTheme';
import { useSession } from '@/store/sessionStore';
import LockScreen from '@/screens/LockScreen';
import HomeScreen from '@/screens/HomeScreen';
import DetailScreen from '@/screens/DetailScreen';
import EditorScreen from '@/screens/EditorScreen';
import SettingsScreen from '@/screens/SettingsScreen';
import PresentScreen from '@/screens/PresentScreen';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

/**
 * Locked → only the lock screen exists. The unlocked stack is unmounted on
 * lock, so no decrypted screen survives in memory or in the back stack.
 */
export default function RootNavigator() {
  const { colors, scheme } = useTheme();
  const unlocked = useSession((s) => s.status === 'unlocked');

  const theme: Theme = {
    ...DefaultTheme,
    dark: scheme === 'dark',
    colors: {
      ...DefaultTheme.colors,
      background: colors.bg,
      card: colors.bg,
      text: colors.text,
      border: colors.line,
      primary: colors.link,
    },
  };

  return (
    <NavigationContainer theme={theme}>
      {unlocked ? (
        <Stack.Navigator
          screenOptions={{
            headerShown: false,
            animation: 'slide_from_right',
            contentStyle: { backgroundColor: colors.bg },
          }}
        >
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Detail" component={DetailScreen} />
          <Stack.Screen
            name="Editor"
            component={EditorScreen}
            options={{ animation: 'slide_from_bottom', gestureEnabled: false }}
          />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen
            name="Present"
            component={PresentScreen}
            options={{ presentation: 'fullScreenModal', animation: 'fade' }}
          />
        </Stack.Navigator>
      ) : (
        <LockScreen />
      )}
    </NavigationContainer>
  );
}
