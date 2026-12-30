import { randomUUID } from 'node:crypto';
import { errorResponseSchema, itemListSchema, itemSchema, type Item } from '@wardrobe/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connect, serviceClient } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { expectOwnerOnly } from './testing/ownership';
import { createTwoUsers, deleteUsers, type SignedInUser, type UserPair } from './testing/users';

const sql = connect();
let users: UserPair;
let app: TestApp;
const uploaded: string[] = [];
const photos = { owner: '', ownerCutout: '', other: '' };

const uploadPhoto = async (user: SignedInUser) => {
  const path = `${user.id}/${randomUUID()}.png`;
  const { error } = await serviceClient()
    .storage.from('photos')
    .upload(path, new Uint8Array(8), { contentType: 'image/png' });
  if (error) throw error;
  uploaded.push(path);
  return path;
};

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp({ rateLimit: 10_000 });
  photos.owner = await uploadPhoto(users.owner);
  photos.ownerCutout = await uploadPhoto(users.owner);
  photos.other = await uploadPhoto(users.other);
});

beforeEach(async () => {
  const ids = [users.owner.id, users.other.id];
  await sql`delete from wear_logs where user_id in ${sql(ids)}`;
  await sql`delete from items where user_id in ${sql(ids)}`;
});

afterAll(async () => {
  await app.close();
  await serviceClient().storage.from('photos').remove(uploaded);
  await deleteUsers(users);
  await sql.end();
});

const newItem = (changes: object = {}) => ({
  category: 'top',
  color: 'navy',
  warmth: 'light',
  occasions: ['work'],
  originalPhotoPath: photos.owner,
  ...changes,
});

const post = (payload: object, user = users.owner) =>
  app.inject({ method: 'POST', url: '/v1/items', headers: user.headers, payload });

const create = async (changes: object = {}) => {
  const response = await post(newItem(changes));
  expect(response.statusCode).toBe(201);
  return itemSchema.parse(response.json());
};

const request = (method: 'GET' | 'PATCH' | 'DELETE', id: string, payload?: object) =>
  app.inject({ method, url: `/v1/items/${id}`, headers: users.owner.headers, payload });

const list = async (query: Record<string, string> = {}, user = users.owner) => {
  const response = await app.inject({
    method: 'GET',
    url: '/v1/items',
    query,
    headers: user.headers,
  });
  expect(response.statusCode).toBe(200);
  return itemListSchema.parse(response.json());
};

const ids = (items: Pick<Item, 'id'>[]) => items.map(({ id }) => id);

const listedIds = async (query: Record<string, string> = {}) => ids((await list(query)).items);

const allPages = async (query: Record<string, string>) => {
  const found: string[] = [];
  let cursor: string | null = null;
  do {
    const page: Awaited<ReturnType<typeof list>> = await list({
      ...query,
      ...(cursor && { cursor }),
    });
    expect(page.items.length).toBeLessThanOrEqual(Number(query.limit));
    found.push(...ids(page.items));
    cursor = page.nextCursor;
  } while (cursor);
  return found;
};

const fieldsOf = (response: { statusCode: number; json: () => unknown }) => {
  expect(response.statusCode).toBe(400);
  return errorResponseSchema.parse(response.json()).error.fields;
};

const createdAt = async (item: Item, time: string) => {
  await sql`update items set created_at = ${time} where id = ${item.id}`;
};

const wear = async (item: Item, wornOn: string) => {
  const [log] = await sql`
    insert into wear_logs (user_id, worn_on, source)
    values (${users.owner.id}, ${wornOn}, 'manual') returning id`;
  await sql`
    insert into wear_log_items (user_id, wear_log_id, item_id)
    values (${users.owner.id}, ${log!.id}, ${item.id})`;
};

