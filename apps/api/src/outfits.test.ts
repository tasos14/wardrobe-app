import { randomUUID } from 'node:crypto';
import {
  errorResponseSchema,
  outfitListSchema,
  outfitSchema,
  type Category,
  type Occasion,
} from '@wardrobe/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connect } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { expectOwnerOnly } from './testing/ownership';
import { createTwoUsers, deleteUsers, type SignedInUser, type UserPair } from './testing/users';

const sql = connect();
let users: UserPair;
let app: TestApp;

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp({ rateLimit: 10_000 });
});

beforeEach(async () => {
  const ids = [users.owner.id, users.other.id];
  await sql`delete from wear_logs where user_id in ${sql(ids)}`;
  await sql`delete from outfits where user_id in ${sql(ids)}`;
  await sql`delete from items where user_id in ${sql(ids)}`;
});

afterAll(async () => {
  await app.close();
  await deleteUsers(users);
  await sql.end();
});

const item = async (
  category: Category,
  occasions: Occasion[] = ['work'],
  user: SignedInUser = users.owner,
) => {
  const [row] = await sql`
    insert into items (user_id, category, color, warmth, occasions, original_photo_path)
    values (${user.id}, ${category}, 'navy', 'light', ${occasions}, 'photo.png') returning id`;
  return row!.id as string;
};

const basics = async (occasions: Occasion[] = ['work'], user: SignedInUser = users.owner) => [
  await item('top', occasions, user),
  await item('bottom', occasions, user),
  await item('shoes', occasions, user),
];

const post = (payload: object, user = users.owner) =>
  app.inject({ method: 'POST', url: '/v1/outfits', headers: user.headers, payload });

const create = async (payload: object, user = users.owner) => {
  const response = await post(payload, user);
  expect(response.statusCode).toBe(201);
  return outfitSchema.parse(response.json());
};

const request = (method: 'GET' | 'PATCH' | 'DELETE', id: string, payload?: object) =>
  app.inject({ method, url: `/v1/outfits/${id}`, headers: users.owner.headers, payload });

const find = async (id: string) => outfitSchema.parse((await request('GET', id)).json());

const list = async (query: Record<string, string> = {}, user = users.owner) => {
  const response = await app.inject({
    method: 'GET',
    url: '/v1/outfits',
    query,
    headers: user.headers,
  });
  expect(response.statusCode).toBe(200);
  return outfitListSchema.parse(response.json());
};

const ids = (records: { id: string }[]) => records.map(({ id }) => id);

const listedIds = async (query: Record<string, string> = {}) => ids((await list(query)).outfits);

const fieldsOf = (response: { statusCode: number; json: () => unknown }) => {
  expect(response.statusCode).toBe(400);
  return errorResponseSchema.parse(response.json()).error.fields;
};

const deleteItem = async (id: string) => {
  const response = await app.inject({
    method: 'DELETE',
    url: `/v1/items/${id}`,
    headers: users.owner.headers,
  });
  expect(response.statusCode).toBe(204);
};

describe('creating and reading outfits', () => {
  it('saves a named outfit with its items', async () => {
    const [top, bottom, shoes] = await basics();

    const outfit = await create({ name: 'Office', itemIds: [shoes, bottom, top] });

    expect(outfit).toMatchObject({ name: 'Office', incomplete: false, deletedAt: null });
    expect(ids(outfit.items)).toEqual([top, bottom, shoes]);
    expect(await find(outfit.id)).toEqual(outfit);
    expect((await list()).outfits).toEqual([outfit]);
  });

  it('saves a one-piece outfit without a name, with layers and accessories', async () => {
    const itemIds = [
      await item('one_piece'),
      await item('outer'),
      await item('outer'),
      await item('shoes'),
      await item('accessory'),
      await item('accessory'),
    ];

    const outfit = await create({ itemIds });

    expect(outfit.name).toBeNull();
    expect(ids(outfit.items).sort()).toEqual([...itemIds].sort());
  });

  it('never takes the user from the request', async () => {
    const response = await post({ itemIds: await basics(), userId: users.other.id });

    expect(fieldsOf(response)).toEqual({ userId: 'Unknown field' });
  });
});

