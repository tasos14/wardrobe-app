import type { DataExport as Export } from '@wardrobe/shared';
import { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { createExport } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import { t } from '../i18n';
import { onSupabase } from '../photos/uploadPhoto';
import { spacing } from '../theme';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';
import { useAttempt } from './useAttempt';

export function DataExport() {
  const accessToken = useAccessToken();
  const { busy, error, attempt } = useAttempt();
  const [ready, setReady] = useState<Export | null>(null);

  const prepare = () =>
    void attempt(async () => {
      setReady(null);
      setReady(await createExport(await accessToken()));
    }, 'errorExport');

  const download = (url: string) =>
    void attempt(async () => {
      await Linking.openURL(onSupabase(url));
    }, 'errorOpenExport');

  return (
    <View style={styles.export}>
      <Button
        label={t(busy ? 'preparingExport' : 'exportData')}
        disabled={busy}
        onPress={prepare}
      />
      {error && <ErrorMessage message={t(error)} />}
      {ready && (
        <>
          <Body accessibilityLiveRegion="polite">
            {t('exportReady', { time: new Date(ready.expiresAt).toLocaleString() })}
          </Body>
          <Button variant="link" label={t('downloadExport')} onPress={() => download(ready.url)} />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  export: { alignSelf: 'stretch', gap: spacing.small },
});
