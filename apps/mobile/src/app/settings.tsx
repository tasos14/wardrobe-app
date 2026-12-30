import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { checkServer } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { CurrencySetting } from '../components/CurrencySetting';
import { DataExport } from '../components/DataExport';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { ReminderSetting } from '../components/ReminderSetting';
import { Body } from '../components/Text';
import { t } from '../i18n';
import { spacing, useThemeColors } from '../theme';

function ServerStatus() {
  const { isSuccess, isError, isFetching, refetch } = useQuery({
    queryKey: ['serverHealth'],
    queryFn: checkServer,
    retry: false,
    networkMode: 'always',
  });

  if (isSuccess) return <Body>{t('serverConnected')}</Body>;
  if (isError && !isFetching)
    return <ErrorState message={t('serverUnavailable')} onRetry={() => void refetch()} />;
  return (
    <>
      <LoadingState />
      <Body>{t('serverChecking')}</Body>
    </>
  );
}

export default function SettingsScreen() {
  const { auth } = useAuth();
  const colors = useThemeColors();
  const [signingOut, setSigningOut] = useState(false);

  const signOut = () => {
    setSigningOut(true);
    void auth.signOut({ scope: 'local' });
  };

  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.status}>
        <ServerStatus />
      </View>
      <CurrencySetting />
      <ReminderSetting />
      <Button variant="link" label={t('location')} onPress={() => router.push('/location')} />
      <DataExport />
      <Button
        variant="link"
        label={t('deleteAccount')}
        onPress={() => router.push('/delete-account')}
      />
      {__DEV__ && (
        <Button
          variant="link"
          label={t('testBackgroundRemoval')}
          onPress={() => router.push('/background-removal')}
        />
      )}
      <Button
        label={t(signingOut ? 'signingOut' : 'signOut')}
        disabled={signingOut}
        onPress={signOut}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.medium,
    padding: spacing.large,
  },
  status: { height: 160, alignSelf: 'stretch', justifyContent: 'center', gap: spacing.small },
});
