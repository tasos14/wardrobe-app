import { exportSchema } from '@wardrobe/shared';
import { unzipSync } from 'fflate';
import { decodeJwt } from 'jose';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { removeExpiredFiles } from './account/cleanup';
import { createFileStore } from './account/files';
import { connectDatabase } from './database/connection';
import { client, connect, tables } from './database/testing';
import { bucket, createWardrobe, filesOf, uploadPhoto } from './testing/accounts';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type SignedInUser, type UserPair } from './testing/users';

const sql = connect();
const day = 24 * 60 * 60;
let users: UserPair;
let app: TestApp;
let owned: Awaited<ReturnType<typeof createWardrobe>>;
let foreign: Awaited<ReturnType<typeof createWardrobe>>;
let loose: string;

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp();
  owned = await createWardrobe(sql, users.owner.id);
  foreign = await createWardrobe(sql, users.other.id);
  await sql`update items set deleted_at = now() where id = ${owned.ids.items}`;
  loose = await uploadPhoto(users.owner.id, 'not attached yet');
});

afterAll(async () => {
  for (const { id } of [users.owner, users.other]) {
    for (const file of await filesOf(sql, id)) {
      const [name, ...path] = file.split('/');
      await bucket(name!).remove([path.join('/')]);
    }
  }
  await app.close();
  await deleteUsers(users);
  await sql.end();
});

const post = (user?: SignedInUser) =>
  app.inject({ method: 'POST', url: '/v1/export', headers: user?.headers });

const createExport = async (user: SignedInUser) => {
  const response = await post(user);
  expect(response.statusCode).toBe(201);
  return exportSchema.parse(response.json());
};

const download = async (url: string) => {
  const response = await fetch(url);
  expect(response.ok).toBe(true);
  return unzipSync(new Uint8Array(await response.arrayBuffer()));
};

const text = (bytes: Uint8Array | undefined) => new TextDecoder().decode(bytes);

const exportsOf = async (user: SignedInUser) =>
  (await filesOf(sql, user.id)).filter((file) => file.startsWith('exports/'));

const inFolder = (path: string) => `photos/${path.split('/')[1]}`;

describe('POST /v1/export', () => {
  it('needs a signed-in user', async () => {
    expect((await post()).statusCode).toBe(401);
  });

  it("holds all of the user's data and photos, and nobody else's", async () => {
    const { url } = await createExport(users.owner);

    const files = await download(url);

    expect(Object.keys(files).sort()).toEqual(
      ['data.json', ...[owned.original, owned.cutout, loose].map(inFolder)].sort(),
    );
    expect(text(files[inFolder(owned.original)])).toBe(`original of ${users.owner.id}`);
    expect(text(files[inFolder(owned.cutout)])).toBe(`cutout of ${users.owner.id}`);
    expect(text(files[inFolder(loose)])).toBe('not attached yet');

    const data = JSON.parse(text(files['data.json'])) as Record<string, unknown>;
    expect(data.account).toMatchObject({ id: users.owner.id, email: users.owner.email });
    for (const table of tables) {
      const key = table.replace(/_(\w)/g, (_match, letter: string) => letter.toUpperCase());
      const rows = [data[key]].flat() as { id: string; userId: string }[];
      expect(rows.map(({ id }) => id)).toEqual([owned.ids[table]]);
      expect(rows[0]!.userId).toBe(users.owner.id);
    }
    expect(text(files['data.json'])).not.toContain(users.other.id);
    expect(text(files['data.json'])).not.toContain(foreign.ids.items);
  });

  it('gives a link that expires within 24 hours and needs its signature', async () => {
    const before = Math.floor(Date.now() / 1000);

    const { url, expiresAt } = await createExport(users.owner);

    const { exp } = decodeJwt(new URL(url).searchParams.get('token')!);
    expect(exp).toBeGreaterThan(before);
    expect(exp).toBeLessThanOrEqual(Math.ceil(Date.now() / 1000) + day);
    expect(new Date(expiresAt).getTime()).toBe(exp! * 1000);
    expect((await fetch(url.split('?')[0]!)).ok).toBe(false);
  });

  it('keeps only the newest export of each user', async () => {
    await createExport(users.other);
    await createExport(users.owner);
    const first = await exportsOf(users.owner);
    await createExport(users.owner);

    const second = await exportsOf(users.owner);
    expect(second).toHaveLength(1);
    expect(second).not.toEqual(first);
    expect(await exportsOf(users.other)).toHaveLength(1);
  });

  it('gives overlapping requests of one user a link that works', async () => {
    const results = await Promise.all([createExport(users.owner), createExport(users.owner)]);

    for (const { url } of results) {
      expect(Object.keys(await download(url))).toContain('data.json');
    }
    expect(await exportsOf(users.owner)).toHaveLength(1);
  });

  it('builds a new export once an overlapping one has finished', async () => {
    await Promise.all([createExport(users.owner), createExport(users.owner)]);
    const first = await exportsOf(users.owner);

    await createExport(users.owner);

    expect(await exportsOf(users.owner)).not.toEqual(first);
  });

  it('cannot be read or written with the public key', async () => {
    await createExport(users.owner);
    const path = (await exportsOf(users.owner))[0]!.replace('exports/', '');
    const supabase = client(inject('supabase').anonKey);
    expect((await supabase.auth.signInWithPassword(users.owner)).error).toBeNull();

    const { error } = await supabase.storage.from('exports').download(path);

    expect(error).not.toBeNull();
  });

  it('is deleted once its link has expired', async () => {
    await createExport(users.owner);
    await createExport(users.other);
    const [old] = await exportsOf(users.owner);
    await sql`
      update storage.objects set created_at = now() - interval '25 hours'
      where bucket_id = 'exports' and name = ${old!.replace('exports/', '')}`;
    const { apiUrl, databaseUrl, serviceRoleKey } = inject('supabase');
    const database = connectDatabase(databaseUrl);

    await removeExpiredFiles(database, createFileStore(apiUrl, serviceRoleKey));
    await database.$client.end();

    expect(await exportsOf(users.owner)).toHaveLength(0);
    expect(await exportsOf(users.other)).toHaveLength(1);
    expect((await bucket('photos').exists(loose)).data).toBe(true);
  });
});
