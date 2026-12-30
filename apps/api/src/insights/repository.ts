import { dateAtOffset } from '@wardrobe/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items } from '../database/schema';
import { toItems } from '../items/item';
import type { PhotoStore } from '../photos/store';
import { calculateInsights } from './calculate';

export const findInsights = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  utcOffsetMinutes: number,
) => {
  const rows = await database
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), isNull(items.deletedAt)));
  return calculateInsights(await toItems(database, store, rows), {
    today: dateAtOffset(new Date(), utcOffsetMinutes),
    utcOffsetMinutes,
  });
};