describe('validity', () => {
  const invalid: [string, Category[]][] = [
    ['no top', ['bottom', 'shoes']],
    ['no bottom', ['top', 'shoes']],
    ['two tops', ['top', 'top', 'bottom', 'shoes']],
    ['two bottoms', ['top', 'bottom', 'bottom', 'shoes']],
    ['two one-pieces', ['one_piece', 'one_piece', 'shoes']],
    ['a one-piece with a top', ['one_piece', 'top', 'shoes']],
    ['a one-piece with a bottom', ['one_piece', 'bottom', 'shoes']],
    ['no shoes', ['one_piece']],
    ['two pairs of shoes', ['one_piece', 'shoes', 'shoes']],
  ];

  it.each(invalid)('rejects %s when creating and changing', async (_name, categories) => {
    const outfit = await create({ itemIds: await basics() });
    const itemIds = await Promise.all(categories.map((category) => item(category)));

    expect(Object.keys(fieldsOf(await post({ itemIds }))!)).toEqual(['itemIds']);
    expect(Object.keys(fieldsOf(await request('PATCH', outfit.id, { itemIds }))!)).toEqual([
      'itemIds',
    ]);
    expect((await list()).outfits).toEqual([outfit]);
  });

  it('rejects an item that appears twice', async () => {
    const itemIds = await basics();

    const response = await post({ itemIds: [...itemIds, itemIds[0]] });

    expect(Object.keys(fieldsOf(response)!)).toEqual(['itemIds']);
  });
});

describe('item ownership', () => {
  const unusable = [
    ['another user’s item', () => item('accessory', ['work'], users.other)],
    ['an item that does not exist', () => Promise.resolve(randomUUID())],
    [
      'a deleted item',
      async () => {
        const id = await item('accessory');
        await deleteItem(id);
        return id;
      },
    ],
  ] as const;

  it.each(unusable)('rejects %s when creating and changing', async (_name, unusableId) => {
    const outfit = await create({ itemIds: await basics() });
    const itemIds = [...(await basics()), await unusableId()];

    const created = await post({ itemIds });
    const changed = await request('PATCH', outfit.id, { name: 'Changed', itemIds });

    expect(fieldsOf(created)).toEqual({ itemIds: 'Unknown item' });
    expect(fieldsOf(changed)).toEqual({ itemIds: 'Unknown item' });
    expect((await list()).outfits).toEqual([outfit]);
  });
});

describe('changing outfits', () => {
  it('renames, replaces items and clears the name', async () => {
    const outfit = await create({ name: 'Office', itemIds: await basics() });
    const itemIds = [await item('one_piece'), await item('shoes')];

    const changed = outfitSchema.parse(
      (await request('PATCH', outfit.id, { name: 'Evening', itemIds })).json(),
    );
    expect(changed).toMatchObject({ name: 'Evening', createdAt: outfit.createdAt });
    expect(ids(changed.items)).toEqual(itemIds);
    expect(Date.parse(changed.updatedAt)).toBeGreaterThan(Date.parse(outfit.updatedAt));

    const cleared = outfitSchema.parse((await request('PATCH', outfit.id, { name: null })).json());
    expect(cleared.name).toBeNull();
    expect(ids(cleared.items)).toEqual(itemIds);
  });

  it('changes nothing for an empty change', async () => {
    const outfit = await create({ itemIds: await basics() });

    expect((await request('PATCH', outfit.id, {})).json()).toEqual(outfit);
  });

  it('leaves past wear logs as they were', async () => {
    const itemIds = await basics();
    const outfit = await create({ itemIds });
    const [log] = await sql`
      insert into wear_logs (user_id, worn_on, outfit_id, source)
      values (${users.owner.id}, '2026-03-01', ${outfit.id}, 'outfit') returning id`;
    await sql`
      insert into wear_log_items (user_id, wear_log_id, item_id)
      values (${users.owner.id}, ${log!.id}, ${itemIds[0]!})`;

    await request('PATCH', outfit.id, {
      itemIds: [await item('one_piece'), await item('shoes')],
    });
    await request('DELETE', outfit.id);

    const logged = await sql`select item_id from wear_log_items where wear_log_id = ${log!.id}`;
    expect(logged.map((row) => row.item_id)).toEqual([itemIds[0]]);
  });
});

describe('incomplete outfits', () => {
  it('marks an outfit holding a deleted item, until the piece is replaced', async () => {
    const [top, bottom, shoes] = await basics();
    const accessory = await item('accessory');
    const outfit = await create({ itemIds: [top, bottom, shoes, accessory] });
    const untouched = await create({ itemIds: await basics() });

    await deleteItem(accessory);

    const marked = await find(outfit.id);
    expect(marked.incomplete).toBe(true);
    expect(marked.items.find(({ id }) => id === accessory)?.deletedAt).not.toBeNull();
    expect((await list()).outfits.map(({ id, incomplete }) => [id, incomplete])).toEqual([
      [untouched.id, false],
      [outfit.id, true],
    ]);
    const renamed = await request('PATCH', outfit.id, { name: 'Still incomplete' });
    expect(renamed.json()).toMatchObject({ incomplete: true });

    const fixed = await request('PATCH', outfit.id, { itemIds: [top, bottom, shoes] });
    expect(fixed.json()).toMatchObject({ incomplete: false });
  });

  it('marks an outfit whose item changed to a category that no longer fits', async () => {
    const [top, bottom, shoes] = await basics();
    const outfit = await create({ itemIds: [top, bottom, shoes] });

    await sql`update items set category = 'outer' where id = ${bottom!}`;

    expect((await find(outfit.id)).incomplete).toBe(true);
  });
});

