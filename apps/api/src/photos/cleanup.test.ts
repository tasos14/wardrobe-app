import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it, vi } from 'vitest';
import { connectDatabase } from '../database/connection';
import { connect, createUser, deleteUser, serviceClient } from '../database/testing';
import { cleanupIntervalMs, removeAbandonedUploads, scheduleCleanup } from './cleanup';
import { createPhotoStore } from './store';

const sql = connect();
const paths: string[] = [];
let userId: string;

const bucket = () => serviceClient().storage.from('photos');

const upload = async (age: string) => {
  const path = `${userId}/${randomUUID()}.png`;
  const { error } = await bucket().upload(path, new Uint8Array(8), { contentType: 'image/png' });
  if (error) throw error;
  await sql`update storage.objects set created_at = now() - ${age}::interval where name = ${path}`;
  paths.push(path);
  return path;
};

const exists = async (path: string) => (await bucket().exists(path)).data;

const addItem = (original: string, cutout: string | null, deleted = false) => sql`
  insert into items
    (user_id, category, color, warmth, occasions, original_photo_path, cutout_photo_path, deleted_at)
  values (${userId}, 'top', 'navy', 'light', ${['work']}, ${original}, ${cutout},
    ${deleted ? new Date() : null})`;

const clean = async () => {
  const { apiUrl, databaseUrl, serviceRoleKey } = inject('supabase');
  const database = connectDatabase(databaseUrl);
  try {
    await removeAbandonedUploads(database, createPhotoStore(apiUrl, serviceRoleKey));
  } finally {
    await database.$client.end();
  }
};

beforeAll(async () => {
  userId = (await createUser()).id;
});

afterAll(async () => {
  await bucket().remove(paths);
  await sql`delete from items where user_id = ${userId}`;
  await deleteUser(userId);
  await sql.end();
});

describe('cleaning up uploads', () => {
  it('deletes only uploads over 24 hours old that no item uses', async () => {
    const abandoned = await upload('25 hours');
    const recent = await upload('23 hours');
    const original = await upload('2 days');
    const cutout = await upload('2 days');
    const ofDeletedItem = await upload('2 days');
    await addItem(original, cutout);
    await addItem(ofDeletedItem, null, true);

    await clean();

    expect(await exists(abandoned)).toBe(false);
    for (const kept of [recent, original, cutout, ofDeletedItem]) {
      expect(await exists(kept)).toBe(true);
    }
  });
});

describe('the cleanup schedule', () => {
  it('runs at once, then every interval until stopped, and survives failures', async () => {
    vi.useFakeTimers();
    const job = vi.fn().mockRejectedValue(new Error('storage is down'));
    const failed = vi.fn();

    const stop = scheduleCleanup(job, failed);
    await vi.advanceTimersByTimeAsync(cleanupIntervalMs * 2);
    stop();
    await vi.advanceTimersByTimeAsync(cleanupIntervalMs);
    vi.useRealTimers();

    expect(job).toHaveBeenCalledTimes(3);
    expect(failed).toHaveBeenCalledTimes(3);
  });
});