describe('creating and reading items', () => {
  it('saves the required fields and leaves the rest empty', async () => {
    const item = await create();

    expect(item).toMatchObject({
      ...newItem(),
      cutoutPhotoPath: null,
      brand: null,
      price: null,
      purchaseDate: null,
      notes: null,
      deletedAt: null,
    });
    expect((await request('GET', item.id)).json()).toEqual(item);
  });

  it('saves every detail', async () => {
    const details = {
      cutoutPhotoPath: photos.ownerCutout,
      brand: 'Acme',
      price: 1234567.89,
      purchaseDate: '2026-02-28',
      notes: 'Bought on sale',
      occasions: ['work', 'formal'],
    };

    const item = await create(details);

    expect(item).toMatchObject(details);
    expect((await request('GET', item.id)).json()).toEqual(item);
  });

  it('never takes the user from the request', async () => {
    const response = await post(newItem({ userId: users.other.id }));

    expect(fieldsOf(response)).toEqual({ userId: 'Unknown field' });
    expect((await list({}, users.other)).items).toEqual([]);
  });

  it('reports each invalid field', async () => {
    const response = await post(newItem({ category: 'hat', occasions: [], price: -1 }));

    expect(Object.keys(fieldsOf(response)!).sort()).toEqual(['category', 'occasions', 'price']);
  });

  it.each([randomUUID(), 'not-an-id'])('returns 404 for the item %s', async (id) => {
    for (const method of ['GET', 'PATCH', 'DELETE'] as const) {
      const response = await request(method, id, method === 'PATCH' ? {} : undefined);

      expect(response.statusCode).toBe(404);
    }
  });
});

describe('retrying a create', () => {
  const retried = async (changes: object, requestId: string, user = users.owner) => {
    const response = await post(newItem({ ...changes, requestId }), user);
    expect(response.statusCode).toBe(201);
    return itemSchema.parse(response.json());
  };

  it('keeps one item when the same request is repeated', async () => {
    const requestId = randomUUID();

    const first = await retried({}, requestId);
    const second = await retried({}, requestId);

    expect(second.id).toBe(first.id);
    expect(await listedIds()).toEqual([first.id]);
  });

  it('saves the latest values, including cleared ones', async () => {
    const requestId = randomUUID();
    const first = await retried(
      { brand: 'Acme', price: 10, cutoutPhotoPath: photos.ownerCutout },
      requestId,
    );

    const second = await retried({ color: 'red', notes: 'Soft' }, requestId);

    expect(second).toMatchObject({
      id: first.id,
      createdAt: first.createdAt,
      color: 'red',
      notes: 'Soft',
      brand: null,
      price: null,
      cutoutPhotoPath: null,
    });
    expect((await list()).items).toEqual([second]);
  });

  it('creates one item for identical requests that arrive together', async () => {
    const requestId = randomUUID();

    const saved = await Promise.all(Array.from({ length: 8 }, () => retried({}, requestId)));

    expect(new Set(ids(saved)).size).toBe(1);
    expect(await listedIds()).toEqual([saved[0]!.id]);
  });

  it.each([
    ['different request IDs', () => ({ requestId: randomUUID() })],
    ['no request ID', () => ({})],
  ])('adds two items with the same details and %s', async (_name, request) => {
    const first = await create(request());
    const second = await create(request());

    expect(second.id).not.toBe(first.id);
    expect(await listedIds()).toHaveLength(2);
  });

  it('keeps the same request ID of two users apart', async () => {
    const requestId = randomUUID();
    const mine = await retried({ brand: 'Mine' }, requestId);

    const theirs = await retried(
      { brand: 'Theirs', originalPhotoPath: photos.other },
      requestId,
      users.other,
    );

    expect(theirs.id).not.toBe(mine.id);
    expect(theirs.brand).toBe('Theirs');
    expect((await list()).items).toEqual([mine]);
    expect(ids((await list({}, users.other)).items)).toEqual([theirs.id]);
  });

  it('puts a since deleted item back in the closet', async () => {
    const requestId = randomUUID();
    const first = await retried({}, requestId);
    await request('DELETE', first.id);

    const second = await retried({}, requestId);

    expect(second).toMatchObject({ id: first.id, deletedAt: null });
    expect(await listedIds()).toEqual([first.id]);
  });

  it('rejects a request ID that is not a UUID', async () => {
    const response = await post(newItem({ requestId: 'again' }));

    expect(Object.keys(fieldsOf(response)!)).toEqual(['requestId']);
  });

  it('does not let an update change the request ID', async () => {
    const item = await create();

    const response = await request('PATCH', item.id, { requestId: randomUUID() });

    expect(fieldsOf(response)).toEqual({ requestId: 'Unknown field' });
  });
});

