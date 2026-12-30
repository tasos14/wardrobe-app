import type { Occasion } from '@wardrobe/shared';
import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { suggestionFeedback, wearLogs } from '../database/schema';
import type { PastFeedback } from './engine';

interface NewFeedback {
  itemIds: string[];
  occasion: Occasion;
  action: PastFeedback['action'];
}

export const recordFeedback = async (
  database: Pick<Database, 'insert'>,
  userId: string,
  feedback: NewFeedback,
) => {
  await database.insert(suggestionFeedback).values({ ...feedback, userId });
};

export const forgetWorn = async (
  database: Pick<Database, 'delete'>,
  userId: string,
  wearLogId: string,
) => {
  const loggedAt = sql`(select ${wearLogs.createdAt} from ${wearLogs} where ${wearLogs.userId} = ${userId} and ${wearLogs.id} = ${wearLogId})`;
  await database
    .delete(suggestionFeedback)
    .where(
      and(
        eq(suggestionFeedback.userId, userId),
        eq(suggestionFeedback.action, 'worn'),
        eq(suggestionFeedback.createdAt, loggedAt),
      ),
    );
};
