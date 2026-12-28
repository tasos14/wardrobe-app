import { profileSchema } from '@wardrobe/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type SignedInUser, type UserPair } from './testing/users';

const sql = connect();
let users: UserPair;
let app: TestApp;

const defaults = { currency: 'EUR', locationMode: 'none', city: null, reminderTime: null };

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp();
});

afterAll(async () => {
  await app.close();
  await deleteUsers(users);
  await sql.end();
});

const get = async (user: SignedInUser) => {
  const response = await app.inject({ method: 'GET', url: '/v1/profile', headers: user.headers });
  expect(response.statusCode).toBe(200);
  return profileSchema.parse(response.json());
};

const patch = (user: SignedInUser, payload: object) =>
  app.inject({ method: 'PATCH', url: '/v1/profile', headers: user.headers, payload });

const rows = (user: SignedInUser) => sql`select * from profiles where user_id = ${user.id}`;

describe('profile', () => {
  it('is created once on the first requests', async () => {
    expect(await rows(users.owner)).toHaveLength(0);

    const profiles = await Promise.all([get(users.owner), get(users.owner)]);

    expect(profiles).toEqual([defaults, defaults]);
    expect(await rows(users.owner)).toHaveLength(1);
  });

  it('is created when the first request is an update', async () => {
    const response = await patch(users.other, { currency: 'GBP' });

    expect(response.json()).toEqual({ ...defaults, currency: 'GBP' });
  });

  it('saves every setting', async () => {
    const update = {
      currency: 'USD',
      locationMode: 'city',
      city: { name: 'Athens', lat: 37.98, lon: 23.73 },
      reminderTime: '20:30',
    };

    const response = await patch(users.owner, update);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(update);
    expect(await get(users.owner)).toEqual(update);
  });

  it('keeps settings that are not sent and clears those sent as null', async () => {
    expect((await patch(users.owner, {})).json()).toMatchObject({ currency: 'USD' });

    const response = await patch(users.owner, { city: null, reminderTime: null });

    expect(response.json()).toEqual({ ...defaults, currency: 'USD', locationMode: 'city' });
  });

  it('shows and changes only the signed-in user’s profile', async () => {
    await patch(users.owner, { currency: 'CHF' });
    await patch(users.other, { currency: 'SEK' });

    expect((await get(users.owner)).currency).toBe('CHF');
    expect((await get(users.other)).currency).toBe('SEK');
  });

  it('never takes the user from the request', async () => {
    const response = await patch(users.other, { userId: users.owner.id, currency: 'NOK' });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({
      error: {
        code: 'validation_failed',
        message: 'The request is invalid.',
        fields: { userId: 'Unknown field' },
      },
    });
    expect((await get(users.owner)).currency).toBe('CHF');
  });

  it('reports each invalid field', async () => {
    const response = await patch(users.owner, {
      currency: 'euro',
      city: { name: 'Athens', lat: 100, lon: 0 },
    });

    expect(response.statusCode).toBe(400);
    expect(Object.keys(response.json().error.fields).sort()).toEqual(['city.lat', 'currency']);
  });

  it.each(['[]', '"text"', 'null'])('rejects the body %s', async (payload) => {
    const response = await app.inject({
      method: 'PATCH',
      url: '/v1/profile',
      headers: { ...users.owner.headers, 'content-type': 'application/json' },
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(Object.keys(response.json().error.fields)).toEqual(['body']);
  });
});
