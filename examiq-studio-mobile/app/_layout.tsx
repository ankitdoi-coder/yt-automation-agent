import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { Providers } from '@/providers/Providers';
import { ThemeProvider, useTheme } from '@/hooks/useTheme';
import { serverClient } from '@/services/api/serverClient';
import { secureStorage } from '@/services/storage';
import { ONBOARDING_DONE_KEY } from '@/app/onboarding';

SplashScreen.preventAutoHideAsync().catch(() => {});

function AuthGuardedStack() {
  const router = useRouter();
  const segments = useSegments();
  const { colorScheme, colors } = useTheme();
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    let active = true;
    serverClient.getAuthSession().then(async (session) => {
      if (!active) return;
      const inAuthArea = segments[0] === 'login' || segments[0] === '(auth)';
      const inOnboarding = segments[0] === 'onboarding';
      if (!session && !inAuthArea) {
        router.replace('/login');
      } else if (session && inAuthArea) {
        const done = await secureStorage.getCredential(ONBOARDING_DONE_KEY);
        router.replace(done ? '/(tabs)' : '/onboarding');
      } else if (session && !inAuthArea && !inOnboarding) {
        // already inside app, do nothing
      }
      setChecked(true);
    });
    return () => { active = false; };
  }, [segments, router]);

  if (!checked) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="login" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="celebration" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="plans" />
        <Stack.Screen name="buy-plans" />
        <Stack.Screen name="create-mode" />
        <Stack.Screen name="semi/[projectId]" />
        <Stack.Screen name="semi/preview/[projectId]" />
        <Stack.Screen name="builder/topic" />
        <Stack.Screen name="builder/mode" />
        <Stack.Screen name="builder/theme" />
        <Stack.Screen name="builder/review" />
        <Stack.Screen name="builder/script" />
        <Stack.Screen name="builder/preview" />
        <Stack.Screen name="builder/render" />
        <Stack.Screen name="builder/qa" />
        <Stack.Screen name="builder/publish" />
        <Stack.Screen name="settings/credentials" />
        <Stack.Screen name="+not-found" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  useEffect(() => {
    if (fontsLoaded) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <Providers>
      <ThemeProvider>
        <AuthGuardedStack />
      </ThemeProvider>
    </Providers>
  );
}