describe('updating items', () => {
  it('changes only the fields sent', async () => {
    const item = await create({ brand: 'Acme', notes: 'Soft', price: 10 });

    const response = await request('PATCH', item.id, { color: 'red', notes: null });
    const updated = itemSchema.parse(response.json());

    expect(response.statusCode).toBe(200);
    expect(updated).toEqual({
      ...item,
      color: 'red',
      notes: null,
      updatedAt: updated.updatedAt,
    });
    expect(Date.parse(updated.updatedAt)).toBeGreaterThan(Date.parse(item.updatedAt));
    expect((await request('GET', item.id)).json()).toEqual(updated);
  });

  it('changes nothing for an empty update', async () => {
    const item = await create();

    expect((await request('PATCH', item.id, {})).json()).toEqual(item);
  });

  it('replaces and removes photos', async () => {
    const item = await create({ cutoutPhotoPath: photos.ownerCutout });

    const response = await request('PATCH', item.id, {
      originalPhotoPath: photos.ownerCutout,
      cutoutPhotoPath: null,
    });

    expect(response.json()).toMatchObject({
      originalPhotoPath: photos.ownerCutout,
      cutoutPhotoPath: null,
    });
  });

  it('rejects invalid fields', async () => {
    const item = await create();

    const response = await request('PATCH', item.id, { warmth: 'hot', userId: users.other.id });

    expect(Object.keys(fieldsOf(response)!).sort()).toEqual(['userId', 'warmth']);
    expect((await request('GET', item.id)).json()).toEqual(item);
  });
});

describe('photo paths', () => {
  const rejected = [
    ['another user’s photo', () => photos.other],
    ['a file that does not exist', () => `${users.owner.id}/${randomUUID()}.png`],
    ['a path outside the user’s folder', () => 'photo.png'],
    ['a path that climbs out', () => `${users.owner.id}/../${photos.other}`],
  ] as const;

  it.each(rejected)('rejects %s', async (_name, path) => {
    const item = await create();

    for (const field of ['originalPhotoPath', 'cutoutPhotoPath']) {
      const created = await post(newItem({ [field]: path() }));
      const updated = await request('PATCH', item.id, { [field]: path() });

      expect(Object.keys(fieldsOf(created)!)).toEqual([field]);
      expect(Object.keys(fieldsOf(updated)!)).toEqual([field]);
    }
    expect((await list()).items).toEqual([item]);
  });

  it('does not reveal whether another user’s photo exists', async () => {
    const existing = await post(newItem({ originalPhotoPath: photos.other }));
    const missing = await post(newItem({ originalPhotoPath: `${users.other.id}/missing.png` }));

    expect(existing.json()).toEqual(missing.json());
  });
});

