import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NewWearLog, WearLog, WearLogUpdate } from '@wardrobe/shared';
import { ApiError, createWearLog, deleteWearLog, listWearLogs, updateWearLog } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import { forgetWornLog, recordWornDay } from '../reminder/schedule';

const listKey = ['wear-logs', 'list'];

const todayKey = ['wear-logs', 'today'];

const affectedByWearing = [['wear-logs'], ['items'], ['outfits'], ['insights']];

type ChangeListener = (id: string, updated: WearLog | null) => void;

const changeListeners = new Set<ChangeListener>();

export const onWearLogChanged = (listener: ChangeListener) => {
  changeListeners.add(listener);
  return () => {
    changeListeners.delete(listener);
  };
};

const announceChange: ChangeListener = (id, updated) => {
  for (const listener of changeListeners) listener(id, updated);
};

export const useWearLogs = () => {
  const accessToken = useAccessToken();

  return useInfiniteQuery({
    queryKey: listKey,
    queryFn: async ({ pageParam }) => listWearLogs(await accessToken(), pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });
};

export const useTodaysSuggestionLogs = (date: string) => {
  const accessToken = useAccessToken();

  return useQuery({
    queryKey: [...todayKey, date],
    queryFn: async () => {
      const { wearLogs } = await listWearLogs(await accessToken(), null);
      return wearLogs.filter(({ wornOn, source }) => wornOn === date && source === 'suggestion');
    },
    retry: false,
  });
};

export const useWearLogChanges = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  const refresh = () => {
    for (const queryKey of affectedByWearing) void client.invalidateQueries({ queryKey });
  };

  const refreshSuggestions = () => void client.invalidateQueries({ queryKey: ['suggestions'] });

  return {
    create: async (wearLog: NewWearLog) => {
      const created = await createWearLog(await accessToken(), wearLog);
      void recordWornDay(created.id, created.wornOn);
      if (created.source === 'suggestion') {
        client.setQueryData<WearLog[]>([...todayKey, created.wornOn], (logs = []) => [
          ...logs,
          created,
        ]);
      }
      refresh();
      if (wearLog.source !== 'suggestion') refreshSuggestions();
      return created;
    },
    update: async (id: string, update: WearLogUpdate) => {
      const updated = await updateWearLog(await accessToken(), id, update);
      void recordWornDay(updated.id, updated.wornOn);
      announceChange(id, updated);
      refresh();
      refreshSuggestions();
    },
    remove: async (id: string) => {
      try {
        await deleteWearLog(await accessToken(), id);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      void forgetWornLog(id);
      client.setQueriesData<WearLog[]>({ queryKey: todayKey }, (logs) =>
        logs?.filter((log) => log.id !== id),
      );
      announceChange(id, null);
      refresh();
      refreshSuggestions();
    },
  };
};
