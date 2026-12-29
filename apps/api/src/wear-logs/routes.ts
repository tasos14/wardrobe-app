import {
  createWearLogSchema,
  listWearLogsQuerySchema,
  updateWearLogSchema,
} from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import type { PhotoStore } from '../photos/store';
import { recordId, type RecordRoute } from '../recordId';
import { validate } from '../validation';
import { listWearLogs } from './list';
import { createWearLog, deleteWearLog, updateWearLog } from './repository';

export const wearLogRoutes = (app: FastifyInstance, database: Database, store: PhotoStore) => {
  app.get('/wear-logs', (request) =>
    listWearLogs(database, store, request.userId, validate(listWearLogsQuerySchema, request.query)),
  );

  app.post('/wear-logs', async (request, reply) => {
    const wearLog = await createWearLog(
      database,
      store,
      request.userId,
      validate(createWearLogSchema, request.body),
    );
    return reply.code(201).send(wearLog);
  });

  app.patch<RecordRoute>('/wear-logs/:id', (request) =>
    updateWearLog(
      database,
      store,
      request.userId,
      recordId(request.params),
      validate(updateWearLogSchema, request.body),
    ),
  );

  app.delete<RecordRoute>('/wear-logs/:id', async (request, reply) => {
    await deleteWearLog(database, request.userId, recordId(request.params));
    return reply.code(204).send();
  });
};
