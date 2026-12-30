import {
  dateAtOffset,
  isOutfitIncomplete,
  type NewWearLog,
  type WearLogUpdate,
} from '@wardrobe/shared';
import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, outfitItems, outfits, wearLogItems, wearLogs } from '../database/schema';
import { forgetWorn, recordFeedback } from '../suggestions/feedback';
import { notFound, validationFailed } from '../errors';
import { assertInCloset } from '../items/closet';
import type { PhotoStore } from '../photos/store';
import { toWearLogs } from './wearLog';

type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

type Row = typeof wearLogs.$inferSelect;

const owned = (userId: string, id: string) => and(eq(wearLogs.userId, userId), eq(wearLogs.id, id));

const rowOrNotFound = (rows: Row[]) => {
  const [row] = rows;
  if (!row) throw notFound();
  return row;
};

const wearLogFrom = async (database: Database, store: PhotoStore, row: Row) => {
  const [wearLog] = await toWearLogs(database, store, [row]);
  return wearLog!;
};

const assertNotFuture = (wornOn: string, utcOffsetMinutes: number) => {
  if (wornOn > dateAtOffset(new Date(), utcOffsetMinutes)) {
    throw validationFailed({ wornOn: 'Choose today or an earlier date' });
  }
};

const wearableItemsOf = async (transaction: Transaction, userId: string, outfitId: string) => {
  const [outfit] = await transaction
    .select({ id: outfits.id })
    .from(outfits)
    .where(and(eq(outfits.userId, userId), eq(outfits.id, outfitId), isNull(outfits.deletedAt)));
  if (!outfit) throw validationFailed({ outfitId: 'Unknown outfit' });
  const pieces = await transaction
    .select({ id: items.id, category: items.category, deletedAt: items.deletedAt })
    .from(outfitItems)
    .innerJoin(items, eq(items.id, outfitItems.itemId))
    .where(and(eq(outfitItems.userId, userId), eq(outfitItems.outfitId, outfitId)));
  const dated = pieces.map((piece) => ({
    ...piece,
    deletedAt: piece.deletedAt?.toISOString() ?? null,
  }));
  if (isOutfitIncomplete(dated)) {
    throw validationFailed({ outfitId: 'Replace the missing pieces first' });
  }
  return pieces.map(({ id }) => id);
};

const chosenItemsOf = async (transaction: Transaction, userId: string, wearLog: NewWearLog) => {
  if (wearLog.source === 'outfit') {
    return wearableItemsOf(transaction, userId, wearLog.outfitId);
  }
  await assertInCloset(transaction, userId, wearLog.itemIds);
  return wearLog.itemIds;
};

const addItems = (transaction: Transaction, userId: string, wearLogId: string, itemIds: string[]) =>
  transaction.insert(wearLogItems).values(itemIds.map((itemId) => ({ userId, wearLogId, itemId })));

export const createWearLog = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  wearLog: NewWearLog,
) => {
  assertNotFuture(wearLog.wornOn, wearLog.utcOffsetMinutes);
  const row = await database.transaction(async (transaction) => {
    const itemIds = await chosenItemsOf(transaction, userId, wearLog);
    const created = rowOrNotFound(
      await transaction
        .insert(wearLogs)
        .values({
          userId,
          wornOn: wearLog.wornOn,
          source: wearLog.source,
          outfitId: wearLog.source === 'outfit' ? wearLog.outfitId : null,
        })
        .returning(),
    );
    await addItems(transaction, userId, created.id, itemIds);
    if (wearLog.source === 'suggestion') {
      const { occasion } = wearLog;
      await recordFeedback(transaction, userId, { itemIds, occasion, action: 'worn' });
    }
    return created;
  });
  return wearLogFrom(database, store, row);
};

const replaceItems = async (
  transaction: Transaction,
  userId: string,
  wearLogId: string,
  itemIds: string[],
) => {
  const ofThisLog = and(eq(wearLogItems.userId, userId), eq(wearLogItems.wearLogId, wearLogId));
  const worn = await transaction
    .select({ itemId: wearLogItems.itemId })
    .from(wearLogItems)
    .where(ofThisLog);
  const before = new Set(worn.map(({ itemId }) => itemId));
  const added = itemIds.filter((id) => !before.has(id));
  if (added.length === 0 && itemIds.length === before.size) return false;
  await assertInCloset(transaction, userId, added);
  await transaction.delete(wearLogItems).where(ofThisLog);
  await addItems(transaction, userId, wearLogId, itemIds);
  return true;
};

export const updateWearLog = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  id: string,
  { wornOn, itemIds, utcOffsetMinutes }: WearLogUpdate,
) => {
  const row = await database.transaction(async (transaction) => {
    const current = rowOrNotFound(
      await transaction.select().from(wearLogs).where(owned(userId, id)).for('update'),
    );
    if (wornOn !== undefined) assertNotFuture(wornOn, utcOffsetMinutes!);
    const itemsChanged = itemIds ? await replaceItems(transaction, userId, id, itemIds) : false;
    if (wornOn === undefined && !itemsChanged) return current;
    if (itemsChanged) await forgetWorn(transaction, userId, id);
    return rowOrNotFound(
      await transaction
        .update(wearLogs)
        .set({ wornOn, ...(itemsChanged && { source: 'manual', outfitId: null }) })
        .where(owned(userId, id))
        .returning(),
    );
  });
  return wearLogFrom(database, store, row);
};

export const deleteWearLog = async (database: Database, userId: string, id: string) => {
  await database.transaction(async (transaction) => {
    await forgetWorn(transaction, userId, id);
    rowOrNotFound(await transaction.delete(wearLogs).where(owned(userId, id)).returning());
  });
};
