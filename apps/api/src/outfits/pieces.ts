import { outfitProblems, type OutfitProblem } from '@wardrobe/shared';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items } from '../database/schema';
import { validationFailed } from '../errors';

const messages: Record<OutfitProblem, string> = {
  repeated_item: 'Remove repeated values',
  top_and_bottom_or_one_piece: 'Choose one top and one bottom, or one one-piece',
  one_pair_of_shoes: 'Choose exactly one pair of shoes',
};

export const assertValidPieces = async (
  database: Pick<Database, 'select'>,
  userId: string,
  itemIds: string[],
) => {
  const pieces = await database
    .select({ id: items.id, category: items.category })
    .from(items)
    .where(and(eq(items.userId, userId), inArray(items.id, itemIds), isNull(items.deletedAt)));
  if (pieces.length !== itemIds.length) throw validationFailed({ itemIds: 'Unknown item' });
  const problems = outfitProblems(pieces);
  if (problems.length > 0) {
    throw validationFailed({ itemIds: problems.map((problem) => messages[problem]).join('. ') });
  }
};
