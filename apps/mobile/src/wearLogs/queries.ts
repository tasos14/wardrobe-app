import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import type { NewWearLog, WearLogUpdate } from '@wardrobe/shared';
import { ApiError, createWearLog, deleteWearLog, listWearLogs, updateWearLog } from '../api';
import { useAccessToken } from '../auth/useAccessToken';

const listKey = ['wear-logs', 'list'];

const affectedByWearing = [['wear-logs'], ['items'], ['outfits']];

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

export const useWearLogChanges = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  const refresh = () => {
    for (const queryKey of affectedByWearing) void client.invalidateQueries({ queryKey });
  };

  return {
    create: async (wearLog: NewWearLog) => {
      const created = await createWearLog(await accessToken(), wearLog);
      refresh();
      return created;
    },
    update: async (id: string, update: WearLogUpdate) => {
      await updateWearLog(await accessToken(), id, update);
      refresh();
    },
    remove: async (id: string) => {
      try {
        await deleteWearLog(await accessToken(), id);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      refresh();
    },
  };
};
