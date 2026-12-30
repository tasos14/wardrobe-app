import type { Item, Suggestion } from '@wardrobe/shared';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';
import { queryClient } from '../queryClient';
import { enterCode, press, requestCode, resetApp, startApp } from '../testing/app';
import { item } from '../testing/items';
import { created, fakeServer, noLocation, ok } from '../testing/server';

const idOf = (number: number) => `00000000-0000-4000-8000-${String(number).padStart(12, '0')}`;

const piece = (number: number, overrides: Partial<Item> = {}) =>
  item({ id: idOf(number), brand: `Brand ${number}`, occasions: ['casual', 'work'], ...overrides });

const shoes = piece(9, { category: 'shoes', color: 'black' });
const jeans = piece(8, { category: 'bottom', color: 'blue', warmth: 'medium' });
const idea = (top: number, reasons: Suggestion['reasons'] = [{ code: 'never_worn' }]) => ({
  items: [piece(top), jeans, shoes],
  reasons,
});

const inAthens = {
  ...noLocation,
  locationMode: 'city',
  city: { name: 'Athens', lat: 38, lon: 23.7 },
};
const mild = { temperature: 17.4, feelsLike: 15.6, rainChance: 40, band: 'mild' };
const wearLogId = idOf(100);

let server: ReturnType<typeof fakeServer>;
let ideas: Suggestion[];
let missing: string[];

beforeEach(() => {
  server = fakeServer();
  ideas = [
    idea(1, [{ code: 'not_worn', weeks: 3 }, { code: 'saved_outfit' }]),
    idea(2),
    idea(3, [{ code: 'suits_temperature', feelsLike: 16 }]),
  ];
  missing = [];
  server.on('/v1/profile', () => ok(inAthens));
  server.on('/v1/weather', () => ok(mild));
  server.on('/v1/suggestions', () => ok({ band: 'mild', suggestions: ideas, missing }));
  server.on('/v1/suggestions/feedback', () => ({ status: 204, body: null }));
});

afterEach(() => {
  jest.useRealTimers();
  resetApp();
});

const open = async () => {
  const app = await startApp();
  await requestCode();
  await enterCode();
  await screen.findByRole('radio', { name: 'Casual' });
  return app;
};

const pressWhenShown = async (name: string) =>
  await fireEvent.press(await screen.findByRole('button', { name }));

const asked = () => server.requestsTo('/v1/suggestions').map((request) => request.body);

const shoesShown = () => screen.queryAllByLabelText('Shoes, Black, Brand 9').length;

const shown = (brand: string) => screen.queryByLabelText(`Top, Navy, ${brand}`);

it('opens on Today with weather, occasions and three suggestions with photos and reasons', async () => {
  await open();

  expect(await screen.findByText('Outfit idea 3')).toBeTruthy();
  expect(screen.getByText('Feels like 15.6 °C · Mild')).toBeTruthy();
  for (const name of ['Work', 'Casual', 'Formal', 'Sport']) {
    expect(screen.getByRole('radio', { name })).toBeTruthy();
  }
  expect(shown('Brand 1')).toBeTruthy();
  expect(screen.getByText('Not worn in 3 weeks')).toBeTruthy();
  expect(screen.getByText('Never worn')).toBeTruthy();
  expect(screen.getByText('Good for 16°C')).toBeTruthy();
  for (const action of ['Wearing this', 'Skip', 'Save outfit']) {
    expect(screen.getByRole('button', { name: `${action}, outfit idea 2` })).toBeTruthy();
  }
  expect(asked()[0]).toMatchObject({ occasion: 'casual', location: { lat: 38, lon: 23.7 } });
});

it('asks by temperature band when there is no location', async () => {
  server.on('/v1/profile', () => ok(noLocation));
  await open();

  await fireEvent.press(await screen.findByRole('radio', { name: 'Cold' }));

  expect(await screen.findByText('Outfit idea 1')).toBeTruthy();
  expect(asked()[0]).toMatchObject({ band: 'cold' });
});

it('remembers the last-used occasion after a restart', async () => {
  const app = await open();
  await fireEvent.press(await screen.findByRole('radio', { name: 'Work' }));
  await screen.findByText('Outfit idea 1');

  await app.unmount();
  queryClient.clear();
  server.on('/v1/suggestions', () => ok({ band: 'mild', suggestions: [], missing: [] }));
  await startApp();

  expect(await screen.findByRole('radio', { name: 'Work', checked: true })).toBeTruthy();
  await screen.findByText('No suggestions yet');
  expect(asked().at(-1)).toMatchObject({ occasion: 'work' });
});

