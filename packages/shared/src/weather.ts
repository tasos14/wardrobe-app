import { z } from 'zod';

export const temperatureBandSchema = z.enum(['cold', 'mild', 'hot']);

export type TemperatureBand = z.infer<typeof temperatureBandSchema>;

const coldBelow = 12;
const hotFrom = 22;

export const temperatureBand = (feelsLike: number): TemperatureBand => {
  if (feelsLike < coldBelow) return 'cold';
  return feelsLike < hotFrom ? 'mild' : 'hot';
};

const tenthsOfADegree = 10;

export const roundCoordinate = (degrees: number) =>
  Math.round(degrees * tenthsOfADegree) / tenthsOfADegree;

const coordinateText = (limit: number) =>
  z.string().trim().min(1).pipe(z.coerce.number<string>().min(-limit).max(limit));

export const weatherQuerySchema = z.strictObject({
  lat: coordinateText(90),
  lon: coordinateText(180),
});

export const weatherSchema = z.object({
  temperature: z.number(),
  feelsLike: z.number(),
  rainChance: z.number().int().min(0).max(100),
  band: temperatureBandSchema,
});

export const citySearchQuerySchema = z.strictObject({ q: z.string().trim().min(2).max(100) });

export const cityMatchSchema = z.object({
  name: z.string(),
  region: z.string().nullable(),
  country: z.string().nullable(),
  lat: z.number(),
  lon: z.number(),
});

export const citySearchSchema = z.object({ cities: z.array(cityMatchSchema) });

export type Weather = z.infer<typeof weatherSchema>;
export type CityMatch = z.infer<typeof cityMatchSchema>;
export type Coordinates = z.output<typeof weatherQuerySchema>;