describe('ownership', () => {
  it.each(['GET', 'PATCH', 'DELETE'] as const)('limits %s to the owner', async (method) => {
    const item = await create();

    await expectOwnerOnly(app, users, {
      method,
      url: `/v1/items/${item.id}`,
      ...(method === 'PATCH' && { payload: { originalPhotoPath: photos.owner } }),
    });
  });

  it.each(['GET', 'POST'] as const)('needs a token to %s the list', async (method) => {
    const response = await app.inject({ method, url: '/v1/items' });

    expect(response.statusCode).toBe(401);
  });

  it('lists only the signed-in user’s items', async () => {
    const mine = await create({ brand: 'Acme' });
    const theirs = itemSchema.parse(
      (await post(newItem({ originalPhotoPath: photos.other }), users.other)).json(),
    );

    expect(await listedIds()).toEqual([mine.id]);
    expect(await listedIds({ q: 'acme' })).toEqual([mine.id]);
    expect(ids((await list({}, users.other)).items)).toEqual([theirs.id]);
  });
});

describe('wear figures', () => {
  it('reports an item that was never worn', async () => {
    const item = await create();

    expect(item).toMatchObject({ timesWorn: 0, lastWorn: null });
  });

  it('counts each date once and reports the latest one', async () => {
    const item = await create();
    await wear(item, '2026-06-10');
    await wear(item, '2026-06-10');
    await wear(item, '2026-03-10');
    const worn = { timesWorn: 2, lastWorn: '2026-06-10' };

    expect((await request('GET', item.id)).json()).toMatchObject(worn);
    expect((await list()).items).toMatchObject([worn]);
    expect((await request('PATCH', item.id, { notes: 'Warm' })).json()).toMatchObject(worn);
  });

  it('does not count the wears of other items', async () => {
    const worn = await create();
    const unworn = await create();
    await wear(worn, '2026-06-10');

    expect((await request('GET', unworn.id)).json()).toMatchObject({
      timesWorn: 0,
      lastWorn: null,
    });
  });
});

describe('deleting items', () => {
  it('removes the item from lists but keeps it for wear history', async () => {
    const item = await create({ brand: 'Acme' });
    await wear(item, '2026-03-01');

    const response = await request('DELETE', item.id);

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe('');
    expect(await listedIds()).toEqual([]);
    expect(await listedIds({ q: 'acme' })).toEqual([]);
    expect(await listedIds({ sort: 'least_recently_worn' })).toEqual([]);
    const kept = itemSchema.parse((await request('GET', item.id)).json());
    expect(kept).toMatchObject({ id: item.id, originalPhotoPath: photos.owner });
    expect(kept.deletedAt).not.toBeNull();
    expect(await sql`select 1 from wear_log_items where item_id = ${item.id}`).toHaveLength(1);
    expect(await sql`select 1 from storage.objects where name = ${photos.owner}`).toHaveLength(1);
  });

  it('cannot change or delete a deleted item again', async () => {
    const item = await create();
    await request('DELETE', item.id);

    expect((await request('PATCH', item.id, { color: 'red' })).statusCode).toBe(404);
    expect((await request('DELETE', item.id)).statusCode).toBe(404);
  });
});

describe('searching and filtering', () => {
  it('searches brand and notes without regard to case', async () => {
    const brand = await create({ brand: 'Blue Harbour' });
    const notes = await create({ notes: 'From the harbour market' });
    await create({ brand: 'Other' });

    expect(await listedIds({ q: 'HARBOUR' })).toEqual([notes.id, brand.id]);
    expect(await listedIds({ q: 'nothing' })).toEqual([]);
    expect(await listedIds({ q: ' ' })).toHaveLength(3);
  });

  it.each(['%', '_', '\\'])('searches for %s literally', async (character) => {
    const match = await create({ notes: `a ${character} b` });
    await create({ notes: 'plain' });

    expect(await listedIds({ q: character })).toEqual([match.id]);
  });

  it('filters by each field and combines them', async () => {
    const shirt = await create();
    const coat = await create({
      category: 'outer',
      color: 'brown',
      warmth: 'warm',
      occasions: ['casual', 'formal'],
    });

    expect(await listedIds({ category: 'outer' })).toEqual([coat.id]);
    expect(await listedIds({ color: 'navy' })).toEqual([shirt.id]);
    expect(await listedIds({ warmth: 'warm' })).toEqual([coat.id]);
    expect(await listedIds({ occasion: 'formal' })).toEqual([coat.id]);
    expect(await listedIds({ category: 'outer', occasion: 'work' })).toEqual([]);
  });

  it.each(['category', 'color', 'warmth', 'occasion', 'sort', 'limit', 'cursor', 'unknown'])(
    'rejects an invalid %s',
    async (field) => {
      const response = await app.inject({
        method: 'GET',
        url: '/v1/items',
        query: { [field]: 'wrong' },
        headers: users.owner.headers,
      });

      expect(Object.keys(fieldsOf(response)!)).toEqual([field]);
    },
  );
});

