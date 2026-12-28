import { errorResponseSchema } from '@wardrobe/shared';
import type { InjectOptions } from 'fastify';
import { expect } from 'vitest';
import type { TestApp } from './app';
import type { UserPair } from './users';

export const expectOwnerOnly = async (
  app: TestApp,
  { owner, other }: UserPair,
  request: InjectOptions,
) => {
  const anonymous = await app.inject(request);
  expect(anonymous.statusCode).toBe(401);

  const foreign = await app.inject({ ...request, headers: other.headers });
  expect(foreign.statusCode).toBe(404);
  expect(errorResponseSchema.parse(foreign.json()).error.code).toBe('not_found');

  const own = await app.inject({ ...request, headers: owner.headers });
  expect(own.statusCode).toBeGreaterThanOrEqual(200);
  expect(own.statusCode).toBeLessThan(300);
};
