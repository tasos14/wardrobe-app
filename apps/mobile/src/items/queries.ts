import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type InfiniteData,
  type QueryClient,
} from '@tanstack/react-query';
import type { Item, ItemFilters, ItemList, NewItem } from '@wardrobe/shared';
import { createItem, deleteItem, getItem, listItems, updateItem, ApiError } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import { insightItem, insightsKey } from '../insights/queries';
import type { ItemChanges } from './draft';
import { savedMatches } from './saved';

const listKey = ['items', 'list'];

const detailKey = (id: string) => ['items', 'detail', id];

const filteredCacheMs = 5 * 60 * 1000;

const listedItem = (client: QueryClient, id: string) => {
  for (const [key, data] of client.getQueriesData<InfiniteData<ItemList>>({ queryKey: listKey })) {
    const item = data?.pages.flatMap((page) => page.items).find((listed) => listed.id === id);
    if (item) return { item, updatedAt: client.getQueryState(key)?.dataUpdatedAt };
  }
  return insightItem(client, id);
};

const removeFromLists = (client: QueryClient, id: string) =>
  client.setQueriesData<InfiniteData<ItemList>>(
    { queryKey: listKey },
    (data) =>
      data && {
        ...data,
        pages: data.pages.map((page) => ({
          ...page,
          items: page.items.filter((item) => item.id !== id),
        })),
      },
  );

export const useItems = (filters: ItemFilters, { orSaved = false } = {}) => {
  const accessToken = useAccessToken();
  const client = useQueryClient();
  const filtered = Object.keys(filters).length > 0;

  const query = useInfiniteQuery({
    queryKey: [...listKey, filters],
    queryFn: async ({ pageParam }) => listItems(await accessToken(), filters, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (page) => page.nextCursor,
    placeholderData: keepPreviousData,
    gcTime: filtered ? filteredCacheMs : Infinity,
    retry: false,
  });

  if (!orSaved || !filtered || !query.isError || query.data) return query;
  const saved = savedMatches(client, [...listKey, {}], filters);
  return saved ? ({ ...query, data: saved, hasNextPage: false } as unknown as typeof query) : query;
};

export const useItem = (id: string) => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  return useQuery({
    queryKey: detailKey(id),
    queryFn: async () => getItem(await accessToken(), id),
    initialData: () => listedItem(client, id)?.item,
    initialDataUpdatedAt: () => listedItem(client, id)?.updatedAt,
    retry: false,
  });
};

export const useItemChanges = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  const refreshList = () => {
    void client.invalidateQueries({ queryKey: listKey });
    void client.invalidateQueries({ queryKey: ['outfits'] });
    void client.invalidateQueries({ queryKey: ['wear-logs'] });
    void client.invalidateQueries({ queryKey: insightsKey });
    void client.invalidateQueries({ queryKey: ['suggestions'] });
  };

  const keep = (item: Item) => {
    client.setQueryData(detailKey(item.id), item);
    refreshList();
    return item;
  };

  return {
    create: async (changes: ItemChanges) =>
      keep(await createItem(await accessToken(), changes as NewItem)),
    update: async (id: string, changes: ItemChanges) =>
      keep(await updateItem(await accessToken(), id, changes)),
    remove: async (id: string) => {
      try {
        await deleteItem(await accessToken(), id);
      } catch (error) {
        if (!(error instanceof ApiError && error.status === 404)) throw error;
      }
      removeFromLists(client, id);
      client.removeQueries({ queryKey: detailKey(id) });
      refreshList();
    },
  };
};
