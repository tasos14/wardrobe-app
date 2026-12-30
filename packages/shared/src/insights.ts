import { z } from 'zod';
import { itemSchema } from './items';
import { utcOffsetSchema } from './wearLogs';

export const unusedAfterDays = 90;

export const insightsQuerySchema = z.strictObject({
  utcOffsetMinutes: z.string().min(1).pipe(z.coerce.number()).pipe(utcOffsetSchema),
});

export const insightsSchema = z.object({
  mostWorn: z.array(itemSchema),
  leastWorn: z.array(itemSchema),
  unused: z.array(itemSchema),
  costPerWear: z.array(z.object({ item: itemSchema, cost: z.number().min(0) })),
  leftOut: z.object({
    withoutPrice: z.number().int().min(0),
    withoutWears: z.number().int().min(0),
  }),
});

export type Insights = z.infer<typeof insightsSchema>;
