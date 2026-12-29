import { createItemSchema, listItemsQuerySchema, updateItemSchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import type { PhotoStore } from '../photos/store';
import { recordId, type RecordRoute } from '../recordId';
import { validate } from '../validation';
import { listItems } from './list';
import { createItem, deleteItem, findItem, updateItem } from './repository';

export const itemRoutes = (app: FastifyInstance, database: Database, store: PhotoStore) => {
  app.get('/items', (request) =>
    listItems(database, store, request.userId, validate(listItemsQuerySchema, request.query)),
  );

  app.post('/items', async (request, reply) => {
    const item = await createItem(
      database,
      store,
      request.userId,
      validate(createItemSchema, request.body),
    );
    return reply.code(201).send(item);
  });

  app.get<RecordRoute>('/items/:id', (request) =>
    findItem(database, store, request.userId, recordId(request.params)),
  );

  app.patch<RecordRoute>('/items/:id', (request) =>
    updateItem(
      database,
      store,
      request.userId,
      recordId(request.params),
      validate(updateItemSchema, request.body),
    ),
  );

  app.delete<RecordRoute>('/items/:id', async (request, reply) => {
    await deleteItem(database, request.userId, recordId(request.params));
    return reply.code(204).send();
  });
};
