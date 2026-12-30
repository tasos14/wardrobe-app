import { randomUUID } from 'node:crypto';
import {
  dateAtOffset,
  errorResponseSchema,
  itemSchema,
  outfitSchema,
  wearLogListSchema,
  wearLogSchema,
  type Category,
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

const item = async (category: Category, user: SignedInUser = users.owner) => {
  const [row] = await sql`
    insert into items (user_id, category, color, warmth, occasions, original_photo_path)
    values (${user.id}, ${category}, 'navy', 'light', ${['work']}, 'photo.png') returning id`;
  return row!.id as string;
};

const basics = async (user: SignedInUser = users.owner) => [
  await item('top', user),
  await item('bottom', user),
  await item('shoes', user),
];

const call = (
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  payload?: object,
  user: SignedInUser = users.owner,
) => app.inject({ method, url, payload, headers: user.headers });

const saveOutfit = async (itemIds: string[], user = users.owner) => {
  const response = await call('POST', '/v1/outfits', { itemIds }, user);
  expect(response.statusCode).toBe(201);
  return outfitSchema.parse(response.json());
};

const today = () => dateAtOffset(new Date(), 0);

const daysFromToday = (days: number) =>
  dateAtOffset(new Date(Date.now() + days * 24 * 60 * 60 * 1000), 0);

const manual = (itemIds: string[], wornOn = today()) => ({
  source: 'manual',
  itemIds,
  wornOn,
  utcOffsetMinutes: 0,
});

const fromOutfit = (outfitId: string, wornOn = today()) => ({
  source: 'outfit',
  outfitId,
  wornOn,
  utcOffsetMinutes: 0,
});

const log = async (payload: object, user = users.owner) => {
  const response = await call('POST', '/v1/wear-logs', payload, user);
  expect(response.statusCode).toBe(201);
  return wearLogSchema.parse(response.json());
};

const change = (id: string, payload: object) => call('PATCH', `/v1/wear-logs/${id}`, payload);

const history = async (query: Record<string, string> = {}, user = users.owner) => {
  const search = new URLSearchParams(query).toString();
  const response = await call('GET', `/v1/wear-logs?${search}`, undefined, user);
  expect(response.statusCode).toBe(200);
  return wearLogListSchema.parse(response.json());
};

const ids = (records: { id: string }[]) => records.map(({ id }) => id);

const itemIdsOf = (wearLog: { items: { id: string }[] }) => ids(wearLog.items).sort();

const sorted = (values: string[]) => [...values].sort();

const fieldsOf = (response: { statusCode: number; json: () => unknown }) => {
  expect(response.statusCode).toBe(400);
  return errorResponseSchema.parse(response.json()).error.fields;
};

const readItem = async (id: string) =>
  itemSchema.parse((await call('GET', `/v1/items/${id}`)).json());

const deleteItem = async (id: string) => {
  expect((await call('DELETE', `/v1/items/${id}`)).statusCode).toBe(204);
};

describe('logging what was worn', () => {
  it('logs a saved outfit with its items', async () => {
    const itemIds = await basics();
    const outfit = await saveOutfit(itemIds);

    const wearLog = await log(fromOutfit(outfit.id));

    expect(wearLog).toMatchObject({ wornOn: today(), source: 'outfit', outfitId: outfit.id });
    expect(itemIdsOf(wearLog)).toEqual(sorted(itemIds));
    expect((await history()).wearLogs).toEqual([wearLog]);
  });

  it.each(['manual', 'suggestion'])(
    'logs %s items that do not make a valid outfit',
    async (source) => {
      const itemIds = [await item('top'), await item('top')];

      const extra = source === 'suggestion' ? { occasion: 'work' } : {};

      const wearLog = await log({ ...manual(itemIds), source, ...extra });

      expect(wearLog).toMatchObject({ source, outfitId: null });
      expect(itemIdsOf(wearLog)).toEqual(sorted(itemIds));
    },
  );

  it('accepts past dates and rejects future ones', async () => {
    const itemIds = [await item('top')];
    const wearLog = await log(manual(itemIds, '2020-02-29'));

    const created = await call('POST', '/v1/wear-logs', manual(itemIds, daysFromToday(1)));
    const changed = await change(wearLog.id, { wornOn: daysFromToday(1), utcOffsetMinutes: 0 });

    expect(Object.keys(fieldsOf(created)!)).toEqual(['wornOn']);
    expect(Object.keys(fieldsOf(changed)!)).toEqual(['wornOn']);
    expect((await history()).wearLogs).toEqual([wearLog]);
  });

  it('judges the future by the time zone of the person', async () => {
    const itemIds = [await item('top')];
    const eastern = dateAtOffset(new Date(), 840);

    const behind = await call('POST', '/v1/wear-logs', {
      ...manual(itemIds, eastern),
      utcOffsetMinutes: -720,
    });
    await log({ ...manual(itemIds, eastern), utcOffsetMinutes: 840 });

    expect(Object.keys(fieldsOf(behind)!)).toEqual(['wornOn']);
  });

  it.each([
    ['an unknown source', { source: 'guess' }, 'source'],
    ['a date that does not exist', { wornOn: '2026-02-30' }, 'wornOn'],
    ['no items', { itemIds: [] }, 'itemIds'],
    ['no time zone', { utcOffsetMinutes: undefined }, 'utcOffsetMinutes'],
    ['a user in the body', { userId: randomUUID() }, 'userId'],
  ])('rejects %s', async (_name, override, field) => {
    const payload = { ...manual([await item('top')]), ...override };

    const response = await call('POST', '/v1/wear-logs', payload);

    expect(Object.keys(fieldsOf(response)!)).toEqual([field]);
  });

  it('rejects items that are unknown, deleted or somebody else’s', async () => {
    const own = await item('top');
    const deleted = await item('top');
    await deleteItem(deleted);
    const wearLog = await log(manual([own]));

    for (const unusable of [randomUUID(), deleted, await item('top', users.other)]) {
      const created = await call('POST', '/v1/wear-logs', manual([own, unusable]));
      const changed = await change(wearLog.id, { itemIds: [unusable] });

      expect(fieldsOf(created)).toEqual({ itemIds: 'Unknown item' });
      expect(fieldsOf(changed)).toEqual({ itemIds: 'Unknown item' });
    }
    expect((await history()).wearLogs).toHaveLength(1);
  });

  it('rejects outfits that are unknown, deleted, incomplete or somebody else’s', async () => {
    const deleted = await saveOutfit(await basics());
    await call('DELETE', `/v1/outfits/${deleted.id}`);
    const foreign = await saveOutfit(await basics(users.other), users.other);
    const incompleteItems = await basics();
    const incomplete = await saveOutfit(incompleteItems);
    await deleteItem(incompleteItems[0]!);

    for (const outfitId of [randomUUID(), deleted.id, foreign.id, incomplete.id]) {
      const response = await call('POST', '/v1/wear-logs', fromOutfit(outfitId));

      expect(Object.keys(fieldsOf(response)!)).toEqual(['outfitId']);
    }
    expect((await history()).wearLogs).toEqual([]);
  });
});

describe('history', () => {
  it('is paged from the newest day, then the newest entry', async () => {
    const itemIds = [await item('top')];
    const older = await log(manual(itemIds, '2026-01-01'));
    const first = await log(manual(itemIds, '2026-01-02'));
    const second = await log(manual(itemIds, '2026-01-02'));

    const page = await history({ limit: '2' });
    const rest = await history({ limit: '2', cursor: page.nextCursor! });

    expect(ids(page.wearLogs)).toEqual([second.id, first.id]);
    expect(ids(rest.wearLogs)).toEqual([older.id]);
    expect(rest.nextCursor).toBeNull();
    expect((await history({}, users.other)).wearLogs).toEqual([]);
  });

  it('rejects a cursor from another list', async () => {
    await item('top');
    await item('top');
    const items = (await call('GET', '/v1/items?limit=1')).json<{ nextCursor: string }>();

    const response = await call('GET', `/v1/wear-logs?cursor=${items.nextCursor}`);

    expect(Object.keys(fieldsOf(response)!)).toEqual(['cursor']);
  });

  it('changes the date of an entry', async () => {
    const outfit = await saveOutfit(await basics());
    const wearLog = await log(fromOutfit(outfit.id));

    const changed = await change(wearLog.id, { wornOn: '2026-01-05', utcOffsetMinutes: 0 });

    expect(wearLogSchema.parse(changed.json()).wornOn).toBe('2026-01-05');
    expect((await history()).wearLogs[0]).toMatchObject({
      wornOn: '2026-01-05',
      source: 'outfit',
      outfitId: outfit.id,
    });
  });

  it('turns an entry into a manual one when its items change', async () => {
    const itemIds = await basics();
    const outfit = await saveOutfit(itemIds);
    const wearLog = await log(fromOutfit(outfit.id));
    const same = await change(wearLog.id, { itemIds: [...itemIds].reverse() });
    expect(same.json()).toMatchObject({ source: 'outfit', outfitId: outfit.id });

    const changed = await change(wearLog.id, { itemIds: [itemIds[0]] });

    expect(changed.json()).toMatchObject({ source: 'manual', outfitId: null });
    expect(itemIdsOf((await history()).wearLogs[0]!)).toEqual([itemIds[0]]);
    const kept = outfitSchema.parse((await call('GET', `/v1/outfits/${outfit.id}`)).json());
    expect(ids(kept.items)).toEqual(ids(outfit.items));
  });

  it('lets an entry keep an item that has since been deleted', async () => {
    const [top, bottom] = await basics();
    const wearLog = await log(manual([top!, bottom!]));
    await deleteItem(top!);
    const shoes = await item('shoes');

    const changed = await change(wearLog.id, { itemIds: [top, shoes] });

    expect(changed.statusCode).toBe(200);
    expect(itemIdsOf(wearLogSchema.parse(changed.json()))).toEqual(sorted([top!, shoes]));
  });

  it('deletes an entry', async () => {
    const top = await item('top');
    const wearLog = await log(manual([top]));

    const response = await call('DELETE', `/v1/wear-logs/${wearLog.id}`);

    expect(response.statusCode).toBe(204);
    expect((await history()).wearLogs).toEqual([]);
    expect(await readItem(top)).toMatchObject({ timesWorn: 0, lastWorn: null });
    expect((await call('DELETE', `/v1/wear-logs/${wearLog.id}`)).statusCode).toBe(404);
  });

  it('stays as it was when the outfit is edited or deleted', async () => {
    const itemIds = await basics();
    const outfit = await saveOutfit(itemIds);
    const wearLog = await log(fromOutfit(outfit.id, '2026-01-05'));

    const replacement = [await item('one_piece'), await item('shoes')];
    const edited = await call('PATCH', `/v1/outfits/${outfit.id}`, { itemIds: replacement });
    expect(edited.statusCode).toBe(200);
    expect((await history()).wearLogs).toEqual([wearLog]);

    const deleted = await call('DELETE', `/v1/outfits/${outfit.id}`);
    expect(deleted.statusCode).toBe(204);
    expect((await history()).wearLogs).toEqual([wearLog]);
  });

  it('stays as it was when an item is deleted', async () => {
    const itemIds = await basics();
    const wearLog = await log(manual(itemIds, '2026-01-05'));

    await deleteItem(itemIds[0]!);

    const [kept] = (await history()).wearLogs;
    expect(kept).toMatchObject({ id: wearLog.id, wornOn: '2026-01-05' });
    expect(ids(kept!.items)).toEqual(ids(wearLog.items));
    const deleted = kept!.items.find(({ id }) => id === itemIds[0]);
    expect(deleted).toMatchObject({ originalPhotoPath: 'photo.png', timesWorn: 1 });
    expect(deleted!.deletedAt).not.toBeNull();
  });

  it('counts two logs on one date as one wear per item', async () => {
    const [top, bottom, shoes] = await basics();
    const outfit = await saveOutfit([top!, bottom!, shoes!]);

    await log(fromOutfit(outfit.id, '2026-01-05'));
    await log(manual([top!], '2026-01-05'));

    for (const id of [top!, bottom!, shoes!]) {
      expect(await readItem(id)).toMatchObject({ timesWorn: 1, lastWorn: '2026-01-05' });
    }
    await log(manual([top!], '2026-01-06'));
    expect(await readItem(top!)).toMatchObject({ timesWorn: 2, lastWorn: '2026-01-06' });
  });
});

describe('ownership', () => {
  it.each(['PATCH', 'DELETE'] as const)('keeps %s to the owner', async (method) => {
    const wearLog = await log(manual([await item('top')]));

    await expectOwnerOnly(app, users, {
      method,
      url: `/v1/wear-logs/${wearLog.id}`,
      payload: method === 'PATCH' ? { wornOn: '2026-01-05', utcOffsetMinutes: 0 } : undefined,
    });
  });

  it.each(['GET', 'POST'] as const)('needs a sign-in to %s', async (method) => {
    const response = await app.inject({ method, url: '/v1/wear-logs' });

    expect(response.statusCode).toBe(401);
  });

  it('returns 404 for an id that is not a record', async () => {
    for (const id of [randomUUID(), 'nonsense']) {
      expect((await change(id, {})).statusCode).toBe(404);
    }
  });
});
