import { QueryClientProvider } from '@tanstack/react-query';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'react-native';
import { AuthProvider, useAuth } from '../auth/AuthProvider';
import { LoadingState } from '../components/LoadingState';
import { t } from '../i18n';
import { ReminderSync } from '../reminder/ReminderSync';
import { queryClient } from '../queryClient';
import { useThemeColors } from '../theme';

const useNavigationTheme = () => {
  const base = useColorScheme() === 'dark' ? DarkTheme : DefaultTheme;
  const colors = useThemeColors();

  return {
    ...base,
    colors: {
      ...base.colors,
      primary: colors.primary,
      background: colors.background,
      card: colors.surface,
      text: colors.text,
      border: colors.border,
    },
  };
};

function SignedInReminders() {
  const { status } = useAuth();
  return status === 'signedIn' ? <ReminderSync /> : null;
}

function Screens() {
  const { status } = useAuth();

  if (status === 'loading') return <LoadingState />;

  return (
    <Stack>
      <Stack.Protected guard={status === 'signedIn'}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="settings" options={{ title: t('settings') }} />
        <Stack.Screen name="delete-account" options={{ title: t('deleteAccount') }} />
        <Stack.Screen name="location" options={{ title: t('location') }} />
        <Stack.Screen name="add-item" options={{ title: t('addItem') }} />
        <Stack.Screen name="items/[id]/index" options={{ title: t('itemDetails') }} />
        <Stack.Screen name="items/[id]/edit" options={{ title: t('editItem') }} />
        <Stack.Screen name="history/index" options={{ title: t('history') }} />
        <Stack.Screen name="history/new" options={{ title: t('logClothes') }} />
        <Stack.Screen name="history/[id]/edit" options={{ title: t('editEntry') }} />
        <Stack.Screen name="outfits/new" options={{ title: t('newOutfit') }} />
        <Stack.Screen name="outfits/[id]/index" options={{ title: t('outfitDetails') }} />
        <Stack.Screen name="outfits/[id]/edit" options={{ title: t('editOutfit') }} />
      </Stack.Protected>
      <Stack.Protected guard={__DEV__ && status === 'signedIn'}>
        <Stack.Screen name="background-removal" options={{ title: t('backgroundRemovalTitle') }} />
      </Stack.Protected>
      <Stack.Protected guard={status === 'signedOut'}>
        <Stack.Screen name="sign-in" options={{ headerShown: false }} />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider value={useNavigationTheme()}>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <Screens />
          <SignedInReminders />
          <StatusBar style="auto" />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
