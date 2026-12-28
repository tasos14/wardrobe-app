import { randomUUID } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import postgres from 'postgres';
import type { SupabaseSettings } from '../supabase/cli';
import { colors, items, outfits } from './seed-data';
import { solidPng } from './seed-photo';

const assertLocal = (url: string) => {
  if (!['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
    throw new Error('The seed script only runs against a local Supabase.');
  }
};

const findOrCreateUser = async (sql: postgres.Sql, supabase: SupabaseClient, email: string) => {
  const [existing] = await sql`select id from auth.users where email = ${email}`;
  if (existing) return existing.id as string;

  const { data, error } = await supabase.auth.admin.createUser({ email, email_confirm: true });
  if (error) throw error;
  return data.user.id;
};

const uploadPhotos = async (supabase: SupabaseClient, userId: string) =>
  Promise.all(
    items.map(async (item) => {
      const id = randomUUID();
      const path = `${userId}/${id}.png`;
      const { error } = await supabase.storage
        .from('photos')
        .upload(path, solidPng(colors[item.color]), { contentType: 'image/png' });
      if (error) throw error;
      return { ...item, id, path };
    }),
  );

const insertWardrobe = async (
  sql: postgres.TransactionSql,
  userId: string,
  photographed: Awaited<ReturnType<typeof uploadPhotos>>,
) => {
  await sql`insert into profiles (user_id) values (${userId}) on conflict (user_id) do nothing`;

  for (const item of photographed) {
    await sql`
      insert into items
        (id, user_id, category, color, warmth, occasions, price, original_photo_path)
      values (${item.id}, ${userId}, ${item.category}, ${item.color}, ${item.warmth},
        ${item.occasions}, ${item.price}, ${item.path})`;
  }

  for (const outfit of outfits) {
    const outfitId = randomUUID();
    await sql`insert into outfits (id, user_id, name) values (${outfitId}, ${userId}, ${outfit.name})`;
    for (const item of photographed.filter(({ key }) => outfit.itemKeys.includes(key))) {
      await sql`
        insert into outfit_items (user_id, outfit_id, item_id)
        values (${userId}, ${outfitId}, ${item.id})`;
    }
  }
};

export const seed = async (settings: SupabaseSettings, email: string) => {
  assertLocal(settings.apiUrl);
  assertLocal(settings.databaseUrl);

  const supabase = createClient(settings.apiUrl, settings.serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const sql = postgres(settings.databaseUrl);

  try {
    const userId = await findOrCreateUser(sql, supabase, email);
    const [existing] = await sql`select 1 from items where user_id = ${userId} limit 1`;
    if (!existing) {
      const photographed = await uploadPhotos(supabase, userId);
      await sql.begin((transaction) => insertWardrobe(transaction, userId, photographed));
    }
    return userId;
  } finally {
    await sql.end();
  }
};
