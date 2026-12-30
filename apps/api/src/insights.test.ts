import { randomUUID } from 'node:crypto';
import { dateAtOffset, errorResponseSchema, insightsSchema } from '@wardrobe/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connect } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type SignedInUser, type UserPair } from './testing/users';

const sql = connect();
let users: UserPair;
let app: TestApp;

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp({ rateLimit: 10_000 });
});

beforeEach(async () => {
  const ids = [users.owner.id, users.other.id];
  await sql`delete from wear_logs where user_id in ${sql(ids)}`;
  await sql`delete from items where user_id in ${sql(ids)}`;
});

afterAll(async () => {
  await app.close();
  await deleteUsers(users);
  await sql.end();
});

const daysAgo = (days: number) =>
  dateAtOffset(new Date(Date.now() - days * 24 * 60 * 60 * 1000), 0);

const addItem = async ({
  price = null as number | null,
  addedDaysAgo = 0,
  user = users.owner as SignedInUser,
} = {}) => {
  const id = randomUUID();
  await sql`
    insert into items
      (id, user_id, category, color, warmth, occasions, price, original_photo_path, created_at)
    values (${id}, ${user.id}, 'top', 'navy', 'light', ${['work']}, ${price}, 'photo.png',
      ${`${daysAgo(addedDaysAgo)}T12:00:00Z`})`;
  return id;
};

const log = async (itemIds: string[], wornOn = daysAgo(0), user = users.owner) => {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/wear-logs',
    headers: user.headers,
    payload: { source: 'manual', itemIds, wornOn, utcOffsetMinutes: 0 },
  });
  expect(response.statusCode).toBe(201);
};

const request = (query = 'utcOffsetMinutes=0', user = users.owner) =>
  app.inject({ method: 'GET', url: `/v1/insights?${query}`, headers: user.headers });

const insights = async (user = users.owner) => {
  const response = await request('utcOffsetMinutes=0', user);
  expect(response.statusCode).toBe(200);
  return insightsSchema.parse(response.json());
};

const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe('GET /v1/insights', () => {
  it('counts two logs on one date as one wear', async () => {
    const id = await addItem({ price: 30 });
    await log([id]);
    await log([id]);
    await log([id], daysAgo(1));

    const { mostWorn, costPerWear } = await insights();

    expect(mostWorn[0]).toMatchObject({ id, timesWorn: 2 });
    expect(costPerWear).toMatchObject([{ item: { id }, cost: 15 }]);
  });

  it('leaves out deleted items', async () => {
    const kept = await addItem({ price: 10, addedDaysAgo: 100 });
    const deleted = await addItem({ price: 10, addedDaysAgo: 100 });
    await log([kept, deleted], daysAgo(95));
    const removed = await app.inject({
      method: 'DELETE',
      url: `/v1/items/${deleted}`,
      headers: users.owner.headers,
    });
    expect(removed.statusCode).toBe(204);

    const found = await insights();

    expect(ids(found.mostWorn)).toEqual([kept]);
    expect(ids(found.leastWorn)).toEqual([kept]);
    expect(ids(found.unused)).toEqual([kept]);
    expect(ids(found.costPerWear.map(({ item }) => item))).toEqual([kept]);
    expect(found.leftOut).toEqual({ withoutPrice: 0, withoutWears: 0 });
  });

  it('counts a never worn item as unused after 90 days in the closet', async () => {
    const old = await addItem({ addedDaysAgo: 90 });
    await addItem({ addedDaysAgo: 89 });

    expect(ids((await insights()).unused)).toEqual([old]);
  });

  it('shows only the signed-in user’s items', async () => {
    const own = await addItem();
    const foreign = await addItem({ user: users.other });
    await log([foreign], daysAgo(0), users.other);

    const found = await insights();

    expect(ids(found.leastWorn)).toEqual([own]);
    expect(found.mostWorn).toEqual([]);
    expect(ids((await insights(users.other)).leastWorn)).toEqual([foreign]);
  });

  it('needs a signed-in user', async () => {
    const response = await app.inject({ method: 'GET', url: '/v1/insights?utcOffsetMinutes=0' });

    expect(response.statusCode).toBe(401);
  });

  it.each(['', 'utcOffsetMinutes=far', 'utcOffsetMinutes=900', 'utcOffsetMinutes=0&userId=x'])(
    'rejects the query "%s"',
    async (query) => {
      const response = await request(query);

      expect(response.statusCode).toBe(400);
      expect(errorResponseSchema.parse(response.json()).error.code).toBe('validation_failed');
    },
  );
});
