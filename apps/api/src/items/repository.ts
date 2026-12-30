import type { ItemUpdate, NewItem } from '@wardrobe/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items } from '../database/schema';
import { notFound } from '../errors';
import type { PhotoStore } from '../photos/store';
import { toItems } from './item';
import { assertOwnPhotos } from './photos';

const owned = (userId: string, id: string) => and(eq(items.userId, userId), eq(items.id, id));

const inCloset = (userId: string, id: string) => and(owned(userId, id), isNull(items.deletedAt));

const rowOrNotFound = (rows: (typeof items.$inferSelect)[]) => {
  const [row] = rows;
  if (!row) throw notFound();
  return row;
};

const itemFrom = async (
  database: Database,
  store: PhotoStore,
  rows: (typeof items.$inferSelect)[],
) => {
  const [item] = await toItems(database, store, [rowOrNotFound(rows)]);
  return item!;
};

export const findItem = async (database: Database, store: PhotoStore, userId: string, id: string) =>
  itemFrom(database, store, await database.select().from(items).where(owned(userId, id)));

const omittedDetails = {
  cutoutPhotoPath: null,
  brand: null,
  price: null,
  purchaseDate: null,
  notes: null,
};

export const createItem = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  item: NewItem,
) => {
  await assertOwnPhotos(database, userId, item);
  const values = { ...omittedDetails, ...item };
  const rows = await database
    .insert(items)
    .values({ ...values, userId })
    .onConflictDoUpdate({
      target: [items.userId, items.requestId],
      set: { ...values, updatedAt: sql`now()`, deletedAt: null },
    })
    .returning();
  return itemFrom(database, store, rows);
};

export const updateItem = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  id: string,
  update: ItemUpdate,
) => {
  const current = await database.select().from(items).where(inCloset(userId, id));
  rowOrNotFound(current);
  if (Object.keys(update).length === 0) return itemFrom(database, store, current);
  await assertOwnPhotos(database, userId, update);
  const rows = await database
    .update(items)
    .set({ ...update, updatedAt: sql`now()` })
    .where(inCloset(userId, id))
    .returning();
  return itemFrom(database, store, rows);
};

export const deleteItem = async (database: Database, userId: string, id: string) => {
  const rows = await database
    .update(items)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(inCloset(userId, id))
    .returning();
  rowOrNotFound(rows);
};
