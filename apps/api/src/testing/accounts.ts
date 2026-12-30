import { randomUUID } from 'node:crypto';
import type postgres from 'postgres';
import { createRecords, serviceClient } from '../database/testing';

export const bucket = (name: string) => serviceClient().storage.from(name);

export const uploadPhoto = async (userId: string, contents: string) => {
  const path = `${userId}/${randomUUID()}.png`;
  const { error } = await bucket('photos').upload(path, Buffer.from(contents), {
    contentType: 'image/png',
  });
  if (error) throw error;
  return path;
};

export const createWardrobe = async (sql: postgres.Sql, userId: string) => {
  const ids = await createRecords(sql, userId);
  const original = await uploadPhoto(userId, `original of ${userId}`);
  const cutout = await uploadPhoto(userId, `cutout of ${userId}`);
  await sql`
    update items set original_photo_path = ${original}, cutout_photo_path = ${cutout}
    where id = ${ids.items}`;
  return { ids, original, cutout };
};

export const filesOf = async (sql: postgres.Sql, userId: string) => {
  const rows = await sql`
    select bucket_id, name from storage.objects where name like ${`${userId}/%`}
    order by bucket_id, name`;
  return rows.map((row) => `${row.bucket_id}/${row.name}`);
};