it('logs the outfit, confirms it and undoes it', async () => {
  server.on('/v1/wear-logs', ({ body }) =>
    created({
      id: wearLogId,
      wornOn: body.wornOn,
      source: 'suggestion',
      outfitId: null,
      items: ideas[0]!.items,
      createdAt: '2026-03-01T09:30:00.000Z',
    }),
  );
  server.on(`/v1/wear-logs/${wearLogId}`, () => ({ status: 204, body: null }));
  await open();

  await pressWhenShown('Wearing this, outfit idea 1');

  expect(await screen.findByText('✓ Logged for today')).toBeTruthy();
  expect(server.requestsTo('/v1/wear-logs')[0]!.body).toMatchObject({
    source: 'suggestion',
    occasion: 'casual',
    itemIds: [idOf(1), jeans.id, shoes.id],
  });
  expect(screen.getByRole('button', { name: 'Skip, outfit idea 1' })).toBeDisabled();

  await press('Undo, outfit idea 1');

  expect(await screen.findByRole('button', { name: 'Wearing this, outfit idea 1' })).toBeTruthy();
  expect(server.requestsTo(`/v1/wear-logs/${wearLogId}`)[0]!.method).toBe('DELETE');
});

it('replaces a skipped suggestion with another one', async () => {
  await open();
  await screen.findByText('Outfit idea 1');
  ideas = [idea(2), idea(3), idea(4)];

  await press('Skip, outfit idea 1');

  expect(await screen.findByLabelText('Top, Navy, Brand 4')).toBeTruthy();
  expect(shown('Brand 1')).toBeNull();
  expect(shown('Brand 2')).toBeTruthy();
  expect(server.requestsTo('/v1/suggestions/feedback')[0]!.body).toEqual({
    action: 'skipped',
    occasion: 'casual',
    itemIds: [idOf(1), jeans.id, shoes.id],
  });
});

it('removes a skipped suggestion when there is no other', async () => {
  ideas = [idea(1)];
  await open();
  await screen.findByText('Outfit idea 1');
  ideas = [];

  await press('Skip, outfit idea 1');

  expect(await screen.findByText('No suggestions yet')).toBeTruthy();
  expect(shown('Brand 1')).toBeNull();
});

it('saves a suggestion as an outfit', async () => {
  server.on('/v1/outfits', ({ method }) =>
    method === 'POST'
      ? created({
          id: idOf(200),
          name: null,
          items: ideas[1]!.items,
          incomplete: false,
          createdAt: '2026-03-01T09:30:00.000Z',
          updatedAt: '2026-03-01T09:30:00.000Z',
          deletedAt: null,
        })
      : ok({ outfits: [], nextCursor: null }),
  );
  await open();
  await screen.findByText('Outfit idea 1');
  expect(screen.getByRole('button', { name: 'Save outfit, outfit idea 1' })).toBeDisabled();

  await press('Save outfit, outfit idea 2');

  await waitFor(() => expect(screen.getAllByText('✓ Saved to your outfits')).toHaveLength(2));
  expect(server.requestsTo('/v1/outfits')[0]!.body).toEqual({
    name: null,
    itemIds: [idOf(2), jeans.id, shoes.id],
  });
  expect(server.requestsTo('/v1/suggestions/feedback')[0]!.body).toMatchObject({
    action: 'saved',
  });
});

it('swaps a piece for another suitable item of the same category', async () => {
  const boots = piece(20, { category: 'shoes' });
  server.on('/v1/items', () => ok({ items: [shoes, boots], nextCursor: null }));
  await open();
  await screen.findByText('Outfit idea 1');

  await pressWhenShown('Swap Shoes, Black, Brand 9, outfit idea 1');
  await pressWhenShown('Shoes, Navy, Brand 20');

  expect(await screen.findByLabelText('Shoes, Navy, Brand 20')).toBeTruthy();
  expect(shoesShown()).toBe(2);
  expect(screen.queryByText('Not worn in 3 weeks')).toBeNull();
  expect(server.requestsTo('/v1/items')[0]!.query).toMatchObject({
    category: 'shoes',
    occasion: 'casual',
  });
});

it('offers only pieces that suit the weather when swapping', async () => {
  server.on('/v1/suggestions', () => ok({ band: 'hot', suggestions: ideas, missing: [] }));
  server.on('/v1/items', () =>
    ok({
      items: [piece(30, { warmth: 'warm' }), piece(31, { warmth: 'light' })],
      nextCursor: null,
    }),
  );
  await open();
  await screen.findByText('Outfit idea 1');

  await pressWhenShown('Swap Top, Navy, Brand 1, outfit idea 1');

  expect(await screen.findByRole('button', { name: 'Top, Navy, Brand 31' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Top, Navy, Brand 30' })).toBeNull();
});

it('leads from a missing category to adding that kind of item', async () => {
  ideas = [];
  missing = ['shoes'];
  await open();

  await pressWhenShown('Add shoes');

  expect(await screen.findByRole('radio', { name: 'Shoes', checked: true })).toBeTruthy();
});
