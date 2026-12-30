import { randomUUID } from 'node:crypto';
import {
  dateAtOffset,
  errorResponseSchema,
  suggestionListSchema,
  wearLogSchema,
  type Category,
} from '@wardrobe/shared';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { connect } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';
import { createTwoUsers, deleteUsers, type SignedInUser, type UserPair } from './testing/users';
import { fakeWeatherProvider, hour } from './testing/weather';

const sql = connect();
const weather = fakeWeatherProvider();
let users: UserPair;
let app: TestApp;

beforeAll(async () => {
  users = await createTwoUsers();
  app = buildTestApp({ rateLimit: 10_000, weatherProvider: weather.provider });
});

beforeEach(async () => {
  weather.state.failure = null;
  const ids = [users.owner.id, users.other.id];
  await sql`delete from suggestion_feedback where user_id in ${sql(ids)}`;
  await sql`delete from wear_logs where user_id in ${sql(ids)}`;
  await sql`delete from outfits where user_id in ${sql(ids)}`;
  await sql`delete from items where user_id in ${sql(ids)}`;
});

afterAll(async () => {
  await app.close();
  await deleteUsers(users);
  await sql.end();
});

const item = async (category: Category, user: SignedInUser = users.owner, warmth = 'medium') => {
  const [row] = await sql`
    insert into items (user_id, category, color, warmth, occasions, original_photo_path)
    values (${user.id}, ${category}, 'navy', ${warmth}, ${['work']}, 'photo.png') returning id`;
  return row!.id as string;
};

const basics = async (user: SignedInUser = users.owner) => [
  await item('top', user),
  await item('bottom', user),
  await item('shoes', user),
];

const post = (url: string, payload: object, user: SignedInUser = users.owner) =>
  app.inject({ method: 'POST', url, payload, headers: user.headers });

const request = { occasion: 'work', band: 'mild', utcOffsetMinutes: 0 };

const suggestions = async (payload: object = request, user = users.owner) => {
  const response = await post('/v1/suggestions', payload, user);
  expect(response.statusCode).toBe(200);
  return suggestionListSchema.parse(response.json());
};

const itemIdsOf = (list: Awaited<ReturnType<typeof suggestions>>) =>
  list.suggestions.map(({ items }) => items.map(({ id }) => id));

const feedbackRows = (user = users.owner) =>
  sql`select item_ids, action, occasion from suggestion_feedback where user_id = ${user.id}`;

const fieldsOf = (response: { statusCode: number; json: () => unknown }) => {
  expect(response.statusCode).toBe(400);
  return errorResponseSchema.parse(response.json()).error.fields;
};

const logSuggestion = async (itemIds: string[]) => {
  const response = await post('/v1/wear-logs', {
    source: 'suggestion',
    itemIds,
    occasion: 'work',
    wornOn: dateAtOffset(new Date(), 0),
    utcOffsetMinutes: 0,
  });
  expect(response.statusCode).toBe(201);
  return wearLogSchema.parse(response.json());
};

describe('POST /v1/suggestions', () => {
  it('suggests whole items for an occasion and temperature band', async () => {
    const itemIds = await basics();

    const list = await suggestions();

    expect(list).toMatchObject({ band: 'mild', missing: [] });
    expect(itemIdsOf(list)).toEqual([itemIds]);
    expect(list.suggestions[0]!.reasons).toEqual([
      { code: 'never_worn' },
      { code: 'colours_match' },
    ]);
  });

  it('uses the weather at a location, rounded before the provider sees it', async () => {
    await basics();
    await item('outer', users.owner, 'warm');
    weather.state.forecast = { utcOffsetMinutes: 0, hours: [hour(5)] };

    const list = await suggestions({
      occasion: 'work',
      utcOffsetMinutes: 0,
      location: { lat: 60.1712, lon: 24.9327 },
    });

    expect(list.band).toBe('cold');
    expect(list.suggestions[0]!.items.map(({ category }) => category)).toContain('outer');
    expect(weather.asked.at(-1)).toEqual({ lat: 60.2, lon: 24.9 });
  });

  it('says the weather is unavailable when the provider fails', async () => {
    weather.state.failure = new Error('offline');

    const response = await post('/v1/suggestions', {
      occasion: 'work',
      utcOffsetMinutes: 0,
      location: { lat: 1, lon: 2 },
    });

    expect(response.statusCode).toBe(503);
    expect(errorResponseSchema.parse(response.json()).error.code).toBe('weather_unavailable');
  });

  it.each([
    ['neither a band nor a location', { occasion: 'work', utcOffsetMinutes: 0 }, 'band'],
    ['both', { ...request, location: { lat: 1, lon: 2 } }, 'band'],
    ['an unknown occasion', { ...request, occasion: 'party' }, 'occasion'],
    ['no time zone', { occasion: 'work', band: 'mild' }, 'utcOffsetMinutes'],
  ])('rejects %s', async (_name, payload, field) => {
    const response = await post('/v1/suggestions', payload);

    expect(Object.keys(fieldsOf(response)!)).toEqual([field]);
  });

  it('reports missing categories, ignoring deleted and other users’ items', async () => {
    const [, , shoes] = await basics();
    await basics(users.other);
    await sql`update items set deleted_at = now() where id = ${shoes!}`;

    const list = await suggestions();

    expect(list).toEqual({ band: 'mild', suggestions: [], missing: ['shoes'] });
  });

  it('marks a saved outfit, and not a deleted one', async () => {
    const itemIds = await basics();
    const created = await post('/v1/outfits', { itemIds });

    const saved = await suggestions();
    await app.inject({
      method: 'DELETE',
      url: `/v1/outfits/${created.json<{ id: string }>().id}`,
      headers: users.owner.headers,
    });
    const afterwards = await suggestions();

    expect(saved.suggestions[0]!.reasons).toContainEqual({ code: 'saved_outfit' });
    expect(afterwards.suggestions[0]!.reasons).not.toContainEqual({ code: 'saved_outfit' });
  });

  it('needs sign-in', async () => {
    const response = await app.inject({ method: 'POST', url: '/v1/suggestions', payload: request });

    expect(response.statusCode).toBe(401);
  });

  it('answers within 500 ms with 300 items, saved outfits, history and feedback', async () => {
    const counts = { top: 90, bottom: 80, one_piece: 30, outer: 40, shoes: 40, accessory: 20 };
    const rows = Object.entries(counts).flatMap(([category, count]) =>
      Array.from({ length: count }, () => ({
        id: randomUUID(),
        user_id: users.owner.id,
        category,
        color: 'navy',
        warmth: 'medium',
        occasions: ['work'],
        original_photo_path: `${users.owner.id}/${randomUUID()}.jpg`,
      })),
    );
    await sql`insert into items ${sql(rows)}`;
    await sql`
      insert into suggestion_feedback (user_id, item_ids, action, occasion)
      select ${users.owner.id}, array[id], 'skipped', 'work' from items
      where user_id = ${users.owner.id}`;
    await sql`
      insert into wear_logs (user_id, worn_on, source)
      select ${users.owner.id}, current_date - day, 'manual' from generate_series(1, 200) day`;
    await sql`
      insert into wear_log_items (user_id, wear_log_id, item_id)
      select ${users.owner.id}, logs.id, pieces.id
      from (select id, row_number() over () n from wear_logs where user_id = ${users.owner.id}) logs
      join (select id, row_number() over () n from items where user_id = ${users.owner.id}) pieces
        on pieces.n % 200 = logs.n % 200`;
    await suggestions();
    const started = performance.now();

    const list = await suggestions();

    expect(performance.now() - started).toBeLessThan(500);
    expect(list.suggestions).toHaveLength(3);
  });
});

