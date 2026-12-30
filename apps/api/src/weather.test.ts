import { citySearchSchema, errorResponseSchema, weatherSchema } from '@wardrobe/shared';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type UserPair } from './testing/users';
import { fakeWeatherProvider, hour } from './testing/weather';

let users: UserPair;
let app: TestApp;
let weather: ReturnType<typeof fakeWeatherProvider>;
let logs: string[];

beforeAll(async () => {
  users = await createTwoUsers();
});

afterAll(async () => {
  await deleteUsers(users);
});

beforeEach(() => {
  weather = fakeWeatherProvider();
  logs = [];
  app = buildTestApp({
    weatherProvider: weather.provider,
    logger: { level: 'trace', stream: { write: (line) => void logs.push(line) } },
  });
});

afterEach(async () => {
  vi.useRealTimers();
  await app.close();
});

const get = (url: string, headers = users.owner.headers) =>
  app.inject({ method: 'GET', url, headers });

const weatherAt = async (lat: number | string, lon: number | string) => {
  const response = await get(`/v1/weather?lat=${lat}&lon=${lon}`);
  expect(response.statusCode).toBe(200);
  return weatherSchema.parse(response.json());
};

const freezeAt = (instant: string) =>
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(instant) });

describe('GET /v1/weather', () => {
  it('averages today’s daytime hours and reports the highest rain chance', async () => {
    weather.state.forecast = {
      utcOffsetMinutes: 0,
      hours: [
        hour(-10, { isDay: false, rainChance: 90 }),
        hour(10, { rainChance: 20 }),
        hour(15, { rainChance: 60 }),
        hour(15, { rainChance: null }),
      ],
    };

    expect(await weatherAt(38, 23.7)).toEqual({
      temperature: 15.3,
      feelsLike: 13.3,
      rainChance: 60,
      band: 'mild',
    });
  });

  it('uses the whole day where the sun does not rise', async () => {
    weather.state.forecast = {
      utcOffsetMinutes: 0,
      hours: [hour(-20, { isDay: false }), hour(-10, { isDay: false })],
    };

    expect(await weatherAt(78, 15)).toMatchObject({ feelsLike: -15, band: 'cold' });
  });

  it('gives the provider coordinates rounded to about 10 km', async () => {
    await weatherAt(37.98381, 23.72754);

    expect(weather.asked).toEqual([{ lat: 38, lon: 23.7 }]);
  });

  it('caches a rounded location for an hour, for every user', async () => {
    freezeAt('2026-03-04T08:00:00Z');
    await weatherAt(38.01, 23.72);
    weather.state.forecast = { utcOffsetMinutes: 0, hours: [hour(30)] };

    vi.setSystemTime(new Date('2026-03-04T08:59:59Z'));
    const cached = await get('/v1/weather?lat=37.96&lon=23.68', users.other.headers);

    expect(cached.json()).toMatchObject({ feelsLike: 15 });
    expect(weather.asked).toHaveLength(1);

    vi.setSystemTime(new Date('2026-03-04T09:00:00Z'));

    expect(await weatherAt(38, 23.7)).toMatchObject({ feelsLike: 30 });
    expect(weather.asked).toHaveLength(2);
  });

  it('caches each location separately', async () => {
    await weatherAt(38, 23.7);
    await weatherAt(38.1, 23.7);

    expect(weather.asked).toHaveLength(2);
  });

  it('does not serve yesterday’s weather after midnight at the location', async () => {
    freezeAt('2026-03-04T21:30:00Z');
    weather.state.forecast = { utcOffsetMinutes: 120, hours: [hour(15)] };
    await weatherAt(38, 23.7);

    vi.setSystemTime(new Date('2026-03-04T22:00:00Z'));
    await weatherAt(38, 23.7);

    expect(weather.asked).toHaveLength(2);
  });

  it('reports an unavailable provider and asks again next time', async () => {
    weather.state.failure = new Error('no route to 38,23.7');

    const response = await get('/v1/weather?lat=38&lon=23.7');

    expect(response.statusCode).toBe(503);
    expect(errorResponseSchema.parse(response.json()).error.code).toBe('weather_unavailable');
    expect(response.body).not.toContain('no route');
    weather.state.failure = null;
    await weatherAt(38, 23.7);
  });

  it('treats a day without any hours as unavailable', async () => {
    weather.state.forecast = { utcOffsetMinutes: 0, hours: [] };

    expect((await get('/v1/weather?lat=38&lon=23.7')).statusCode).toBe(503);
  });

  it('never logs the location', async () => {
    await weatherAt(37.98381, 23.72754);
    weather.state.failure = new Error('failed for 51.50735');
    await get('/v1/weather?lat=51.50735&lon=-0.12776');
    await get('/v1/weather?lat=951.50735&lon=-0.12776');

    expect(logs.length).toBeGreaterThan(0);
    expect(logs.join('')).not.toMatch(/37\.98|23\.72|51\.5|0\.127/);
  });

  it('reports invalid coordinates', async () => {
    const response = await get('/v1/weather?lat=100&lon=x');

    expect(response.statusCode).toBe(400);
    expect(Object.keys(response.json().error.fields).sort()).toEqual(['lat', 'lon']);
  });

  it('needs a signed-in user', async () => {
    expect((await get('/v1/weather?lat=38&lon=23.7', { authorization: '' })).statusCode).toBe(401);
    expect(weather.asked).toEqual([]);
  });
});

describe('GET /v1/cities', () => {
  const athens = { name: 'Athens', region: 'Attica', country: 'Greece', lat: 37.98, lon: 23.73 };

  it('returns the matching cities', async () => {
    weather.state.cities = [athens];

    const response = await get('/v1/cities?q=%20Athens%20');

    expect(response.statusCode).toBe(200);
    expect(citySearchSchema.parse(response.json())).toEqual({ cities: [athens] });
    expect(weather.searched).toEqual(['Athens']);
  });

  it('reports a search that is too short', async () => {
    const response = await get('/v1/cities?q=a');

    expect(response.statusCode).toBe(400);
    expect(Object.keys(response.json().error.fields)).toEqual(['q']);
  });

  it('reports an unavailable provider', async () => {
    weather.state.failure = new Error('down');

    const response = await get('/v1/cities?q=Athens');

    expect(response.statusCode).toBe(503);
    expect(response.json().error.code).toBe('weather_unavailable');
  });

  it('needs a signed-in user', async () => {
    expect((await get('/v1/cities?q=Athens', { authorization: '' })).statusCode).toBe(401);
  });
});
