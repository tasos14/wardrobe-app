import type { ItemList, ListItemsQuery } from '@wardrobe/shared';
import { and, arrayContains, eq, getTableColumns, ilike, isNull, max, or, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, wearLogItems, wearLogs } from '../database/schema';
import { decodeCursor, encodeCursor } from './cursor';
import type { PhotoStore } from '../photos/store';
import { toItems } from './item';

const createdAtKey = sql<string>`to_char(${items.createdAt} at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"')`;

const containing = (search: string) => `%${search.replace(/[\\%_]/g, '\\$&')}%`;

const matching = (userId: string, { q, category, color, warmth, occasion }: ListItemsQuery) =>
  and(
    eq(items.userId, userId),
    isNull(items.deletedAt),
    q ? or(ilike(items.brand, containing(q)), ilike(items.notes, containing(q))) : undefined,
    category && eq(items.category, category),
    color && eq(items.color, color),
    warmth && eq(items.warmth, warmth),
    occasion && arrayContains(items.occasions, [occasion]),
  );

const newest = async (database: Database, userId: string, query: ListItemsQuery) => {
  const after = decodeCursor('newest', query.cursor);
  const rows = await database
    .select({ ...getTableColumns(items), createdAtKey })
    .from(items)
    .where(
      and(
        matching(userId, query),
        after &&
          sql`(${items.createdAt}, ${items.id}) < (${after.createdAt}::timestamptz, ${after.id}::uuid)`,
      ),
    )
    .orderBy(sql`${items.createdAt} desc, ${items.id} desc`)
    .limit(query.limit + 1);

  return rows.map((row) => ({
    row,
    cursor: { sort: 'newest' as const, createdAt: row.createdAtKey, id: row.id },
  }));
};

const lastWearByItem = (database: Database, userId: string) =>
  database
    .select({ itemId: wearLogItems.itemId, wornOn: max(wearLogs.wornOn).as('last_worn_on') })
    .from(wearLogItems)
    .innerJoin(wearLogs, eq(wearLogs.id, wearLogItems.wearLogId))
    .where(eq(wearLogItems.userId, userId))
    .groupBy(wearLogItems.itemId)
    .as('last_wears');

const leastRecentlyWorn = async (database: Database, userId: string, query: ListItemsQuery) => {
  const after = decodeCursor('least_recently_worn', query.cursor);
  const wears = lastWearByItem(database, userId);
  const lastWorn = sql`coalesce(${wears.wornOn}, '-infinity'::date)`;
  const rows = await database
    .select({
      ...getTableColumns(items),
      createdAtKey,
      lastWornKey: sql<string>`${lastWorn}::text`,
    })
    .from(items)
    .leftJoin(wears, eq(wears.itemId, items.id))
    .where(
      and(
        matching(userId, query),
        after &&
          sql`(${lastWorn}, ${items.createdAt}, ${items.id}) > (${after.lastWorn}::date, ${after.createdAt}::timestamptz, ${after.id}::uuid)`,
      ),
    )
    .orderBy(lastWorn, items.createdAt, items.id)
    .limit(query.limit + 1);

  return rows.map((row) => ({
    row,
    cursor: {
      sort: 'least_recently_worn' as const,
      lastWorn: row.lastWornKey,
      createdAt: row.createdAtKey,
      id: row.id,
    },
  }));
};

const sorts = { newest, least_recently_worn: leastRecentlyWorn };

export const listItems = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  query: ListItemsQuery,
): Promise<ItemList> => {
  const found = await sorts[query.sort](database, userId, query);
  const page = found.slice(0, query.limit);

  return {
    items: await toItems(
      database,
      store,
      page.map(({ row }) => row),
    ),
    nextCursor: found.length > page.length ? encodeCursor(page.at(-1)!.cursor) : null,
  };
};
