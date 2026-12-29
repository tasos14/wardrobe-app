import type { ListOutfitsQuery, Occasion, OutfitList } from '@wardrobe/shared';
import {
  and,
  arrayContains,
  eq,
  getTableColumns,
  isNull,
  ne,
  not,
  notExists,
  sql,
} from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, outfitItems, outfits } from '../database/schema';
import { createdAtKeyOf, decodeCursor, encodeCursor } from '../items/cursor';
import type { PhotoStore } from '../photos/store';
import { toOutfits } from './outfit';

const suiting = (database: Database, userId: string, occasion: Occasion) =>
  notExists(
    database
      .select({ id: outfitItems.id })
      .from(outfitItems)
      .innerJoin(items, eq(items.id, outfitItems.itemId))
      .where(
        and(
          eq(outfitItems.userId, userId),
          eq(outfitItems.outfitId, outfits.id),
          ne(items.category, 'accessory'),
          not(arrayContains(items.occasions, [occasion])),
        ),
      ),
  );

export const listOutfits = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  { occasion, cursor, limit }: ListOutfitsQuery,
): Promise<OutfitList> => {
  const after = decodeCursor('newest', cursor);
  const found = await database
    .select({ ...getTableColumns(outfits), createdAtKey: createdAtKeyOf(outfits.createdAt) })
    .from(outfits)
    .where(
      and(
        eq(outfits.userId, userId),
        isNull(outfits.deletedAt),
        occasion && suiting(database, userId, occasion),
        after &&
          sql`(${outfits.createdAt}, ${outfits.id}) < (${after.createdAt}::timestamptz, ${after.id}::uuid)`,
      ),
    )
    .orderBy(sql`${outfits.createdAt} desc, ${outfits.id} desc`)
    .limit(limit + 1);
  const page = found.slice(0, limit);
  const last = page.at(-1);

  return {
    outfits: await toOutfits(database, store, page),
    nextCursor:
      last && found.length > page.length
        ? encodeCursor({ sort: 'newest', createdAt: last.createdAtKey, id: last.id })
        : null,
  };
};
