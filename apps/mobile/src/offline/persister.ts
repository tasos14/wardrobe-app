import type { PersistedClient, Persister } from '@tanstack/react-query-persist-client';
import { File, Paths } from 'expo-file-system';
import { occasionFile } from '../suggestions/lastOccasion';

const writeDelayMs = 1000;

const cacheFile = () => new File(Paths.document, 'saved-clothes.json');

export const removeSavedData = () => {
  for (const file of [cacheFile(), occasionFile()]) {
    if (file.exists) file.delete();
  }
};

export const createPersister = () => {
  let latest: PersistedClient;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const write = () => {
    timer = undefined;
    cacheFile().writeSync(JSON.stringify(latest));
  };

  const persister: Persister = {
    persistClient: (client) => {
      latest = client;
      if (!stopped) timer ??= setTimeout(write, writeDelayMs);
    },
    restoreClient: async () => {
      const file = cacheFile();
      if (!file.exists) return undefined;
      const saved = JSON.parse(await file.text()) as PersistedClient;
      return stopped ? undefined : saved;
    },
    removeClient: removeSavedData,
  };

  const stop = () => {
    stopped = true;
    clearTimeout(timer);
  };

  return { persister, stop };
};
