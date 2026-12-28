import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { seed } from './seed';
import { connect, deleteUser, serviceClient } from './testing';

const sql = connect();
const email = `seed-${randomUUID()}@example.com`;
let userId: string;

beforeAll(async () => {
  await seed(inject('supabase'), email);
  userId = await seed(inject('supabase'), email);
});

afterAll(async () => {
  const bucket = serviceClient().storage.from('photos');
  const { data } = await bucket.list(userId);
  await bucket.remove((data ?? []).map((file) => `${userId}/${file.name}`));
  await deleteUser(userId);
  await sql.end();
});

describe('seed', () => {
  it('creates the test user', async () => {
    const { data } = await serviceClient().auth.admin.getUserById(userId);

    expect(data.user?.email).toBe(email);
  });

  it('creates at least 15 varied items, once however often it runs', async () => {
    const [summary] = await sql`
      select count(*)::int as items,
             count(distinct category)::int as categories,
             count(distinct color)::int as colors,
             count(distinct warmth)::int as warmths
      from items where user_id = ${userId}`;
    const occasions = await sql`
      select distinct unnest(occasions) as occasion from items where user_id = ${userId}`;

    expect(summary!.items).toBeGreaterThanOrEqual(15);
    expect(summary!.items).toBeLessThan(30);
    expect(summary).toMatchObject({ categories: 6, warmths: 3 });
    expect(summary!.colors).toBeGreaterThanOrEqual(8);
    expect(occasions).toHaveLength(4);
  });

  it('creates at least 3 valid outfits', async () => {
    const outfits = await sql`
      select array_agg(items.category) as categories
      from outfit_items join items on items.id = outfit_items.item_id
      where outfit_items.user_id = ${userId}
      group by outfit_id`;

    expect(outfits.length).toBeGreaterThanOrEqual(3);
    expect(outfits.length).toBeLessThan(6);
    for (const { categories } of outfits) {
      const count = (category: string) =>
        (categories as string[]).filter((value) => value === category).length;
      expect(count('shoes')).toBe(1);
      expect([count('top'), count('bottom'), count('one_piece')]).toEqual(
        count('one_piece') === 1 ? [0, 0, 1] : [1, 1, 0],
      );
    }
  });

  it('stores a photo for every item', async () => {
    const rows = await sql`select original_photo_path from items where user_id = ${userId}`;
    const { data } = await serviceClient().storage.from('photos').list(userId);

    expect(rows.map((row) => row.original_photo_path as string).sort()).toEqual(
      (data ?? []).map((file) => `${userId}/${file.name}`).sort(),
    );
  });

  it('refuses to run against a hosted project', async () => {
    const hosted = { ...inject('supabase'), apiUrl: 'https://project.supabase.co' };

    await expect(seed(hosted, email)).rejects.toThrow('local');
  });
});
