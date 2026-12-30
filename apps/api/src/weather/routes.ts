import { citySearchQuerySchema, roundCoordinate, weatherQuerySchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import { weatherUnavailable } from '../errors';
import { validate } from '../validation';
import { cachedWeather } from './cache';
import type { WeatherProvider } from './provider';

const orUnavailable = async <Value>(answer: Promise<Value>) => {
  try {
    return await answer;
  } catch (error) {
    throw weatherUnavailable(error);
  }
};

export const weatherRoutes = (app: FastifyInstance, provider: WeatherProvider) => {
  const weatherAt = cachedWeather(provider);

  app.get('/weather', (request) => {
    const { lat, lon } = validate(weatherQuerySchema, request.query);
    return orUnavailable(weatherAt({ lat: roundCoordinate(lat), lon: roundCoordinate(lon) }));
  });

  app.get('/cities', async (request) => {
    const { q } = validate(citySearchQuerySchema, request.query);
    return { cities: await orUnavailable(provider.searchCities(q)) };
  });
};
