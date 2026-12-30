import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import type { Item, ItemFilters, ItemList } from '@wardrobe/shared';

const matches = ({ q, category, color, warmth, occasion }: ItemFilters, item: Item) =>
  (!category || item.category === category) &&
  (!color || item.color === color) &&
  (!warmth || item.warmth === warmth) &&
  (!occasion || item.occasions.includes(occasion)) &&
  (!q ||
    [item.brand, item.notes].some(
      (text) => text?.toLowerCase().includes(q.toLowerCase()) ?? false,
    ));

export const savedMatches = (
  client: QueryClient,
  allItemsKey: QueryKey,
  filters: ItemFilters,
): InfiniteData<ItemList> | undefined => {
  const saved = client.getQueryData<InfiniteData<ItemList>>(allItemsKey);
  const items = saved?.pages.flatMap((page) => page.items).filter((item) => matches(filters, item));
  if (!items?.length) return undefined;
  return { pages: [{ items, nextCursor: null }], pageParams: [null] };
};
