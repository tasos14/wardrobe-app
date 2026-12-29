import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import type { NewOutfit, Outfit, OutfitList } from '@wardrobe/shared';
import { ApiError, createOutfit, deleteOutfit, getOutfit, listOutfits, updateOutfit } from '../api';
import { useAccessToken } from '../auth/useAccessToken';

const listKey = ['outfits', 'list'];

const detailKey = (id: string) => ['outfits', 'detail', id];

const listed = (client: QueryClient, id: string) =>
  client
    .getQueryData<InfiniteData<OutfitList>>(listKey)
    ?.pages.flatMap((page) => page.outfits)
    .find((outfit) => outfit.id === id);

const removeFromList = (client: QueryClient, id: string) =>
  client.setQueryData<InfiniteData<OutfitList>>(
    listKey,
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          outfits: page.outfits.filter((outfit) => outfit.id !== id),
        })),
      },
  );

export const useOutfits = () => {
  const accessToken = useAccessToken();

  return useInfiniteQuery({
    queryKey: listKey,
    queryFn: async ({ pageParam }) => listOutfits(await accessToken(), pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    retry: false,
  });
};

export const useOutfit = (id: string) => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  return useQuery({
    queryKey: detailKey(id),
    queryFn: async () => getOutfit(await accessToken(), id),
    initialData: () => listed(client, id),
    initialDataUpdatedAt: () => client.getQueryState(listKey)?.dataUpdatedAt,
    retry: false,
  });
};

export const useOutfitChanges = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  const refreshList = () => void client.invalidateQueries({ queryKey: listKey });

  const keep = (outfit: Outfit) => {
    client.setQueryData(detailKey(outfit.id), outfit);
    refreshList();
    return outfit;
  };

  return {
    create: async (outfit: NewOutfit) => keep(await createOutfit(await accessToken(), outfit)),
    update: async (id: string, outfit: NewOutfit) =>
      keep(await updateOutfit(await accessToken(), id, outfit)),
    remove: async (id: string) => {
      try {
        await deleteOutfit(await accessToken(), id);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      removeFromList(client, id);
      client.removeQueries({ queryKey: detailKey(id) });
      refreshList();
    },
  };
};
