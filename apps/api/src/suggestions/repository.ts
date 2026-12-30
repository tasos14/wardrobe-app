import {
  dateAtOffset,
  type Occasion,
  type SuggestionList,
  type TemperatureBand,
} from '@wardrobe/shared';
import { and, eq, gte, isNull } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, outfitItems, outfits, suggestionFeedback } from '../database/schema';
import { toItems } from '../items/item';
import { wearsOf } from '../items/wears';
import { byCategoryThenId } from '../outfits/outfit';
import type { PhotoStore } from '../photos/store';
import { suggest } from './engine';

export interface Conditions {
  occasion: Occasion;
  band: TemperatureBand;
  feelsLike?: number;
  utcOffsetMinutes: number;
  seed: number;
  exclude: string[][];
}

const oldestFeedbackMs = 62 * 24 * 60 * 60 * 1000;

const closetOf = (database: Database, userId: string) =>
  database
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), isNull(items.deletedAt)));

const savedOutfitsOf = async (database: Database, userId: string) => {
  const links = await database
    .select({ outfitId: outfitItems.outfitId, itemId: outfitItems.itemId })
    .from(outfitItems)
    .innerJoin(outfits, eq(outfits.id, outfitItems.outfitId))
    .where(
      and(eq(outfitItems.userId, userId), eq(outfits.userId, userId), isNull(outfits.deletedAt)),
    );
  const byOutfit = new Map<string, string[]>();
  for (const { outfitId, itemId } of links) {
    const pieces = byOutfit.get(outfitId);
    if (pieces) pieces.push(itemId);
    else byOutfit.set(outfitId, [itemId]);
  }
  return [...byOutfit.values()];
};

const feedbackOf = async (database: Database, userId: string, utcOffsetMinutes: number) => {
  const found = await database
    .select()
    .from(suggestionFeedback)
    .where(
      and(
        eq(suggestionFeedback.userId, userId),
        gte(suggestionFeedback.createdAt, new Date(Date.now() - oldestFeedbackMs)),
      ),
    );
  return found.map(({ itemIds, action, createdAt }) => ({
    itemIds,
    action,
    date: dateAtOffset(createdAt, utcOffsetMinutes),
  }));
};

export const suggestionsFor = async (
  database: Database,
  store: PhotoStore,
  userId: string,
  { utcOffsetMinutes, ...conditions }: Conditions,
): Promise<SuggestionList> => {
  const [rows, savedOutfits, feedback] = await Promise.all([
    closetOf(database, userId),
    savedOutfitsOf(database, userId),
    feedbackOf(database, userId, utcOffsetMinutes),
  ]);
  const wears = await wearsOf(database, rows);
  const { suggestions, missing } = suggest({
    ...conditions,
    items: rows.map((row) => ({ ...row, lastWorn: wears.get(row.id)?.lastWorn ?? null })),
    savedOutfits,
    feedback,
    date: dateAtOffset(new Date(), utcOffsetMinutes),
  });
  const chosen = new Set(suggestions.flatMap(({ itemIds }) => itemIds));
  const found = await toItems(
    database,
    store,
    rows.filter(({ id }) => chosen.has(id)),
  );
  const byId = new Map(found.map((item) => [item.id, item]));

  return {
    band: conditions.band,
    missing,
    suggestions: suggestions.map(({ itemIds, reasons }) => ({
      items: itemIds.map((id) => byId.get(id)!).toSorted(byCategoryThenId),
      reasons,
    })),
  };
};
