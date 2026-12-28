import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { isApiHealthy } from '../api';
import { t, type TranslationKey } from '../i18n';

const useServerStatus = () => {
  const [status, setStatus] = useState<TranslationKey>('serverChecking');

  useEffect(() => {
    void isApiHealthy().then((healthy) =>
      setStatus(healthy ? 'serverConnected' : 'serverUnavailable'),
    );
  }, []);

  return status;
};

export default function HomeScreen() {
  const serverStatus = useServerStatus();

  return (
    <View style={styles.screen}>
      <Text accessibilityRole="header" style={styles.title}>
        {t('homeTitle')}
      </Text>
      <Text>{t('homeDescription')}</Text>
      <Text>{t(serverStatus)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 24,
    backgroundColor: 'white',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
  },
});
