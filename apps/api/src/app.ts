import rateLimit from '@fastify/rate-limit';
import { healthResponseSchema, type HealthResponse } from '@wardrobe/shared';
import fastify, { type FastifyPluginCallback } from 'fastify';
import { createFileStore } from './account/files';
import { deletionRoutes, exportRoutes } from './account/routes';
import { createTokenVerifier } from './auth';
import { connectDatabase } from './database/connection';
import {
  handleClientError,
  handleError,
  handleMalformedUrl,
  handleUnmetExpectation,
  notFound,
  rateLimited,
} from './errors';
import { insightRoutes } from './insights/routes';
import { itemRoutes } from './items/routes';
import { loggerOptions, type LoggerSettings } from './logging';
import { outfitRoutes } from './outfits/routes';
import { uploadRoutes } from './photos/routes';
import { createPhotoStore } from './photos/store';
import { ensureProfile } from './profile/repository';
import { profileRoutes } from './profile/routes';
import { suggestionRoutes } from './suggestions/routes';
import { wearLogRoutes } from './wear-logs/routes';
import { cachedWeather } from './weather/cache';
import { openMeteoProvider } from './weather/openMeteo';
import type { WeatherProvider } from './weather/provider';
import { weatherRoutes } from './weather/routes';

export interface AppOptions {
  supabaseUrl: string;
  databaseUrl: string;
  supabaseServiceKey: string;
  rateLimit?: number;
  logger?: LoggerSettings;
  routes?: FastifyPluginCallback[];
  weatherProvider?: WeatherProvider;
}

const requestsPerMinute = 300;

export const buildApp = (options: AppOptions) => {
  const app = fastify({
    logger: options.logger ? loggerOptions(options.logger) : false,
    frameworkErrors: handleMalformedUrl,
    clientErrorHandler: handleClientError,
    http: { requireHostHeader: false },
    return503OnClosing: false,
  });
  const database = connectDatabase(options.databaseUrl);
  const photoStore = createPhotoStore(options.supabaseUrl, options.supabaseServiceKey, (error) =>
    app.log.error({ err: error }, 'photo signing failed'),
  );
  const fileStore = createFileStore(options.supabaseUrl, options.supabaseServiceKey);
  const verifyToken = createTokenVerifier(options.supabaseUrl);

  const weatherProvider = options.weatherProvider ?? openMeteoProvider();
  const weatherAt = cachedWeather(weatherProvider);

  app.decorateRequest('userId', '');
  app.setErrorHandler(handleError);
  app.server.on('checkExpectation', (_request, response) =>
    handleUnmetExpectation(app.log, response),
  );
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
        itemRoutes(v1, database, photoStore);
        outfitRoutes(v1, database, photoStore);
        wearLogRoutes(v1, database, photoStore);
        insightRoutes(v1, database, photoStore);
        uploadRoutes(v1, photoStore);
        weatherRoutes(v1, weatherProvider, weatherAt);
        suggestionRoutes(v1, database, photoStore, weatherAt);
        exportRoutes(v1, database, fileStore);
        for (const routes of options.routes ?? []) v1.register(routes);
        done();
      },
      { prefix: '/v1' },
    );

    app.register(
      (account, _options, done) => {
        account.addHook('preParsing', async (request) => {
          await verifyToken(request);
        });
        deletionRoutes(account, database, fileStore);
        done();
      },
      { prefix: '/v1' },
    );
  });

  return app;
};
