import { z } from 'zod';
import { calendarDateSchema, itemSchema, occasionSchema } from './items';
import { itemIdsSchema } from './outfits';

const millisecondsPerMinute = 60_000;

export const dateAtOffset = (instant: Date, utcOffsetMinutes: number) =>
  new Date(instant.getTime() + utcOffsetMinutes * millisecondsPerMinute).toISOString().slice(0, 10);

export const wearSourceSchema = z.enum(['suggestion', 'outfit', 'manual']);

export const utcOffsetSchema = z.number().int().min(-720).max(840);

const dayShape = { wornOn: calendarDateSchema, utcOffsetMinutes: utcOffsetSchema };

export const createWearLogSchema = z.discriminatedUnion('source', [
  z.strictObject({ source: z.literal('outfit'), outfitId: z.uuid(), ...dayShape }),
  z.strictObject({ source: z.literal('manual'), itemIds: itemIdsSchema, ...dayShape }),
  z.strictObject({
    source: z.literal('suggestion'),
    itemIds: itemIdsSchema,
    occasion: occasionSchema,
    ...dayShape,
  }),
]);

export const updateWearLogSchema = z
  .strictObject({ ...dayShape, itemIds: itemIdsSchema })
  .partial()
  .refine(
    ({ wornOn, utcOffsetMinutes }) => wornOn === undefined || utcOffsetMinutes !== undefined,
    { path: ['utcOffsetMinutes'], message: 'Send this with wornOn' },
  );

export const wearLogSchema = z.object({
  id: z.uuid(),
  wornOn: calendarDateSchema,
  source: wearSourceSchema,
  outfitId: z.uuid().nullable(),
  items: z.array(itemSchema),
  createdAt: z.iso.datetime(),
});

export const listWearLogsQuerySchema = z.strictObject({
  cursor: z.string().max(500).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

export const wearLogListSchema = z.object({
  wearLogs: z.array(wearLogSchema),
  nextCursor: z.string().nullable(),
});

export type WearSource = z.infer<typeof wearSourceSchema>;
export type WearLog = z.infer<typeof wearLogSchema>;
export type WearLogList = z.infer<typeof wearLogListSchema>;
export type NewWearLog = z.infer<typeof createWearLogSchema>;
export type WearLogUpdate = z.infer<typeof updateWearLogSchema>;
export type ListWearLogsQuery = z.infer<typeof listWearLogsQuerySchema>;
