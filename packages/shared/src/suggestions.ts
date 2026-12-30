import { z } from 'zod';
import { categorySchema, itemSchema, occasionSchema, type Item, type Occasion } from './items';
import { itemIdsSchema } from './outfits';
import { utcOffsetSchema } from './wearLogs';
import { temperatureBandSchema, type TemperatureBand } from './weather';

const largestSeed = 2_147_483_647;
const mostExcluded = 6;

const locationSchema = z.strictObject({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

export const suggestionRequestSchema = z
  .strictObject({
    occasion: occasionSchema,
    utcOffsetMinutes: utcOffsetSchema,
    band: temperatureBandSchema.optional(),
    location: locationSchema.optional(),
    seed: z.number().int().min(0).max(largestSeed).default(0),
    exclude: z.array(itemIdsSchema).max(mostExcluded).default([]),
  })
  .refine(({ band, location }) => (band === undefined) !== (location === undefined), {
    path: ['band'],
    message: 'Send a temperature band or a location',
  });

export const suggestionReasonSchema = z.discriminatedUnion('code', [
  z.object({ code: z.literal('never_worn') }),
  z.object({ code: z.literal('not_worn'), weeks: z.number().int().min(1) }),
  z.object({ code: z.literal('saved_outfit') }),
  z.object({ code: z.literal('colours_match') }),
  z.object({ code: z.literal('suits_temperature'), feelsLike: z.number().int() }),
  z.object({ code: z.literal('suits_band'), band: temperatureBandSchema }),
]);

export const suggestionSchema = z.object({
  items: z.array(itemSchema),
  reasons: z.array(suggestionReasonSchema).min(1).max(2),
});

export const suggestionListSchema = z.object({
  band: temperatureBandSchema,
  suggestions: z.array(suggestionSchema).max(3),
  missing: z.array(categorySchema),
});

export const suggestionFeedbackSchema = z.strictObject({
  itemIds: itemIdsSchema,
  action: z.enum(['skipped', 'saved']),
  occasion: occasionSchema,
});

export const suitsOccasion = (
  { category, occasions }: Pick<Item, 'category' | 'occasions'>,
  occasion: Occasion,
) => category === 'accessory' || occasions.includes(occasion);

export const suitsBand = (
  { category, warmth }: Pick<Item, 'category' | 'warmth'>,
  band: TemperatureBand,
) => {
  if (band === 'hot') return warmth !== 'warm' && category !== 'outer';
  if (band === 'mild' || warmth !== 'light') return true;
  return category !== 'bottom' && category !== 'one_piece';
};

export type SuggestionRequest = z.infer<typeof suggestionRequestSchema>;
export type NewSuggestionRequest = z.input<typeof suggestionRequestSchema>;
export type SuggestionReason = z.infer<typeof suggestionReasonSchema>;
export type Suggestion = z.infer<typeof suggestionSchema>;
export type SuggestionList = z.infer<typeof suggestionListSchema>;
export type SuggestionFeedback = z.infer<typeof suggestionFeedbackSchema>;
