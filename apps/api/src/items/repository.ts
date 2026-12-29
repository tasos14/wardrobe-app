import type { ItemUpdate, NewItem } from '@wardrobe/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items } from '../database/schema';
import { notFound } from '../errors';
import { toItem } from './item';
import { assertOwnPhotos } from './photos';

const owned = (userId: string, id: string) => and(eq(items.userId, userId), eq(items.id, id));

const inCloset = (userId: string, id: string) => and(owned(userId, id), isNull(items.deletedAt));

const itemOrNotFound = (rows: (typeof items.$inferSelect)[]) => {
  const [row] = rows;
  if (!row) throw notFound();
  return toItem(row);
};

export const findItem = async (database: Database, userId: string, id: string) =>
  itemOrNotFound(await database.select().from(items).where(owned(userId, id)));

export const createItem = async (database: Database, userId: string, item: NewItem) => {
  await assertOwnPhotos(database, userId, item);
  const rows = await database
    .insert(items)
    .values({ ...item, userId })
    .returning();
  return itemOrNotFound(rows);
};

export const updateItem = async (
  database: Database,
  userId: string,
  id: string,
  update: ItemUpdate,
) => {
  const current = itemOrNotFound(await database.select().from(items).where(inCloset(userId, id)));
  if (Object.keys(update).length === 0) return current;
  await assertOwnPhotos(database, userId, update);
  const rows = await database
    .update(items)
    .set({ ...update, updatedAt: sql`now()` })
    .where(inCloset(userId, id))
    .returning();
  return itemOrNotFound(rows);
};

export const deleteItem = async (database: Database, userId: string, id: string) => {
  const rows = await database
    .update(items)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(inCloset(userId, id))
    .returning();
  itemOrNotFound(rows);
};
