import { dateAtOffset, type Coordinates, type Weather } from '@wardrobe/shared';
import type { WeatherProvider } from './provider';
import { todaysWeather } from './today';

const lifetimeMs = 60 * 60 * 1000;
const maximumLocations = 10_000;

interface Entry {
  weather: Weather;
  fetchedAt: number;
  utcOffsetMinutes: number;
  date: string;
}

const isFresh = ({ fetchedAt, utcOffsetMinutes, date }: Entry) =>
  Date.now() - fetchedAt < lifetimeMs && dateAtOffset(new Date(), utcOffsetMinutes) === date;

export const cachedWeather = (provider: WeatherProvider) => {
  const entries = new Map<string, Entry>();

  const makeRoom = () => {
    if (entries.size < maximumLocations) return;
    entries.delete(entries.keys().next().value!);
  };

  return async (location: Coordinates) => {
    const key = `${location.lat},${location.lon}`;
    const known = entries.get(key);
    if (known && isFresh(known)) return known.weather;

    const forecast = await provider.forecast(location);
    const weather = todaysWeather(forecast);
    const { utcOffsetMinutes } = forecast;
    entries.delete(key);
    makeRoom();
    entries.set(key, {
      weather,
      utcOffsetMinutes,
      fetchedAt: Date.now(),
      date: dateAtOffset(new Date(), utcOffsetMinutes),
    });
    return weather;
  };
};

export type WeatherLookup = ReturnType<typeof cachedWeather>;