describe('POST /v1/suggestions/feedback', () => {
  const feedback = (itemIds: string[], action = 'skipped') => ({
    itemIds,
    action,
    occasion: 'work',
  });

  it.each(['skipped', 'saved'])('records a %s suggestion', async (action) => {
    const itemIds = await basics();

    const response = await post('/v1/suggestions/feedback', feedback(itemIds, action));

    expect(response.statusCode).toBe(204);
    expect(await feedbackRows()).toEqual([{ item_ids: itemIds, action, occasion: 'work' }]);
  });

  it('stops a skipped combination coming back today', async () => {
    const itemIds = await basics();

    await post('/v1/suggestions/feedback', feedback(itemIds));

    expect(await suggestions()).toEqual({ band: 'mild', suggestions: [], missing: [] });
  });

  it('rejects other users’ items and records nothing', async () => {
    const theirs = await basics(users.other);

    const response = await post('/v1/suggestions/feedback', feedback(theirs));

    expect(Object.keys(fieldsOf(response)!)).toEqual(['itemIds']);
    expect(await feedbackRows()).toEqual([]);
  });

  it('does not accept worn, which logging records', async () => {
    const response = await post('/v1/suggestions/feedback', feedback(await basics(), 'worn'));

    expect(Object.keys(fieldsOf(response)!)).toEqual(['action']);
  });

  it('needs sign-in', async () => {
    const response = await app.inject({
      method: 'POST',
      url: '/v1/suggestions/feedback',
      payload: feedback([randomUUID()]),
    });

    expect(response.statusCode).toBe(401);
  });
});

describe('logging a suggestion', () => {
  it('records it as worn', async () => {
    const itemIds = await basics();

    const wearLog = await logSuggestion(itemIds);

    expect(wearLog.source).toBe('suggestion');
    expect(await feedbackRows()).toEqual([{ item_ids: itemIds, action: 'worn', occasion: 'work' }]);
  });

  it('forgets it when the entry is undone', async () => {
    const itemIds = await basics();
    await logSuggestion(itemIds);
    const undone = await logSuggestion(itemIds);

    await app.inject({
      method: 'DELETE',
      url: `/v1/wear-logs/${undone.id}`,
      headers: users.owner.headers,
    });

    expect(await feedbackRows()).toHaveLength(1);
  });

  it('forgets it when the entry’s items change', async () => {
    const itemIds = await basics();
    const wearLog = await logSuggestion(itemIds);

    await app.inject({
      method: 'PATCH',
      url: `/v1/wear-logs/${wearLog.id}`,
      payload: { itemIds: itemIds.slice(1) },
      headers: users.owner.headers,
    });

    expect(await feedbackRows()).toEqual([]);
  });

  it('needs the occasion', async () => {
    const response = await post('/v1/wear-logs', {
      source: 'suggestion',
      itemIds: await basics(),
      wornOn: dateAtOffset(new Date(), 0),
      utcOffsetMinutes: 0,
    });

    expect(Object.keys(fieldsOf(response)!)).toEqual(['occasion']);
  });
});
