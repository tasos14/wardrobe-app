import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { checkServer } from '../api';
import { useAuth } from '../auth/AuthProvider';
import { Button } from '../components/Button';
import { ErrorState } from '../components/ErrorState';
import { LoadingState } from '../components/LoadingState';
import { StateView } from '../components/StateView';
import { Body } from '../components/Text';
import { t } from '../i18n';
import { spacing } from '../theme';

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
  const [signingOut, setSigningOut] = useState(false);

  const signOut = () => {
    setSigningOut(true);
    void auth.signOut({ scope: 'local' });
  };

  return (
    <StateView>
      <View style={styles.status}>
        <ServerStatus />
      </View>
      <Button variant="link" label={t('location')} onPress={() => router.push('/location')} />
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
    </StateView>
  );
}

const styles = StyleSheet.create({
  status: { height: 160, alignSelf: 'stretch', justifyContent: 'center', gap: spacing.small },
});
