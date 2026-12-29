import { and, countDistinct, eq, inArray, max } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { wearLogItems, wearLogs } from '../database/schema';

export interface Wear {
  timesWorn: number;
  lastWorn: string | null;
}

export const wearsOf = async (database: Database, rows: { id: string; userId: string }[]) => {
  const [first] = rows;
  if (!first) return new Map<string, Wear>();
  const found = await database
    .select({
      itemId: wearLogItems.itemId,
      timesWorn: countDistinct(wearLogs.wornOn),
      lastWorn: max(wearLogs.wornOn),
    })
    .from(wearLogItems)
    .innerJoin(wearLogs, eq(wearLogs.id, wearLogItems.wearLogId))
    .where(
      and(
        eq(wearLogItems.userId, first.userId),
        inArray(
          wearLogItems.itemId,
          rows.map(({ id }) => id),
        ),
      ),
    )
    .groupBy(wearLogItems.itemId);
  return new Map<string, Wear>(found.map(({ itemId, ...wear }) => [itemId, wear]));
};
