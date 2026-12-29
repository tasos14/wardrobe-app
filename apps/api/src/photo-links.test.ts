import { randomUUID } from 'node:crypto';
import { itemListSchema, itemSchema } from '@wardrobe/shared';
import { decodeJwt } from 'jose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, serviceClient } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type UserPair } from './testing/users';

const sql = connect();
const paths: string[] = [];
let users: UserPair;
let app: TestApp;

const uploadPhoto = async () => {
  const path = `${users.owner.id}/${randomUUID()}.png`;
  const { error } = await serviceClient()
    .storage.from('photos')
    .upload(path, new Uint8Array(8), { contentType: 'image/png' });
  if (error) throw error;
  paths.push(path);
  return path;
};

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp();
});

afterAll(async () => {
  await app.close();
  await serviceClient().storage.from('photos').remove(paths);
  await sql`delete from items where user_id = ${users.owner.id}`;
  await deleteUsers(users);
  await sql.end();
});

const create = async (changes: object) => {
  const response = await app.inject({
    method: 'POST',
    url: '/v1/items',
    headers: users.owner.headers,
    payload: {
      category: 'top',
      color: 'navy',
      warmth: 'light',
      occasions: ['work'],
      ...changes,
    },
  });
  expect(response.statusCode).toBe(201);
  return itemSchema.parse(response.json());
};

const get = async (url: string) => {
  const response = await app.inject({ method: 'GET', url, headers: users.owner.headers });
  expect(response.statusCode).toBe(200);
  return response.json();
};

const expectExpiringLink = async (url: string | null) => {
  const { exp } = decodeJwt(new URL(url!).searchParams.get('token')!);
  expect(exp! - Date.now() / 1000).toBeGreaterThan(0);
  expect(exp! - Date.now() / 1000).toBeLessThanOrEqual(3600);
  expect((await fetch(url!)).ok).toBe(true);
  expect((await fetch(url!.split('?')[0]!)).ok).toBe(false);
};

describe('photo links on items', () => {
  it('gives expiring signed links for both photos', async () => {
    const item = await create({
      originalPhotoPath: await uploadPhoto(),
      cutoutPhotoPath: await uploadPhoto(),
    });

    await expectExpiringLink(item.originalPhotoUrl);
    await expectExpiringLink(item.cutoutPhotoUrl);
  });

  it('keeps the same link between requests so the phone can cache the photo', async () => {
    const item = await create({ originalPhotoPath: await uploadPhoto() });

    const read = itemSchema.parse(await get(`/v1/items/${item.id}`));
    const listed = itemListSchema.parse(await get('/v1/items')).items;

    expect(read.originalPhotoUrl).toBe(item.originalPhotoUrl);
    expect(listed.find(({ id }) => id === item.id)?.originalPhotoUrl).toBe(item.originalPhotoUrl);
    expect(item.cutoutPhotoUrl).toBeNull();
  });

  it('has no link for a photo that no longer exists', async () => {
    const [row] = await sql`
      insert into items (user_id, category, color, warmth, occasions, original_photo_path)
      values (${users.owner.id}, 'top', 'navy', 'light', ${['work']},
        ${`${users.owner.id}/missing.png`})
      returning id`;

    const item = itemSchema.parse(await get(`/v1/items/${row!.id}`));

    expect(item.originalPhotoUrl).toBeNull();
  });
});
