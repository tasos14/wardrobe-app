import { z } from 'zod';

export const categorySchema = z.enum(['top', 'bottom', 'one_piece', 'outer', 'shoes', 'accessory']);

export const colorSchema = z.enum([
  'black',
  'white',
  'grey',
  'beige',
  'brown',
  'navy',
  'blue',
  'green',
  'yellow',
  'orange',
  'red',
  'pink',
  'purple',
  'multicolour',
]);

export const warmthSchema = z.enum(['light', 'medium', 'warm']);

export const occasionSchema = z.enum(['work', 'casual', 'formal', 'sport']);

export const itemSortSchema = z.enum(['newest', 'least_recently_worn']);

const highestPrice = 9_999_999_999.99;

const hasNoNulCharacter = (value: string) => !value.includes('\u0000');

const isFolderOrFileName = (part: string) => !['', '.', '..'].includes(part);

export const calendarDateSchema = z.iso
  .date()
  .refine((date) => !date.startsWith('0000'), 'Invalid date');

const photoPathSchema = z
  .string()
  .max(500)
  .refine(hasNoNulCharacter, 'Invalid characters')
  .refine((path) => path.split('/').every(isFolderOrFileName), 'Invalid path');

export const textSchema = (maxLength: number) =>
  z.string().trim().max(maxLength).refine(hasNoNulCharacter, 'Invalid characters');

export const optionalTextSchema = (maxLength: number) =>
  textSchema(maxLength)
    .transform((text) => text || null)
    .nullable()
    .optional();

const itemInputShape = {
  category: categorySchema,
  color: colorSchema,
  warmth: warmthSchema,
  occasions: z
    .array(occasionSchema)
    .min(1)
    .refine((occasions) => new Set(occasions).size === occasions.length, 'Remove repeated values'),
  originalPhotoPath: photoPathSchema,
  cutoutPhotoPath: photoPathSchema.nullable().optional(),
  brand: optionalTextSchema(100),
  price: z.number().min(0).max(highestPrice).multipleOf(0.01).nullable().optional(),
  purchaseDate: calendarDateSchema.nullable().optional(),
  notes: optionalTextSchema(2000),
};

export const createItemSchema = z.strictObject({
  ...itemInputShape,
  requestId: z.uuid().optional(),
});

export const updateItemSchema = z.strictObject(itemInputShape).partial();

export const itemSchema = z.object({
  id: z.uuid(),
  category: categorySchema,
  color: colorSchema,
  warmth: warmthSchema,
  occasions: z.array(occasionSchema),
  originalPhotoPath: z.string(),
  cutoutPhotoPath: z.string().nullable(),
  originalPhotoUrl: z.url().nullable(),
  cutoutPhotoUrl: z.url().nullable(),
  brand: z.string().nullable(),
  price: z.number().nullable(),
  purchaseDate: z.string().nullable(),
  notes: z.string().nullable(),
  timesWorn: z.number().int().min(0),
  lastWorn: calendarDateSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  deletedAt: z.iso.datetime().nullable(),
});

export const listItemsQuerySchema = z.strictObject({
  q: textSchema(100).optional(),
  category: categorySchema.optional(),
  color: colorSchema.optional(),
  warmth: warmthSchema.optional(),
  occasion: occasionSchema.optional(),
  sort: itemSortSchema.default('newest'),
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const itemListSchema = z.object({
  items: z.array(itemSchema),
  nextCursor: z.string().nullable(),
});

export type Item = z.infer<typeof itemSchema>;
export type ItemList = z.infer<typeof itemListSchema>;
export type NewItem = z.infer<typeof createItemSchema>;
export type ItemUpdate = z.infer<typeof updateItemSchema>;
export type ListItemsQuery = z.infer<typeof listItemsQuerySchema>;
export type ItemFilters = Pick<ListItemsQuery, 'q' | 'category' | 'color' | 'warmth' | 'occasion'>;
export type Category = z.infer<typeof categorySchema>;
export type Color = z.infer<typeof colorSchema>;
export type Warmth = z.infer<typeof warmthSchema>;
export type Occasion = z.infer<typeof occasionSchema>;
