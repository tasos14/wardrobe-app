import { randomUUID } from 'node:crypto';
import type { FastifyPluginCallback } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, createRecords } from '../database/testing';
import { notFound } from '../errors';
import { buildTestApp, type TestApp } from './app';
import { expectOwnerOnly } from './ownership';
import { createTwoUsers, deleteUsers, type UserPair } from './users';

const sql = connect();
let users: UserPair;
let app: TestApp;
let outfitId: string;

const sampleRoutes: FastifyPluginCallback = (routes, _options, done) => {
  routes.get<{ Params: { id: string } }>('/scoped/:id', async (request) => {
    const [outfit] = await sql`
      select id from outfits where id = ${request.params.id} and user_id = ${request.userId}`;
    if (!outfit) throw notFound();
    return outfit;
  });
  routes.get<{ Params: { id: string } }>('/leaky/:id', async (request) => {
    const [outfit] = await sql`select id from outfits where id = ${request.params.id}`;
    return outfit;
  });
  done();
};

beforeAll(async () => {
  users = await createTwoUsers();
  outfitId = (await createRecords(sql, users.owner.id)).outfits;
  app = buildTestApp({ routes: [sampleRoutes] });
});

afterAll(async () => {
  await app.close();
  await deleteUsers(users);
  await sql.end();
});

describe('ownership helpers', () => {
  it('creates two different signed-in users', () => {
    expect(users.owner.id).not.toBe(users.other.id);
    expect(users.owner.token).not.toBe(users.other.token);
  });

  it('passes a route scoped to the signed-in user', async () => {
    await expectOwnerOnly(app, users, { method: 'GET', url: `/v1/scoped/${outfitId}` });
  });

  it('fails a route that shows another user the record', async () => {
    await expect(
      expectOwnerOnly(app, users, { method: 'GET', url: `/v1/leaky/${outfitId}` }),
    ).rejects.toThrow('404');
  });

  it('returns 404 for a record that does not exist', async () => {
    const response = await app.inject({
      method: 'GET',
      url: `/v1/scoped/${randomUUID()}`,
      headers: users.owner.headers,
    });

    expect(response.statusCode).toBe(404);
  });
});
