import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items } from '../database/schema';
import { validationFailed } from '../errors';

export const assertInCloset = async (
  database: Pick<Database, 'select'>,
  userId: string,
  itemIds: string[],
) => {
  if (itemIds.length === 0) return;
  const found = await database
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.userId, userId), inArray(items.id, itemIds), isNull(items.deletedAt)));
  if (found.length !== itemIds.length) throw validationFailed({ itemIds: 'Unknown item' });
};
