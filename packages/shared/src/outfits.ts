import { z } from 'zod';
import { itemSchema, occasionSchema, optionalTextSchema, type Category, type Item } from './items';

export type OutfitProblem = 'repeated_item' | 'top_and_bottom_or_one_piece' | 'one_pair_of_shoes';

type Piece = Pick<Item, 'id' | 'category'>;

const hasRepeats = (ids: string[]) => new Set(ids).size !== ids.length;

const hasValidBody = (count: (category: Category) => number) => {
  const tops = count('top');
  const bottoms = count('bottom');
  const onePieces = count('one_piece');
  return onePieces === 0 ? tops === 1 && bottoms === 1 : onePieces === 1 && tops + bottoms === 0;
};

export const outfitProblems = (pieces: Piece[]): OutfitProblem[] => {
  const count = (wanted: Category) => pieces.filter(({ category }) => category === wanted).length;
  const problems: [OutfitProblem, boolean][] = [
    ['repeated_item', hasRepeats(pieces.map(({ id }) => id))],
    ['top_and_bottom_or_one_piece', !hasValidBody(count)],
    ['one_pair_of_shoes', count('shoes') !== 1],
  ];
  return problems.filter(([, found]) => found).map(([problem]) => problem);
};

export const isOutfitIncomplete = (pieces: (Piece & Pick<Item, 'deletedAt'>)[]) =>
  pieces.some(({ deletedAt }) => deletedAt !== null) || outfitProblems(pieces).length > 0;

const mostItems = 100;

export const itemIdsSchema = z
  .array(z.uuid().transform((id) => id.toLowerCase()))
  .min(1)
  .max(mostItems)
  .refine((ids) => !hasRepeats(ids), 'Remove repeated values');

const outfitInputShape = {
  name: optionalTextSchema(100),
  itemIds: itemIdsSchema,
};

export const createOutfitSchema = z.strictObject(outfitInputShape);

export const updateOutfitSchema = createOutfitSchema.partial();

export const outfitSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  items: z.array(itemSchema),
  incomplete: z.boolean(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
});

export const listOutfitsQuerySchema = z.strictObject({
  occasion: occasionSchema.optional(),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const outfitListSchema = z.object({
  outfits: z.array(outfitSchema),
  nextCursor: z.string().nullable(),
});

export type Outfit = z.infer<typeof outfitSchema>;
export type OutfitList = z.infer<typeof outfitListSchema>;
export type NewOutfit = z.infer<typeof createOutfitSchema>;
export type OutfitUpdate = z.infer<typeof updateOutfitSchema>;
export type ListOutfitsQuery = z.infer<typeof listOutfitsQuerySchema>;
