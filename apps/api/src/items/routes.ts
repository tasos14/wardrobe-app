import { createItemSchema, listItemsQuerySchema, updateItemSchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Database } from '../database/connection';
import { notFound } from '../errors';
import type { PhotoStore } from '../photos/store';
import { validate } from '../validation';
import { listItems } from './list';
import { createItem, deleteItem, findItem, updateItem } from './repository';

type ItemRoute = { Params: { id: string } };

const itemId = ({ id }: ItemRoute['Params']) => {
  const result = z.uuid().safeParse(id);
  if (!result.success) throw notFound();
  return result.data;
};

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

  app.get<ItemRoute>('/items/:id', (request) =>
    findItem(database, store, request.userId, itemId(request.params)),
  );

  app.patch<ItemRoute>('/items/:id', (request) =>
    updateItem(
      database,
      store,
      request.userId,
      itemId(request.params),
      validate(updateItemSchema, request.body),
    ),
  );

  app.delete<ItemRoute>('/items/:id', async (request, reply) => {
    await deleteItem(database, request.userId, itemId(request.params));
    return reply.code(204).send();
  });
};
