import { errorResponseSchema, uploadSchema } from '@wardrobe/shared';
import { afterAll, afterEach, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { removeExpiredFiles } from './account/cleanup';
import { createFileStore } from './account/files';
import { connectDatabase } from './database/connection';
import { connect, serviceClient } from './database/testing';
import { bucket, createWardrobe, filesOf } from './testing/accounts';
import { buildTestApp, type TestApp } from './testing/app';
import { createSignedInUser, type SignedInUser } from './testing/users';

const sql = connect();
const created: string[] = [];
let app: TestApp;
let bystander: SignedInUser;

const userWithEverything = async () => {
  const user = await createSignedInUser();
  created.push(user.id);
  await createWardrobe(sql, user.id);
  const response = await app.inject({ method: 'POST', url: '/v1/export', headers: user.headers });
  expect(response.statusCode).toBe(201);
  return user;
};

const userTables = async () => {
  const rows = await sql`
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'user_id' order by table_name`;
  return rows.map((row) => row.table_name as string);
};

const rowsOf = async (userId: string) => {
  const counts: Record<string, number> = {};
  for (const table of await userTables()) {
    const rows = await sql`select 1 from ${sql(table)} where user_id = ${userId}`;
    counts[table] = rows.length;
  }
  const accounts = await sql`select 1 from auth.users where id = ${userId}`;
  return { ...counts, accounts: accounts.length };
};

const everythingOf = async (userId: string) => ({
  rows: await rowsOf(userId),
  files: await filesOf(sql, userId),
});

const expectNothingLeft = async (userId: string) => {
  const { rows, files } = await everythingOf(userId);
  expect(Object.keys(rows)).toHaveLength(8);
  expect(Object.values(rows).every((count) => count === 0)).toBe(true);
  expect(files).toEqual([]);
};

const remove = (user?: SignedInUser, payload: object = { confirmation: 'DELETE' }) =>
  app.inject({ method: 'DELETE', url: '/v1/account', headers: user?.headers, payload });

const failOnce = (method: string, pathname: string) => {
  const real = globalThis.fetch;
  let failed = false;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (!failed && init?.method === method && url.pathname.startsWith(pathname)) {
      failed = true;
      throw new TypeError('fetch failed');
    }
    return real(input, init);
  });
  return () => failed;
};

const deleteBeforeExportUpload = (user: SignedInUser) => {
  const real = globalThis.fetch;
  const deletions: number[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (init?.method === 'POST' && url.pathname.startsWith('/storage/v1/object/exports/')) {
      deletions.push((await remove(user)).statusCode);
    }
    return real(input, init);
  });
  return deletions;
};

beforeAll(async () => {
  app = buildTestApp();
  bystander = await userWithEverything();
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(async () => {
  for (const id of created) {
    for (const file of await filesOf(sql, id)) {
      const [name, ...path] = file.split('/');
      await bucket(name!).remove([path.join('/')]);
    }
    await serviceClient().auth.admin.deleteUser(id);
  }
  await app.close();
  await sql.end();
});

describe('DELETE /v1/account', () => {
  it('needs a signed-in user', async () => {
    expect((await remove()).statusCode).toBe(401);
  });

  it.each([
    {},
    { confirmation: 'delete' },
    { confirmation: 'DELETE', userId: '6f6f5a3e-0000-4000-8000-000000000001' },
  ])('removes nothing when sent %o', async (payload) => {
    const before = await everythingOf(bystander.id);

    const response = await remove(bystander, payload);

    expect(response.statusCode).toBe(400);
    expect(errorResponseSchema.parse(response.json()).error.code).toBe('validation_failed');
    expect(await everythingOf(bystander.id)).toEqual(before);
  });

  it('removes the account, rows, photos and exports, and nothing of anyone else', async () => {
    const user = await userWithEverything();
    const before = await everythingOf(bystander.id);
    expect((await filesOf(sql, user.id)).map((file) => file.split('/')[0])).toEqual([
      'exports',
      'photos',
      'photos',
    ]);

    const response = await remove(user);

    expect(response.statusCode).toBe(204);
    await expectNothingLeft(user.id);
    expect(await everythingOf(bystander.id)).toEqual(before);
    expect(Object.values(before.rows).every((count) => count === 1)).toBe(true);
    expect(before.files).toHaveLength(3);
  });

  it.each([
    ['removing files', 'DELETE', '/storage/v1/object/photos'],
    ['removing the sign-in account', 'DELETE', '/auth/v1/admin/users/'],
  ])('can be retried after failing while %s', async (_step, method, pathname) => {
    const user = await userWithEverything();
    const failed = failOnce(method, pathname);

    const first = await remove(user);

    expect(failed()).toBe(true);
    expect(first.statusCode).toBe(500);
    expect((await rowsOf(user.id)).accounts).toBe(1);

    const second = await remove(user);

    expect(second.statusCode).toBe(204);
    await expectNothingLeft(user.id);
  });

  it('answers the same when repeated, and the old token creates nothing', async () => {
    const user = await userWithEverything();
    expect((await remove(user)).statusCode).toBe(204);

    const again = await remove(user);
    const profile = await app.inject({ method: 'GET', url: '/v1/profile', headers: user.headers });
    const exported = await app.inject({ method: 'POST', url: '/v1/export', headers: user.headers });

    expect(again.statusCode).toBe(204);
    expect(profile.statusCode).toBe(401);
    expect(exported.statusCode).toBe(401);
    await expectNothingLeft(user.id);
  });

  it('leaves no export that was still being built during the deletion', async () => {
    const user = await userWithEverything();
    const before = await everythingOf(bystander.id);
    const deletions = deleteBeforeExportUpload(user);

    const exported = await app.inject({ method: 'POST', url: '/v1/export', headers: user.headers });

    expect(deletions).toEqual([204]);
    expect(exported.statusCode).toBe(401);
    expect(errorResponseSchema.parse(exported.json()).error.code).toBe('unauthorized');
    await expectNothingLeft(user.id);
    expect(await everythingOf(bystander.id)).toEqual(before);
  });

  it('leaves nothing from an upload link used after the deletion', async () => {
    const user = await userWithEverything();
    const response = await app.inject({
      method: 'POST',
      url: '/v1/uploads',
      headers: user.headers,
      payload: { contentType: 'image/png' },
    });
    const { url } = uploadSchema.parse(response.json());
    expect((await remove(user)).statusCode).toBe(204);
    await fetch(url, {
      method: 'PUT',
      headers: { 'content-type': 'image/png' },
      body: new Uint8Array(8),
    });
    expect(await filesOf(sql, user.id)).toHaveLength(1);
    const { apiUrl, databaseUrl, serviceRoleKey } = inject('supabase');
    const database = connectDatabase(databaseUrl);

    await removeExpiredFiles(database, createFileStore(apiUrl, serviceRoleKey));
    await database.$client.end();

    await expectNothingLeft(user.id);
    expect(await filesOf(sql, bystander.id)).toHaveLength(3);
  });
});
