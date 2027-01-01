import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, useColorScheme, View } from 'react-native';

import { AnimatedSplashOverlay } from '@/components/animated-icon';
import { Colors } from '@/constants/theme';
import { useSessionStore } from '@/lib/session-store';

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const colorScheme = useColorScheme();
  const theme = colorScheme === 'dark' ? 'dark' : 'light';
  const status = useSessionStore((state) => state.status);
  const session = useSessionStore((state) => state.session);
  const init = useSessionStore((state) => state.init);

  useEffect(() => init(), [init]);

  const baseTheme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;
  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      background: Colors[theme].background,
      card: Colors[theme].background,
      text: Colors[theme].text,
      border: Colors[theme].backgroundSelected,
    },
  };

  return (
    <ThemeProvider value={navigationTheme}>
      <AnimatedSplashOverlay />
      {status === 'loading' ? (
        <View style={[styles.loading, { backgroundColor: Colors[theme].background }]}>
          <ActivityIndicator />
        </View>
      ) : (
        // key remonta a pilha ao logar/deslogar; a rota protegida cai em index, que redireciona.
        <Stack
          key={session ? 'in' : 'out'}
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: Colors[theme].background },
          }}>
          <Stack.Screen name="index" />
          <Stack.Protected guard={!!session}>
            <Stack.Screen name="(tabs)" />
          </Stack.Protected>
          <Stack.Protected guard={!session}>
            <Stack.Screen name="(auth)" />
          </Stack.Protected>
        </Stack>
      )}
    </ThemeProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
