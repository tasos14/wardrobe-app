import rateLimit from '@fastify/rate-limit';
import { healthResponseSchema, type HealthResponse } from '@wardrobe/shared';
import fastify, { type FastifyPluginCallback } from 'fastify';
import { createTokenVerifier } from './auth';
import { connectDatabase } from './database/connection';
import { handleError, handleMalformedUrl, notFound, rateLimited } from './errors';
import { loggerOptions, type LoggerSettings } from './logging';
import { ensureProfile } from './profile/repository';
import { profileRoutes } from './profile/routes';

export interface AppOptions {
  supabaseUrl: string;
  databaseUrl: string;
  rateLimit?: number;
  logger?: LoggerSettings;
  routes?: FastifyPluginCallback[];
}

const requestsPerMinute = 300;

export const buildApp = (options: AppOptions) => {
  const app = fastify({
    logger: options.logger ? loggerOptions(options.logger) : false,
    frameworkErrors: handleMalformedUrl,
    return503OnClosing: false,
  });
  const database = connectDatabase(options.databaseUrl);
  const verifyToken = createTokenVerifier(options.supabaseUrl);

  app.decorateRequest('userId', '');
  app.setErrorHandler(handleError);
  app.addHook('onClose', () => database.$client.end());

  app.register(rateLimit, {
    max: options.rateLimit ?? requestsPerMinute,
    timeWindow: '1 minute',
    errorResponseBuilder: (_request, context) => rateLimited(context.statusCode),
  });

  app.after(() => {
    app.setNotFoundHandler({ preHandler: app.rateLimit() }, () => {
      throw notFound();
    });

    app.get('/health', (): HealthResponse => healthResponseSchema.parse({ status: 'ok' }));

    app.register(
      (v1, _options, done) => {
        v1.addHook('preParsing', async (request) => {
          await verifyToken(request);
          await ensureProfile(database, request.userId);
        });
        profileRoutes(v1, database);
        for (const routes of options.routes ?? []) v1.register(routes);
        done();
      },
      { prefix: '/v1' },
    );
  });

  return app;
};