describe('deleting outfits', () => {
  it('leaves the list but remains readable for wear history', async () => {
    const outfit = await create({ name: 'Office', itemIds: await basics() });

    const response = await request('DELETE', outfit.id);

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe('');
    expect(await listedIds()).toEqual([]);
    const kept = await find(outfit.id);
    expect(kept.deletedAt).not.toBeNull();
    expect(kept.items).toEqual(outfit.items);
    expect((await request('PATCH', outfit.id, { name: 'x' })).statusCode).toBe(404);
    expect((await request('DELETE', outfit.id)).statusCode).toBe(404);
  });
});

describe('ownership', () => {
  it.each(['GET', 'PATCH', 'DELETE'] as const)('limits %s to the owner', async (method) => {
    const outfit = await create({ itemIds: await basics() });

    await expectOwnerOnly(app, users, {
      method,
      url: `/v1/outfits/${outfit.id}`,
      ...(method === 'PATCH' && { payload: { name: 'Mine' } }),
    });
  });

  it('returns 404 when another user sends their own items to change an outfit', async () => {
    const outfit = await create({ itemIds: await basics() });

    const response = await app.inject({
      method: 'PATCH',
      url: `/v1/outfits/${outfit.id}`,
      headers: users.other.headers,
      payload: { itemIds: await basics(['work'], users.other) },
    });

    expect(response.statusCode).toBe(404);
    expect(await find(outfit.id)).toEqual(outfit);
  });

  it.each(['GET', 'POST'] as const)('needs a token to %s the list', async (method) => {
    const response = await app.inject({ method, url: '/v1/outfits' });

    expect(response.statusCode).toBe(401);
  });

  it('lists only the signed-in user’s outfits', async () => {
    const mine = await create({ itemIds: await basics() });
    const theirs = await create({ itemIds: await basics(['work'], users.other) }, users.other);

    expect(await listedIds()).toEqual([mine.id]);
    expect(await listedIds({ occasion: 'work' })).toEqual([mine.id]);
    expect(ids((await list({}, users.other)).outfits)).toEqual([theirs.id]);
  });

  it('returns 404 for an id that is not a uuid', async () => {
    expect((await request('GET', 'nope')).statusCode).toBe(404);
  });
});

describe('filtering by occasion', () => {
  it('needs every piece except accessories to suit it', async () => {
    const formal = await create({ itemIds: await basics(['formal', 'work']) });
    const withCasualAccessory = await create({
      itemIds: [...(await basics(['formal'])), await item('accessory', ['casual'])],
    });
    const withCasualShoes = await create({
      itemIds: [
        await item('one_piece', ['formal']),
        await item('shoes', ['casual']),
        await item('accessory', ['formal']),
      ],
    });
    await create({
      itemIds: [...(await basics(['formal'])), await item('outer', ['sport'])],
    });

    expect(await listedIds({ occasion: 'formal' })).toEqual([withCasualAccessory.id, formal.id]);
    expect(await listedIds({ occasion: 'work' })).toEqual([formal.id]);
    expect(await listedIds({ occasion: 'casual' })).toEqual([]);
    expect(await listedIds()).toContain(withCasualShoes.id);
  });
});

describe('pagination', () => {
  it('pages newest first, keeping the occasion filter', async () => {
    const itemIds = await basics();
    const oldest = await create({ itemIds });
    await create({ itemIds: await basics(['sport']) });
    const middle = await create({ itemIds });
    const newest = await create({ itemIds });

    const first = await list({ occasion: 'work', limit: '2' });
    const second = await list({ occasion: 'work', limit: '2', cursor: first.nextCursor! });

    expect(ids(first.outfits)).toEqual([newest.id, middle.id]);
    expect(ids(second.outfits)).toEqual([oldest.id]);
    expect(second.nextCursor).toBeNull();
  });

  it.each(['occasion', 'limit', 'cursor', 'unknown'])('rejects an invalid %s', async (field) => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/outfits',
      query: { [field]: 'wrong' },
      headers: users.owner.headers,
    });

    expect(Object.keys(fieldsOf(response)!)).toEqual([field]);
  });
});
