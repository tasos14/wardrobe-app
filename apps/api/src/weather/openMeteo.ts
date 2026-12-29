import { z } from 'zod';
import type { ForecastHour, WeatherProvider } from './provider';

const forecastUrl = 'https://api.open-meteo.com/v1/forecast';
const geocodingUrl = 'https://geocoding-api.open-meteo.com/v1/search';
const timeoutMs = 5000;
const citiesPerSearch = '10';
const secondsPerMinute = 60;

const readings = z.array(z.number().nullable());

const forecastSchema = z.object({
  utc_offset_seconds: z.number(),
  hourly: z.object({
    temperature_2m: readings,
    apparent_temperature: readings,
    precipitation_probability: readings,
    is_day: readings,
  }),
});

const citiesSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        latitude: z.number(),
        longitude: z.number(),
        admin1: z.string().optional(),
        country: z.string().optional(),
      }),
    )
    .default([]),
});

const getJson = async (url: string, parameters: Record<string, string>) => {
  const response = await fetch(`${url}?${new URLSearchParams(parameters).toString()}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Open-Meteo answered ${response.status}`);
  return response.json();
};

const hoursIn = ({ hourly }: z.infer<typeof forecastSchema>): ForecastHour[] =>
  hourly.temperature_2m.flatMap((temperature, index) => {
    const feelsLike = hourly.apparent_temperature[index];
    if (temperature === null || feelsLike === null || feelsLike === undefined) return [];
    const rainChance = hourly.precipitation_probability[index] ?? null;
    return [{ temperature, feelsLike, rainChance, isDay: hourly.is_day[index] === 1 }];
  });

export const openMeteoProvider = (): WeatherProvider => ({
  forecast: async ({ lat, lon }) => {
    const body = forecastSchema.parse(
      await getJson(forecastUrl, {
        latitude: String(lat),
        longitude: String(lon),
        hourly: 'temperature_2m,apparent_temperature,precipitation_probability,is_day',
        timezone: 'auto',
        forecast_days: '1',
      }),
    );
    return { utcOffsetMinutes: body.utc_offset_seconds / secondsPerMinute, hours: hoursIn(body) };
  },
  searchCities: async (query) => {
    const body = citiesSchema.parse(
      await getJson(geocodingUrl, { name: query, count: citiesPerSearch, language: 'en' }),
    );
    return body.results.map((city) => ({
      name: city.name,
      region: city.admin1 ?? null,
      country: city.country ?? null,
      lat: city.latitude,
      lon: city.longitude,
    }));
  },
});
