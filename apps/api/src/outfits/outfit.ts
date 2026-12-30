import { categorySchema, isOutfitIncomplete, type Item, type Outfit } from '@wardrobe/shared';
import { and, eq, getTableColumns, inArray } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, outfitItems, type outfits } from '../database/schema';
import { toItems } from '../items/item';
import type { PhotoStore } from '../photos/store';

type Row = typeof outfits.$inferSelect;

export const byCategoryThenId = (first: Item, second: Item) =>
  categorySchema.options.indexOf(first.category) -
    categorySchema.options.indexOf(second.category) || first.id.localeCompare(second.id);

const toOutfit = (row: Row, pieces: Item[]): Outfit => ({
  id: row.id,
  name: row.name,
  items: pieces.toSorted(byCategoryThenId),
  incomplete: isOutfitIncomplete(pieces),
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  deletedAt: row.deletedAt?.toISOString() ?? null,
});

const linkedItems = async (database: Database, rows: Row[]) => {
  const [first] = rows;
  if (!first) return [];
  return database
    .select({ outfitId: outfitItems.outfitId, item: getTableColumns(items) })
    .from(outfitItems)
    .innerJoin(items, eq(items.id, outfitItems.itemId))
    .where(
      and(
        eq(outfitItems.userId, first.userId),
        eq(items.userId, first.userId),
        inArray(
          outfitItems.outfitId,
          rows.map(({ id }) => id),
        ),
      ),
    );
};

export const toOutfits = async (database: Database, store: PhotoStore, rows: Row[]) => {
  const links = await linkedItems(database, rows);
  const uniqueRows = new Map(links.map(({ item }) => [item.id, item]));
  const found = await toItems(database, store, [...uniqueRows.values()]);
  const itemsById = new Map(found.map((item) => [item.id, item]));
  return rows.map((row) =>
    toOutfit(
      row,
      links
        .filter(({ outfitId }) => outfitId === row.id)
        .map(({ item }) => itemsById.get(item.id)!),
    ),
  );
};
