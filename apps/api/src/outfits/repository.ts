import type { NewOutfit, OutfitUpdate } from '@wardrobe/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { outfitItems, outfits } from '../database/schema';
import { notFound } from '../errors';
import type { PhotoStore } from '../photos/store';
import { toOutfits } from './outfit';
import { assertValidPieces } from './pieces';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

const owned = (userId: string, id: string) => and(eq(outfits.userId, userId), eq(outfits.id, id));

const kept = (userId: string, id: string) => and(owned(userId, id), isNull(outfits.deletedAt));

const rowOrNotFound = (rows: (typeof outfits.$inferSelect)[]) => {
  const [row] = rows;
  if (!row) throw notFound();
  return row;
};

const outfitFrom = async (
  database: Database,
  store: PhotoStore,
  row: typeof outfits.$inferSelect,
) => {
  const [outfit] = await toOutfits(database, store, [row]);
  return outfit!;
};

const addPieces = (transaction: Transaction, userId: string, outfitId: string, itemIds: string[]) =>
  transaction.insert(outfitItems).values(itemIds.map((itemId) => ({ userId, outfitId, itemId })));

export const findOutfit = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  id: string,
) =>
  outfitFrom(
    database,
    store,
    rowOrNotFound(await database.select().from(outfits).where(owned(userId, id))),
  );

export const createOutfit = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  { name, itemIds }: NewOutfit,
) => {
  const row = await database.transaction(async (transaction) => {
    await assertValidPieces(transaction, userId, itemIds);
    const created = rowOrNotFound(
      await transaction.insert(outfits).values({ userId, name }).returning(),
    );
    await addPieces(transaction, userId, created.id, itemIds);
    return created;
  });
  return outfitFrom(database, store, row);
};

export const updateOutfit = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  id: string,
  { name, itemIds }: OutfitUpdate,
) => {
  const current = rowOrNotFound(await database.select().from(outfits).where(kept(userId, id)));
  if (name === undefined && itemIds === undefined) return outfitFrom(database, store, current);
  const row = await database.transaction(async (transaction) => {
    const changed = rowOrNotFound(
      await transaction
        .update(outfits)
        .set({ name, updatedAt: sql`now()` })
        .where(kept(userId, id))
        .returning(),
    );
    if (itemIds) {
      await assertValidPieces(transaction, userId, itemIds);
      await transaction
        .delete(outfitItems)
        .where(and(eq(outfitItems.userId, userId), eq(outfitItems.outfitId, id)));
      await addPieces(transaction, userId, id, itemIds);
    }
    return changed;
  });
  return outfitFrom(database, store, row);
};

export const deleteOutfit = async (database: Database, userId: string, id: string) => {
  const rows = await database
    .update(outfits)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(kept(userId, id))
    .returning();
  rowOrNotFound(rows);
};
