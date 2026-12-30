import {
  roundCoordinate,
  suggestionFeedbackSchema,
  suggestionRequestSchema,
  type SuggestionRequest,
} from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import { assertInCloset } from '../items/closet';
import type { PhotoStore } from '../photos/store';
import { validate } from '../validation';
import type { WeatherLookup } from '../weather/cache';
import { orUnavailable } from '../weather/routes';
import { recordFeedback } from './feedback';
import { suggestionsFor } from './repository';

const temperatureFor = async (weatherAt: WeatherLookup, { band, location }: SuggestionRequest) => {
  if (!location) return { band: band! };
  const { lat, lon } = location;
  const weather = await orUnavailable(
    weatherAt({ lat: roundCoordinate(lat), lon: roundCoordinate(lon) }),
  );
  return { band: weather.band, feelsLike: weather.feelsLike };
};

export const suggestionRoutes = (
  app: FastifyInstance,
  database: Database,
  store: PhotoStore,
  weatherAt: WeatherLookup,
) => {
  app.post('/suggestions', async (request) => {
    const asked = validate(suggestionRequestSchema, request.body);
    const { occasion, utcOffsetMinutes, seed, exclude } = asked;
    const temperature = await temperatureFor(weatherAt, asked);
    return suggestionsFor(database, store, request.userId, {
      occasion,
      utcOffsetMinutes,
      seed,
      exclude,
      ...temperature,
    });
  });

  app.post('/suggestions/feedback', async (request, reply) => {
    const feedback = validate(suggestionFeedbackSchema, request.body);
    await assertInCloset(database, request.userId, feedback.itemIds);
    await recordFeedback(database, request.userId, feedback);
    return reply.code(204).send();
  });
};
