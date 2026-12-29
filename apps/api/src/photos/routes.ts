import { randomUUID } from 'node:crypto';
import { createUploadSchema, type PhotoContentType } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import { validate } from '../validation';
import type { PhotoStore } from './store';

const extensions: Record<PhotoContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export const uploadRoutes = (app: FastifyInstance, store: PhotoStore) => {
  app.post('/uploads', async (request, reply) => {
    const { contentType } = validate(createUploadSchema, request.body);
    const path = `${request.userId}/${randomUUID()}.${extensions[contentType]}`;
    return reply.code(201).send(await store.createUploadLink(path));
  });
};
