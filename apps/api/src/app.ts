import { healthResponseSchema, type HealthResponse } from '@wardrobe/shared';
import fastify, { type FastifyServerOptions } from 'fastify';

export const buildApp = (options: FastifyServerOptions = {}) => {
  const app = fastify(options);

  app.get('/health', (): HealthResponse => healthResponseSchema.parse({ status: 'ok' }));

  return app;
};
