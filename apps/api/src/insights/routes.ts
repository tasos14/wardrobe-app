import { insightsQuerySchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import type { PhotoStore } from '../photos/store';
import { validate } from '../validation';
import { findInsights } from './repository';

export const insightRoutes = (app: FastifyInstance, database: Database, store: PhotoStore) => {
  app.get('/insights', (request) => {
    const { utcOffsetMinutes } = validate(insightsQuerySchema, request.query);
    return findInsights(database, store, request.userId, utcOffsetMinutes);
  });
};
