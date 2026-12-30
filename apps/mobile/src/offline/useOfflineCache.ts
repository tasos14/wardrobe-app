import type { Query } from '@tanstack/react-query';
import { persistQueryClient } from '@tanstack/react-query-persist-client';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { queryClient } from '../queryClient';
import { forgetReminders } from '../reminder/schedule';
import { today } from '../wearLogs/days';
import { createPersister, removeSavedData } from './persister';

const isWorthSaving = ({ queryKey: [scope, kind, filters], state }: Query) => {
  if (state.data === undefined) return false;
  if (scope === 'outfits' || scope === 'profile' || scope === 'insights') {
    return true;
  }
  if (scope === 'wear-logs') return kind !== 'today' || filters === today();
  if (scope === 'weather') return filters === today();
  if (scope === 'suggestions') return kind === today();
  if (scope !== 'items') return false;
  return kind === 'detail' || Object.keys(filters as object).length === 0;
};

const keepOnPhone = (userId: string) => {
  const { persister, stop } = createPersister();
  const [unsubscribe] = persistQueryClient({
    queryClient,
    persister,
    buster: userId,
    maxAge: Infinity,
    dehydrateOptions: { shouldDehydrateQuery: isWorthSaving },
  });

  return () => {
    unsubscribe();
    stop();
  };
};

const forgetEverything = () => {
  queryClient.clear();
  removeSavedData();
  void forgetReminders();
  void Image.clearMemoryCache();
  void Image.clearDiskCache();
};

export const useOfflineCache = (signedOut: boolean, userId: string | null) => {
  useEffect(() => {
    if (signedOut) forgetEverything();
  }, [signedOut]);

  useEffect(() => {
    if (userId) return keepOnPhone(userId);
  }, [userId]);
};
