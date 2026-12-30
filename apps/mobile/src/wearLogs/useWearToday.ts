import type { NewWearLog, WearLog, WearSource } from '@wardrobe/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { ConnectionError } from '../api';
import type { TranslationKey } from '../i18n';
import { today, utcOffsetMinutes } from './days';
import { onWearLogChanged, useWearLogChanges } from './queries';

const millisecondsBetweenDayChecks = 60 * 1000;

interface TodaysLog {
  id: string;
  wornOn: string;
  source: WearSource;
}

type WithoutDay<Log> = Log extends unknown ? Omit<Log, 'wornOn' | 'utcOffsetMinutes'> : never;

export type Worn = WithoutDay<NewWearLog>;

const stillRecords = (updated: WearLog | null, { wornOn, source }: TodaysLog) =>
  updated?.wornOn === wornOn && updated.source === source;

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

export const useWearToday = (worn: Worn) => {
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
        const { id, source } = await create({
          ...worn,
          wornOn,
          utcOffsetMinutes: utcOffsetMinutes(),
        });
        setLogged({ id, wornOn, source });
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
