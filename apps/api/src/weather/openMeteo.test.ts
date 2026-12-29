import { afterEach, describe, expect, it, vi } from 'vitest';
import { openMeteoProvider } from './openMeteo';

const reply = (body: unknown, status = 200) =>
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }));

const requested = (spy: ReturnType<typeof reply>) => new URL(String(spy.mock.calls[0]![0]));

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the Open-Meteo provider', () => {
  it('asks for today where the location is', async () => {
    const spy = reply({
      utc_offset_seconds: 7200,
      hourly: {
        temperature_2m: [8, 14, null],
        apparent_temperature: [6, 13, 12],
        precipitation_probability: [10, null, 30],
        is_day: [0, 1, 1],
      },
    });

    const forecast = await openMeteoProvider().forecast({ lat: 38, lon: 23.7 });

    expect(forecast).toEqual({
      utcOffsetMinutes: 120,
      hours: [
        { temperature: 8, feelsLike: 6, rainChance: 10, isDay: false },
        { temperature: 14, feelsLike: 13, rainChance: null, isDay: true },
      ],
    });
    const url = requested(spy);
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      latitude: '38',
      longitude: '23.7',
      hourly: 'temperature_2m,apparent_temperature,precipitation_probability,is_day',
      timezone: 'auto',
      forecast_days: '1',
    });
  });

  it('searches for cities', async () => {
    const spy = reply({
      results: [
        { name: 'Athens', latitude: 37.98, longitude: 23.73, admin1: 'Attica', country: 'Greece' },
        { name: 'Athens', latitude: 33.96, longitude: -83.38 },
      ],
    });

    const cities = await openMeteoProvider().searchCities('Athens');

    expect(cities).toEqual([
      { name: 'Athens', region: 'Attica', country: 'Greece', lat: 37.98, lon: 23.73 },
      { name: 'Athens', region: null, country: null, lat: 33.96, lon: -83.38 },
    ]);
    const url = requested(spy);
    expect(url.origin + url.pathname).toBe('https://geocoding-api.open-meteo.com/v1/search');
    expect(url.searchParams.get('name')).toBe('Athens');
  });

  it('finds no cities when there are no results', async () => {
    reply({ generationtime_ms: 0.1 });

    expect(await openMeteoProvider().searchCities('zzzz')).toEqual([]);
  });

  it.each([
    ['a refusal', { error: true, reason: 'bad' }, 400],
    ['an unexpected body', { hourly: {} }, 200],
  ])('fails on %s', async (_, body, status) => {
    reply(body, status);

    await expect(openMeteoProvider().forecast({ lat: 0, lon: 0 })).rejects.toThrow();
  });
});
