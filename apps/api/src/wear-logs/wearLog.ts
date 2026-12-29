import { categorySchema, type Item, type WearLog } from '@wardrobe/shared';
import { and, eq, getTableColumns, inArray } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, wearLogItems, type wearLogs } from '../database/schema';
import { toItems } from '../items/item';
import type { PhotoStore } from '../photos/store';

type Row = typeof wearLogs.$inferSelect;

const byCategoryThenId = (first: Item, second: Item) =>
  categorySchema.options.indexOf(first.category) -
    categorySchema.options.indexOf(second.category) || first.id.localeCompare(second.id);

const toWearLog = (row: Row, pieces: Item[]): WearLog => ({
  id: row.id,
  wornOn: row.wornOn,
  source: row.source,
  outfitId: row.outfitId,
  items: pieces.toSorted(byCategoryThenId),
  createdAt: row.createdAt.toISOString(),
});

const linkedItems = async (database: Database, rows: Row[]) => {
  const [first] = rows;
  if (!first) return [];
  return database
    .select({ wearLogId: wearLogItems.wearLogId, item: getTableColumns(items) })
    .from(wearLogItems)
    .innerJoin(items, eq(items.id, wearLogItems.itemId))
    .where(
      and(
        eq(wearLogItems.userId, first.userId),
        eq(items.userId, first.userId),
        inArray(
          wearLogItems.wearLogId,
          rows.map(({ id }) => id),
        ),
      ),
    );
};

export const toWearLogs = async (database: Database, store: PhotoStore, rows: Row[]) => {
  const links = await linkedItems(database, rows);
  const uniqueRows = new Map(links.map(({ item }) => [item.id, item]));
  const found = await toItems(database, store, [...uniqueRows.values()]);
  const itemsById = new Map(found.map((item) => [item.id, item]));
  return rows.map((row) =>
    toWearLog(
      row,
      links
        .filter(({ wearLogId }) => wearLogId === row.id)
        .map(({ item }) => itemsById.get(item.id)!),
    ),
  );
};