describe('sorting and pagination', () => {
  const createAt = async (time: string, changes: object = {}) => {
    const item = await create(changes);
    await createdAt(item, time);
    return item;
  };

  it('returns an empty page without a cursor', async () => {
    expect(await list()).toEqual({ items: [], nextCursor: null });
  });

  it('pages through items newest first, including equal and near-equal times', async () => {
    const oldest = await createAt('2026-01-01T10:00:00.000001Z');
    const older = await createAt('2026-01-01T10:00:00.000002Z');
    const twins = [await createAt('2026-02-01T10:00:00Z'), await createAt('2026-02-01T10:00:00Z')];
    const expected = [...ids(twins).sort().reverse(), older.id, oldest.id];

    expect(await listedIds()).toEqual(expected);
    expect(await allPages({ limit: '1' })).toEqual(expected);
    expect((await list({ limit: '4' })).nextCursor).toBeNull();
  });

  it('sorts never-worn items first, then by the latest wear date', async () => {
    const wornLately = await createAt('2026-01-01T00:00:00Z');
    const wornLongAgo = await createAt('2026-01-02T00:00:00Z');
    const neverOld = await createAt('2026-01-03T00:00:00Z');
    const neverNew = await createAt('2026-01-04T00:00:00Z');
    await wear(wornLately, '2026-01-10');
    await wear(wornLately, '2026-06-10');
    await wear(wornLongAgo, '2026-03-10');
    const expected = ids([neverOld, neverNew, wornLongAgo, wornLately]);

    expect(await listedIds({ sort: 'least_recently_worn' })).toEqual(expected);
    expect(await allPages({ sort: 'least_recently_worn', limit: '1' })).toEqual(expected);
  });

  it('keeps filters and search across pages', async () => {
    const first = await createAt('2026-01-01T00:00:00Z', { brand: 'Acme' });
    await createAt('2026-01-02T00:00:00Z');
    const last = await createAt('2026-01-03T00:00:00Z', { brand: 'Acme' });

    expect(await allPages({ q: 'acme', category: 'top', limit: '1' })).toEqual(ids([last, first]));
  });

  it('rejects a cursor from another sort order', async () => {
    await create();
    await create();
    const { nextCursor } = await list({ limit: '1' });

    const response = await app.inject({
      method: 'GET',
      url: '/v1/items',
      query: { sort: 'least_recently_worn', cursor: nextCursor! },
      headers: users.owner.headers,
    });

    expect(Object.keys(fieldsOf(response)!)).toEqual(['cursor']);
  });

  it.each([
    { sort: 'newest', createdAt: 'yesterday', id: randomUUID() },
    { sort: 'newest', createdAt: '0000-01-01T00:00:00Z', id: randomUUID() },
    { sort: 'newest', createdAt: '2026-01-01T00:00:00Z', id: 'x' },
  ])('rejects the forged cursor %j', async (cursor) => {
    const response = await app.inject({
      method: 'GET',
      url: '/v1/items',
      query: { cursor: Buffer.from(JSON.stringify(cursor)).toString('base64url') },
      headers: users.owner.headers,
    });

    expect(Object.keys(fieldsOf(response)!)).toEqual(['cursor']);
  });
});
