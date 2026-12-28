import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { client, createUser, deleteUser, serviceClient } from './testing';

const limit = 10 * 1024 * 1024;
const folder = `test-${randomUUID()}`;
const uploaded: string[] = [];
let user: Awaited<ReturnType<typeof createUser>>;

const photos = () => serviceClient().storage.from('photos');

const upload = async (name: string, contentType: string, size = 8) => {
  const path = `${folder}/${name}`;
  uploaded.push(path);
  return photos().upload(path, new Uint8Array(size), { contentType });
};

beforeAll(async () => {
  user = await createUser();
});

afterAll(async () => {
  await photos().remove(uploaded);
  await deleteUser(user.id);
});

describe('photos bucket', () => {
  it('is private and restricted', async () => {
    const { data } = await serviceClient().storage.getBucket('photos');

    expect(data).toMatchObject({
      public: false,
      file_size_limit: limit,
      allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
    });
  });

  it.each(['image/jpeg', 'image/png', 'image/webp'])('accepts %s', async (contentType) => {
    const { error } = await upload(contentType.replace('/', '.'), contentType);

    expect(error).toBeNull();
  });

  it.each(['image/gif', 'image/heic', 'text/plain'])('rejects %s', async (contentType) => {
    const { error } = await upload(contentType.replace('/', '.'), contentType);

    expect(error?.message).toContain('not supported');
  });

  it('accepts a file of 10 MB', async () => {
    const { error } = await upload('limit.jpg', 'image/jpeg', limit);

    expect(error).toBeNull();
  });

  it('rejects a file over 10 MB', async () => {
    const { error } = await upload('large.jpg', 'image/jpeg', limit + 1);

    expect(error?.message).toContain('exceeded the maximum allowed size');
  });

  it.each([false, true])('is closed to the public key, signed in: %s', async (signedIn) => {
    const supabase = client(inject('supabase').anonKey);
    if (signedIn) expect((await supabase.auth.signInWithPassword(user)).error).toBeNull();
    const bucket = supabase.storage.from('photos');
    await upload(`private-${signedIn}.jpg`, 'image/jpeg');
    const path = `${folder}/private-${signedIn}.jpg`;

    const downloaded = await bucket.download(path);
    const written = await bucket.upload(`${folder}/public.jpg`, new Uint8Array(8), {
      contentType: 'image/jpeg',
    });
    const publicResponse = await fetch(bucket.getPublicUrl(path).data.publicUrl);

    expect(downloaded.error).not.toBeNull();
    expect(written.error).not.toBeNull();
    expect(publicResponse.ok).toBe(false);
  });
});
