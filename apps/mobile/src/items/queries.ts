import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Item, NewItem } from '@wardrobe/shared';
import { createItem, deleteItem, getItem, listItems, updateItem, ApiError } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import type { ItemChanges } from './draft';

const listKey = ['items', 'list'];

const detailKey = (id: string) => ['items', 'detail', id];

export const useItems = () => {
  const accessToken = useAccessToken();

  return useQuery({
    queryKey: listKey,
    queryFn: async () => listItems(await accessToken()),
    retry: false,
  });
};

export const useItem = (id: string) => {
  const accessToken = useAccessToken();

  return useQuery({
    queryKey: detailKey(id),
    queryFn: async () => getItem(await accessToken(), id),
    retry: false,
  });
};

export const useItemChanges = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  const refreshList = () => void client.invalidateQueries({ queryKey: listKey });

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
      client.removeQueries({ queryKey: detailKey(id) });
      refreshList();
    },
  };
};
