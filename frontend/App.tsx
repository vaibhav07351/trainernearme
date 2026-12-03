import 'react-native-gesture-handler';
import React, { useEffect, useMemo, useState } from 'react';
import { Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { DarkTheme, DefaultTheme, NavigationContainer, type Theme as NavTheme } from '@react-navigation/native';
// Per-weight imports: the package index would bundle all 14 weights.
import { PlusJakartaSans_600SemiBold } from '@expo-google-fonts/plus-jakarta-sans/600SemiBold';
import { PlusJakartaSans_700Bold } from '@expo-google-fonts/plus-jakarta-sans/700Bold';
import { PlusJakartaSans_800ExtraBold } from '@expo-google-fonts/plus-jakarta-sans/800ExtraBold';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaInsetsContext, SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import { toastConfig } from '@/components/ThemedToast';
import { UpdateBanner } from '@/components/UpdateBanner';
import { AppUpdatesProvider, useAppUpdates } from './app/contexts/AppUpdatesContext';
import { AuthProvider } from './app/contexts/AuthContext';
import { ThemeProvider, useTheme } from './app/contexts/ThemeContext';
import { useWantsLightStatusBar } from './app/hooks/useLightStatusBar';
import { RootNavigator } from './app/navigation/RootNavigator';
import { webLinking } from './app/navigation/webLinking';
import { navigationRef, reportRouteChange } from './app/services/currentRoute';
import { loadThemePreference } from './app/services/themePreferenceStore';
import { MaxContentWidth, type ThemePreference } from '@/constants/theme';

/** Longest the native splash waits for the brand font before the app starts on the system font. */
const FONT_TIMEOUT_MS = 3000;

SplashScreen.preventAutoHideAsync().catch((e: unknown) => {
  console.warn('splash screen not held', e instanceof Error ? e.message : String(e));
});

function useBrandFont(): { ready: boolean; loaded: boolean } {
  const [loaded, error] = useFonts({ PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  const [timedOut, setTimedOut] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setTimedOut(true), FONT_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (error) {
      console.warn('brand font not loaded, using system font', error.message);
    }
  }, [error]);

  return { ready: loaded || !!error || timedOut, loaded };
}

/** The saved Light / Dark / System choice; null until read. A failed read resolves to the default. */
function useSavedThemePreference(): ThemePreference | null {
  const [preference, setPreference] = useState<ThemePreference | null>(null);

  useEffect(() => {
    let active = true;
    void loadThemePreference().then((saved) => {
      if (active) {
        setPreference(saved);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  return preference;
}

function ThemedApp(): React.JSX.Element {
  const theme = useTheme();
  const { colors, scheme } = theme;

  const heroOnTop = useWantsLightStatusBar();
  const insets = useSafeAreaInsets();
  const bannerShown = useAppUpdates().notice !== null;
  // With the update bar on top, the screens below no longer touch the status bar.
  const contentInsets = useMemo(() => (bannerShown ? { ...insets, top: 0 } : insets), [bannerShown, insets]);
  const { width } = useWindowDimensions();
  const wide = width > MaxContentWidth;

  const navigationTheme = useMemo<NavTheme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.tint,
        background: colors.bg,
        card: colors.bg,
        text: colors.text,
        border: colors.separator,
        notification: colors.accent,
      },
    };
  }, [colors, scheme]);

  return (
    <>
      {/* Tablets and wide windows: one centred column, so every screen keeps phone proportions. */}
      <View style={[styles.frame, { backgroundColor: colors.bg }]}>
        <View
          style={[
            styles.column,
            wide ? { borderColor: colors.separator, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth } : null,
          ]}
        >
          <UpdateBanner />
          <SafeAreaInsetsContext.Provider value={contentInsets}>
            {/* Web only: native back is handled by the OS, and native deep links are not configured. */}
            <NavigationContainer
              ref={navigationRef}
              onReady={reportRouteChange}
              onStateChange={reportRouteChange}
              theme={navigationTheme}
              linking={Platform.OS === 'web' ? webLinking : undefined}
            >
              <StatusBar style={(heroOnTop && !bannerShown) || scheme === 'dark' ? 'light' : 'dark'} animated />
              <RootNavigator />
            </NavigationContainer>
          </SafeAreaInsetsContext.Provider>
        </View>
      </View>
      {/* Below the status bar / notch on every phone, not at a fixed offset. */}
      <Toast config={toastConfig} position="top" topOffset={insets.top + 12} visibilityTime={4000} />
    </>
  );
}

export default function App(): React.JSX.Element | null {
  const font = useBrandFont();
  const themePreference = useSavedThemePreference();
  const ready = font.ready && themePreference !== null;

  useEffect(() => {
    if (ready) {
      SplashScreen.hideAsync().catch((e: unknown) => {
        console.warn('splash screen not hidden', e instanceof Error ? e.message : String(e));
      });
    }
  }, [ready]);

  if (!ready) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <ThemeProvider brandFont={font.loaded} initialPreference={themePreference}>
        <AuthProvider>
          <AppUpdatesProvider>
            <ThemedApp />
          </AppUpdatesProvider>
        </AuthProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  frame: {
    flex: 1,
  },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    alignSelf: 'center',
  },
});
