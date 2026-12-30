import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { connect, createRecords, createUser, deleteUser, tables } from './testing';

const sql = connect();
let userId: string;
let otherUserId: string;
let ids: Awaited<ReturnType<typeof createRecords>>;
let otherIds: Awaited<ReturnType<typeof createRecords>>;

beforeAll(async () => {
  userId = (await createUser()).id;
  otherUserId = (await createUser()).id;
  ids = await createRecords(sql, userId);
  otherIds = await createRecords(sql, otherUserId);
});

afterAll(async () => {
  await deleteUser(userId);
  await deleteUser(otherUserId);
  await sql.end();
});

const expectedColumns: Record<(typeof tables)[number], string[]> = {
  profiles: [
    'user_id',
    'currency',
    'location_mode',
    'city_name',
    'city_lat',
    'city_lon',
    'reminder_time',
  ],
  items: [
    'user_id',
    'category',
    'color',
    'warmth',
    'occasions',
    'brand',
    'price',
    'purchase_date',
    'notes',
    'original_photo_path',
    'cutout_photo_path',
    'updated_at',
    'deleted_at',
    'request_id',
  ],
  outfits: ['user_id', 'name', 'updated_at', 'deleted_at'],
  outfit_items: ['user_id', 'outfit_id', 'item_id'],
  wear_logs: ['user_id', 'worn_on', 'outfit_id', 'source'],
  wear_log_items: ['user_id', 'wear_log_id', 'item_id'],
  suggestion_feedback: ['user_id', 'item_ids', 'action', 'occasion'],
};

describe('tables', () => {
  it('has exactly the tables in the data model', async () => {
    const rows = await sql`
      select table_name from information_schema.tables
      where table_schema = 'public' order by table_name`;

    expect(rows.map((row) => row.table_name)).toEqual([...tables]);
  });

  it.each(tables)('%s has the columns in the data model', async (table) => {
    const rows = await sql`
      select column_name from information_schema.columns
      where table_schema = 'public' and table_name = ${table}`;

    expect(rows.map((row) => row.column_name).sort()).toEqual(
      ['id', 'created_at', ...expectedColumns[table]].sort(),
    );
  });
});

describe('foreign keys', () => {
  it.each(tables)('%s rejects an unknown user', async (table) => {
    await expect(
      sql`update ${sql(table)} set user_id = gen_random_uuid() where id = ${ids[table]}`,
    ).rejects.toMatchObject({ code: '23503' });
  });

  it.each([
    ['outfit_items', 'item_id', 'items'],
    ['outfit_items', 'outfit_id', 'outfits'],
    ['wear_log_items', 'item_id', 'items'],
    ['wear_log_items', 'wear_log_id', 'wear_logs'],
    ['wear_logs', 'outfit_id', 'outfits'],
  ] as const)("%s.%s cannot point at another user's record", async (table, column, target) => {
    await expect(
      sql`update ${sql(table)} set ${sql(column)} = ${otherIds[target]} where id = ${ids[table]}`,
    ).rejects.toMatchObject({ code: '23503' });
  });

  it('keeps an item that is in wear history', async () => {
    await expect(sql`delete from items where id = ${ids.items}`).rejects.toMatchObject({
      code: '23503',
    });
  });

  it('removes every row when the account is deleted', async () => {
    const user = await createUser();
    await createRecords(sql, user.id);

    await deleteUser(user.id);

    for (const table of tables) {
      const rows = await sql`select 1 from ${sql(table)} where user_id = ${user.id}`;
      expect(rows, table).toHaveLength(0);
    }
  });
});

describe('value checks', () => {
  it.each([
    ['profiles', 'currency', 'euro'],
    ['profiles', 'location_mode', 'gps'],
    ['profiles', 'city_lat', 91],
    ['profiles', 'city_lon', -181],
    ['profiles', 'city_name', 'Athens'],
    ['items', 'category', 'hat'],
    ['items', 'color', 'teal'],
    ['items', 'warmth', 'hot'],
    ['items', 'occasions', []],
    ['items', 'occasions', ['party']],
    ['items', 'occasions', [null]],
    ['items', 'price', -1],
    ['items', 'original_photo_path', ''],
    ['wear_logs', 'source', 'import'],
    ['suggestion_feedback', 'item_ids', []],
    ['suggestion_feedback', 'action', 'liked'],
    ['suggestion_feedback', 'occasion', 'party'],
  ] as const)('%s rejects %s = %j', async (table, column, value) => {
    await expect(
      sql`update ${sql(table)} set ${sql(column)} = ${value as string} where id = ${ids[table]}`,
    ).rejects.toMatchObject({ code: '23514' });
  });

  it.each([
    ['outfit_items', 'outfit_id', 'outfits'],
    ['wear_log_items', 'wear_log_id', 'wear_logs'],
  ] as const)('%s rejects the same item twice', async (table, parent, parentTable) => {
    await expect(
      sql`insert into ${sql(table)} (user_id, ${sql(parent)}, item_id)
          values (${userId}, ${ids[parentTable]}, ${ids.items})`,
    ).rejects.toMatchObject({ code: '23505' });
  });

  it('allows one profile per user', async () => {
    await expect(sql`insert into profiles (user_id) values (${userId})`).rejects.toMatchObject({
      code: '23505',
    });
  });
});

describe('indexes', () => {
  it.each([
    ['items', '(user_id, created_at DESC, id DESC)'],
    ['outfits', '(user_id, created_at DESC, id DESC)'],
    ['wear_logs', '(user_id, worn_on DESC, id DESC)'],
    ['suggestion_feedback', '(user_id, created_at DESC)'],
    ['outfit_items', '(item_id)'],
    ['wear_log_items', '(item_id)'],
  ])('%s is indexed on %s', async (table, columns) => {
    const rows = await sql`
      select indexdef from pg_indexes where schemaname = 'public' and tablename = ${table}`;

    expect(rows.map((row) => row.indexdef as string).join('\n')).toContain(`btree ${columns}`);
  });
});
