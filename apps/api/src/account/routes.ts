import { deleteAccountSchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import { validate } from '../validation';
import { deleteAccount } from './delete';
import { exportCreator } from './export';
import type { FileStore } from './files';

export const exportRoutes = (app: FastifyInstance, database: Database, files: FileStore) => {
  const createExport = exportCreator(database, files);
  app.post('/export', async (request, reply) =>
    reply.code(201).send(await createExport(request.userId)),
  );
};

export const deletionRoutes = (app: FastifyInstance, database: Database, files: FileStore) => {
  app.delete('/account', async (request, reply) => {
    validate(deleteAccountSchema, request.body);
    await deleteAccount(database, files, request.userId);
    return reply.code(204).send();
  });
};
