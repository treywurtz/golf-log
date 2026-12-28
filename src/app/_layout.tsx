// One import per weight, so only these fonts are in the website (not every weight of each family).
import { Lora_400Regular_Italic } from '@expo-google-fonts/lora/400Regular_Italic';
import { Lora_500Medium } from '@expo-google-fonts/lora/500Medium';
import { Lora_700Bold } from '@expo-google-fonts/lora/700Bold';
import { SourceSans3_400Regular } from '@expo-google-fonts/source-sans-3/400Regular';
import { SourceSans3_600SemiBold } from '@expo-google-fonts/source-sans-3/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useReminderTaps } from '@/lib/reminders';
import { SeasonsProvider } from '@/lib/seasons';
import { StoreProvider, useStore } from '@/lib/store';
import { useColors } from '@/lib/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function Shell() {
  const { ready, session } = useStore();
  const c = useColors();
  const [fontsLoaded] = useFonts({ Lora_700Bold, Lora_500Medium, Lora_400Regular_Italic, SourceSans3_400Regular, SourceSans3_600SemiBold });
  const go = ready && fontsLoaded;
  useReminderTaps(go && !!session);
  useEffect(() => { if (go) SplashScreen.hideAsync().catch(() => {}); }, [go]);
  if (!go) return null;
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="new" options={{ presentation: 'modal' }} />
        <Stack.Screen name="round" options={{ presentation: 'modal' }} />
        <Stack.Screen name="event" options={{ presentation: 'modal' }} />
        <Stack.Screen name="print" options={{ presentation: 'modal' }} />
        <Stack.Screen name="more" options={{ presentation: 'modal' }} />
        <Stack.Screen name="season" options={{ presentation: 'modal' }} />
        <Stack.Screen name="places" options={{ presentation: 'modal' }} />
        <Stack.Screen name="photo" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <SeasonsProvider>
          <Shell />
        </SeasonsProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
