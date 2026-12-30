import * as Location from 'expo-location';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { spacing } from '../theme';
import { useSaveLocation } from '../weather/queries';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';

type Problem = { message: TranslationKey; needsSettings?: boolean };

export function DeviceLocationPrompt({ onSaved }: { onSaved?: () => void }) {
  const save = useSaveLocation();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  const allowAndSave = async () => {
    const { granted, canAskAgain } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return { message: 'errorLocationDenied' as const, needsSettings: !canAskAgain };
    await save({ locationMode: 'device' });
    onSaved?.();
    return null;
  };

  const use = () => {
    setBusy(true);
    setProblem(null);
    void allowAndSave()
      .catch((error: unknown) => ({
        message:
          error instanceof ConnectionError ? ('errorSaveOffline' as const) : ('errorSave' as const),
      }))
      .then((found) => {
        setProblem(found);
        setBusy(false);
      });
  };

  return (
    <View style={styles.prompt}>
      <Body>{t('locationExplanation')}</Body>
      <Button label={t('useDeviceLocation')} disabled={busy} onPress={use} />
      {problem && <ErrorMessage message={t(problem.message)} />}
      {problem?.needsSettings && (
        <Button
          variant="link"
          label={t('openSettings')}
          onPress={() => void Linking.openSettings()}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  prompt: { alignSelf: 'stretch', gap: spacing.small },
});
