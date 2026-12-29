import { createOutfitSchema, listOutfitsQuerySchema, updateOutfitSchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import type { PhotoStore } from '../photos/store';
import { recordId, type RecordRoute } from '../recordId';
import { validate } from '../validation';
import { listOutfits } from './list';
import { createOutfit, deleteOutfit, findOutfit, updateOutfit } from './repository';

export const outfitRoutes = (app: FastifyInstance, database: Database, store: PhotoStore) => {
  app.get('/outfits', (request) =>
    listOutfits(database, store, request.userId, validate(listOutfitsQuerySchema, request.query)),
  );

  app.post('/outfits', async (request, reply) => {
    const outfit = await createOutfit(
      database,
      store,
      request.userId,
      validate(createOutfitSchema, request.body),
    );
    return reply.code(201).send(outfit);
  });

  app.get<RecordRoute>('/outfits/:id', (request) =>
    findOutfit(database, store, request.userId, recordId(request.params)),
  );

  app.patch<RecordRoute>('/outfits/:id', (request) =>
    updateOutfit(
      database,
      store,
      request.userId,
      recordId(request.params),
      validate(updateOutfitSchema, request.body),
    ),
  );

  app.delete<RecordRoute>('/outfits/:id', async (request, reply) => {
    await deleteOutfit(database, request.userId, recordId(request.params));
    return reply.code(204).send();
  });
};
