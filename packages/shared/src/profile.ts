import { z } from 'zod';

export const locationModeSchema = z.enum(['device', 'city', 'none']);

export const citySchema = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .refine((name) => !name.includes('\u0000'), 'Invalid characters'),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
});

export const profileSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/, 'Use a three-letter currency code, such as EUR'),
  locationMode: locationModeSchema,
  city: citySchema.nullable(),
  reminderTime: z
    .string()
    .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time such as 20:30')
    .nullable(),
});

export const updateProfileSchema = z.strictObject(profileSchema.shape).partial();

export type Profile = z.infer<typeof profileSchema>;
export type ProfileUpdate = z.infer<typeof updateProfileSchema>;
