import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import { inject } from 'vitest';

export const tables = [
  'items',
  'outfit_items',
  'outfits',
  'profiles',
  'suggestion_feedback',
  'wear_log_items',
  'wear_logs',
] as const;

export const connect = () => postgres(inject('supabase').databaseUrl, { onnotice: () => {} });

export const client = (key: string) =>
  createClient(inject('supabase').apiUrl, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

export const serviceClient = () => client(inject('supabase').serviceRoleKey);

export const createUser = async () => {
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  const { data, error } = await serviceClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error) throw error;
  return { id: data.user.id, email, password };
};

export const deleteUser = async (id: string) => {
  const { error } = await serviceClient().auth.admin.deleteUser(id);
  if (error) throw error;
};

export const createRecords = async (sql: postgres.Sql, userId: string) => {
  const [profile] = await sql`insert into profiles (user_id) values (${userId}) returning id`;
  const [item] = await sql`
    insert into items (user_id, category, color, warmth, occasions, original_photo_path)
    values (${userId}, 'top', 'navy', 'light', ${['work']}, 'photo.jpg') returning id`;
  const [outfit] = await sql`insert into outfits (user_id) values (${userId}) returning id`;
  const [outfitItem] = await sql`
    insert into outfit_items (user_id, outfit_id, item_id)
    values (${userId}, ${outfit!.id}, ${item!.id}) returning id`;
  const [wearLog] = await sql`
    insert into wear_logs (user_id, worn_on, outfit_id, source)
    values (${userId}, '2026-01-31', ${outfit!.id}, 'outfit') returning id`;
  const [wearLogItem] = await sql`
    insert into wear_log_items (user_id, wear_log_id, item_id)
    values (${userId}, ${wearLog!.id}, ${item!.id}) returning id`;
  const [feedback] = await sql`
    insert into suggestion_feedback (user_id, item_ids, action, occasion)
    values (${userId}, ${[item!.id as string]}, 'saved', 'work') returning id`;

  return {
    profiles: profile!.id as string,
    items: item!.id as string,
    outfits: outfit!.id as string,
    outfit_items: outfitItem!.id as string,
    wear_logs: wearLog!.id as string,
    wear_log_items: wearLogItem!.id as string,
    suggestion_feedback: feedback!.id as string,
  };
};
