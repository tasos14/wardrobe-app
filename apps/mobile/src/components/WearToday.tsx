import type { Outfit } from '@wardrobe/shared';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { spacing } from '../theme';
import { today, utcOffsetMinutes } from '../wearLogs/days';
import { useWearLogChanges } from '../wearLogs/queries';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';

const useWearToday = (outfitId: string) => {
  const { create, remove } = useWearLogChanges();
  const [loggedId, setLoggedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<TranslationKey | null>(null);

  const attempt = async (
    action: () => Promise<void>,
    failure: (cause: unknown) => TranslationKey,
  ) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(failure(cause));
    }
    setBusy(false);
  };

  const log = () =>
    attempt(
      async () => {
        const created = await create({
          source: 'outfit',
          outfitId,
          wornOn: today(),
          utcOffsetMinutes: utcOffsetMinutes(),
        });
        setLoggedId(created.id);
      },
      (cause) => (cause instanceof ConnectionError ? 'errorSaveOffline' : 'errorSave'),
    );

  const undo = (id: string) =>
    attempt(
      async () => {
        await remove(id);
        setLoggedId(null);
      },
      () => 'errorUndo',
    );

  return { loggedId, busy, error, log, undo };
};

export function WearToday({ outfit }: { outfit: Outfit }) {
  const { loggedId, busy, error, log, undo } = useWearToday(outfit.id);
  const name = outfit.name ?? t('untitledOutfit');

  return (
    <View style={styles.wear}>
      {loggedId ? (
        <>
          <Body accessibilityLiveRegion="polite">{t('loggedToday')}</Body>
          <Button
            variant="link"
            label={t('undo')}
            accessibilityLabel={t('undoFor', { name })}
            disabled={busy}
            onPress={() => void undo(loggedId)}
          />
        </>
      ) : (
        <Button
          label={t('wearToday')}
          accessibilityLabel={t('wearTodayFor', { name })}
          disabled={busy}
          onPress={() => void log()}
        />
      )}
      {error && <ErrorMessage message={t(error)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  wear: { gap: spacing.small },
});
