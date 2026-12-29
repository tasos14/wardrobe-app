import { errorResponseSchema, uploadSchema } from '@wardrobe/shared';
import { decodeJwt } from 'jose';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { client, serviceClient } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type UserPair } from './testing/users';

const twoHours = 2 * 60 * 60;
const uploaded: string[] = [];
let users: UserPair;
let app: TestApp;

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp();
});

afterAll(async () => {
  await app.close();
  if (uploaded.length) await serviceClient().storage.from('photos').remove(uploaded);
  await deleteUsers(users);
});

const post = (payload: object, headers: Record<string, string> = users.owner.headers) =>
  app.inject({ method: 'POST', url: '/v1/uploads', headers, payload });

const link = async (contentType = 'image/jpeg') => {
  const response = await post({ contentType });
  expect(response.statusCode).toBe(201);
  const upload = uploadSchema.parse(response.json());
  uploaded.push(upload.path);
  return upload;
};

const put = (url: string) =>
  fetch(url, { method: 'PUT', headers: { 'content-type': 'image/jpeg' }, body: new Uint8Array(8) });

describe('POST /v1/uploads', () => {
  it.each([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ])("returns a path in the user's folder for %s", async (contentType, extension) => {
    const { path } = await link(contentType);

    expect(path).toMatch(new RegExp(`^${users.owner.id}/[0-9a-f-]{36}\\.${extension}$`));
  });

  it('returns a link that stores one file without any other key', async () => {
    const { path, url } = await link();

    expect((await put(url)).ok).toBe(true);
    const { data } = await serviceClient().storage.from('photos').exists(path);
    expect(data).toBe(true);
    expect((await put(url)).ok).toBe(false);
  });

  it('accepts the multipart request the app sends', async () => {
    const { path, url } = await link('image/webp');
    const form = new FormData();
    form.append('cacheControl', '3600');
    form.append('', new Blob([new Uint8Array(8)], { type: 'image/webp' }), 'photo.webp');

    expect((await fetch(url, { method: 'PUT', body: form })).ok).toBe(true);
    const { data } = await serviceClient().storage.from('photos').info(path);
    expect(data?.contentType).toBe('image/webp');
  });

  it('returns a link that expires within two hours', async () => {
    const { url, expiresAt } = await link();
    const { exp } = decodeJwt(new URL(url).searchParams.get('token')!);

    expect(Date.parse(expiresAt)).toBe(exp! * 1000);
    expect(exp! - Date.now() / 1000).toBeLessThanOrEqual(twoHours);
    expect(exp! - Date.now() / 1000).toBeGreaterThan(0);
  });

  it('returns a link that cannot be moved to another path', async () => {
    const { url } = await link();
    const moved = url.replace(users.owner.id, users.other.id);

    expect((await put(moved)).ok).toBe(false);
  });

  it('gives every upload a new path', async () => {
    expect((await link()).path).not.toBe((await link()).path);
  });

  it('needs a signed-in user', async () => {
    const response = await post({ contentType: 'image/jpeg' }, {});

    expect(response.statusCode).toBe(401);
  });

  it.each([
    [{}, 'contentType'],
    [{ contentType: 'image/gif' }, 'contentType'],
    [{ contentType: 'image/jpeg', path: 'other/photo.jpg' }, 'path'],
    [{ contentType: 'image/jpeg', userId: 'other' }, 'userId'],
  ])('rejects %j', async (payload, field) => {
    const response = await post(payload);

    expect(response.statusCode).toBe(400);
    expect(errorResponseSchema.parse(response.json()).error.fields).toHaveProperty(field);
  });

  it('does not let the public key sign links itself', async () => {
    const supabase = client(inject('supabase').anonKey);
    await supabase.auth.signInWithPassword(users.owner);

    const { error } = await supabase.storage
      .from('photos')
      .createSignedUploadUrl(`${users.owner.id}/own.jpg`);

    expect(error).not.toBeNull();
  });
});
