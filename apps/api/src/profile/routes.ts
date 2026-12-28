import { updateProfileSchema } from '@wardrobe/shared';
import type { FastifyInstance } from 'fastify';
import type { Database } from '../database/connection';
import { validate } from '../validation';
import { findProfile, updateProfile } from './repository';

export const profileRoutes = (app: FastifyInstance, database: Database) => {
  app.get('/profile', (request) => findProfile(database, request.userId));

  app.patch('/profile', (request) =>
    updateProfile(database, request.userId, validate(updateProfileSchema, request.body)),
  );
};
