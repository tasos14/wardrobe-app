import type { ListWearLogsQuery, WearLogList } from '@wardrobe/shared';
import { and, eq, getTableColumns, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { wearLogs } from '../database/schema';
import { createdAtKeyOf, decodeCursor, encodeCursor } from '../items/cursor';
import type { PhotoStore } from '../photos/store';
import { toWearLogs } from './wearLog';

export const listWearLogs = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  { cursor, limit }: ListWearLogsQuery,
): Promise<WearLogList> => {
  const after = decodeCursor('worn', cursor);
  const found = await database
    .select({ ...getTableColumns(wearLogs), createdAtKey: createdAtKeyOf(wearLogs.createdAt) })
    .from(wearLogs)
    .where(
      and(
        eq(wearLogs.userId, userId),
        after &&
          sql`(${wearLogs.wornOn}, ${wearLogs.createdAt}, ${wearLogs.id}) < (${after.wornOn}::date, ${after.createdAt}::timestamptz, ${after.id}::uuid)`,
      ),
    )
    .orderBy(sql`${wearLogs.wornOn} desc, ${wearLogs.createdAt} desc, ${wearLogs.id} desc`)
    .limit(limit + 1);
  const page = found.slice(0, limit);
  const last = page.at(-1);

  return {
    wearLogs: await toWearLogs(database, store, page),
    nextCursor:
      last && found.length > page.length
        ? encodeCursor({
            sort: 'worn',
            wornOn: last.wornOn,
            createdAt: last.createdAtKey,
            id: last.id,
          })
        : null,
  };
};
