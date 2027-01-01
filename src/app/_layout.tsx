import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AppLockGate } from '@/components/AppLockGate';
import { ToastHost } from '@/components/ToastHost';
import { useAuth } from '@/features/auth/useAuth';
import { useOpenCommands } from '@/features/commands/hooks';
import { useProcessingQueue } from '@/features/commands/queue';
import { useLimitAlerts } from '@/features/entries/useLimitAlerts';
import { initNotifications } from '@/features/reminder/notifications';
import { startDebugLogPersistence } from '@/lib/debugLogFile';
import { useReminderRuntime } from '@/features/reminder/useReminderRuntime';
import { useRepeatRuntime } from '@/features/repeats/useRepeatRuntime';
import { startSettingsSync } from '@/features/settings/store';
import { watchStorage } from '@/features/storage/save';
import { loadThemeMode, useThemeMode } from '@/features/settings/themeMode';

SplashScreen.preventAutoHideAsync();
initNotifications();
startDebugLogPersistence();
void loadThemeMode();

export default function RootLayout() {
  const scheme = useColorScheme();
  const { user, initializing } = useAuth();
  const themeLoaded = useThemeMode((s) => s.loaded);
  const starting = initializing || !themeLoaded;

  useEffect(() => {
    if (!starting) SplashScreen.hideAsync();
  }, [starting]);

  // Keep the splash up until Firebase restores the session (so sign-in never flashes) and the
  // saved theme is applied (so the wrong theme never flashes).
  if (starting) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider value={scheme === 'dark' ? DarkTheme : DefaultTheme}>
        {user && <AppRuntime key={user.uid} uid={user.uid} />}
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Protected guard={!!user}>
            <Stack.Screen name="(tabs)" />
            <Stack.Screen name="entry" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="repeats" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="repeat" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="committees" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="committee" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="speech-setup" options={{ presentation: 'modal' }} />
            <Stack.Screen name="debug" options={{ animation: 'slide_from_right' }} />
            <Stack.Screen name="record" options={{ animation: 'none' }} />
          </Stack.Protected>
          <Stack.Protected guard={!user}>
            <Stack.Screen name="sign-in" />
          </Stack.Protected>
        </Stack>
        {user && <ToastHost />}
        {user && <AppLockGate key={user.uid} />}
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

/** Background work while signed in, independent of which screen is open. Renders nothing. */
function AppRuntime({ uid }: { uid: string }) {
  useEffect(() => startSettingsSync(uid), [uid]);
  useEffect(watchStorage, []);
  const open = useOpenCommands(uid);
  useProcessingQueue(uid, open.data);
  useReminderRuntime(uid);
  useRepeatRuntime(uid);
  useLimitAlerts(uid);
  return null;
}
