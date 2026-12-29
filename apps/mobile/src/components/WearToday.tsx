import type { Outfit, WearLog } from '@wardrobe/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { ConnectionError } from '../api';
import { t, type TranslationKey } from '../i18n';
import { spacing } from '../theme';
import { today, utcOffsetMinutes } from '../wearLogs/days';
import { onWearLogChanged, useWearLogChanges } from '../wearLogs/queries';
import { Button } from './Button';
import { Body, ErrorMessage } from './Text';

const millisecondsBetweenDayChecks = 60 * 1000;

interface TodaysLog {
  id: string;
  wornOn: string;
}

const stillRecords = (updated: WearLog | null, { wornOn }: TodaysLog) =>
  updated?.wornOn === wornOn && updated.outfitId !== null;

const useTodaysLog = () => {
  const [logged, setLogged] = useState<TodaysLog | null>(null);

  const forgetEarlierDay = useCallback(
    () => setLogged((current) => (current?.wornOn === today() ? current : null)),
    [],
  );

  useEffect(
    () =>
      onWearLogChanged((id, updated) =>
        setLogged((current) =>
          current?.id === id && !stillRecords(updated, current) ? null : current,
        ),
      ),
    [],
  );

  useFocusEffect(
    useCallback(() => {
      forgetEarlierDay();
      const timer = setInterval(forgetEarlierDay, millisecondsBetweenDayChecks);
      const subscription = AppState.addEventListener('change', forgetEarlierDay);
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [forgetEarlierDay]),
  );

  return { logged, setLogged, forgetEarlierDay };
};

const useWearToday = (outfitId: string) => {
  const { create, remove } = useWearLogChanges();
  const { logged, setLogged, forgetEarlierDay } = useTodaysLog();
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
        const wornOn = today();
        const { id } = await create({
          source: 'outfit',
          outfitId,
          wornOn,
          utcOffsetMinutes: utcOffsetMinutes(),
        });
        setLogged({ id, wornOn });
      },
      (cause) => (cause instanceof ConnectionError ? 'errorSaveOffline' : 'errorSave'),
    );

  const undo = ({ id, wornOn }: TodaysLog) => {
    if (wornOn !== today()) return forgetEarlierDay();
    return attempt(
      () => remove(id),
      () => 'errorUndo',
    );
  };

  return { logged, busy, error, log, undo };
};

export function WearToday({ outfit }: { outfit: Outfit }) {
  const { logged, busy, error, log, undo } = useWearToday(outfit.id);
  const name = outfit.name ?? t('untitledOutfit');

  return (
    <View style={styles.wear}>
      {logged ? (
        <>
          <Body accessibilityLiveRegion="polite">{t('loggedToday')}</Body>
          <Button
            variant="link"
            label={t('undo')}
            accessibilityLabel={t('undoFor', { name })}
            disabled={busy}
            onPress={() => void undo(logged)}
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
