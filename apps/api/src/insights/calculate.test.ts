import type { Item } from '@wardrobe/shared';
import { describe, expect, it } from 'vitest';
import { calculateInsights } from './calculate';

const today = '2026-06-30';

const item = (id: string, overrides: Partial<Item> = {}): Item => ({
  id,
  category: 'top',
  color: 'navy',
  warmth: 'light',
  occasions: ['work'],
  originalPhotoPath: 'user/photo.jpg',
  cutoutPhotoPath: null,
  originalPhotoUrl: null,
  cutoutPhotoUrl: null,
  brand: null,
  price: null,
  purchaseDate: null,
  notes: null,
  timesWorn: 0,
  lastWorn: null,
  createdAt: '2026-01-01T12:00:00.000Z',
  updatedAt: '2026-01-01T12:00:00.000Z',
  deletedAt: null,
  ...overrides,
});

const worn = (id: string, timesWorn: number, lastWorn = today, overrides: Partial<Item> = {}) =>
  item(id, { timesWorn, lastWorn, ...overrides });

const insightsOf = (items: Item[], utcOffsetMinutes = 0, date = today) =>
  calculateInsights(items, { today: date, utcOffsetMinutes });

const ids = (items: { id: string }[]) => items.map(({ id }) => id);

describe('most and least worn', () => {
  it('ranks worn items from most to fewest wears, leaving out those never worn', () => {
    const { mostWorn } = insightsOf([worn('once', 1), item('never'), worn('often', 9)]);

    expect(ids(mostWorn)).toEqual(['often', 'once']);
  });

  it('ranks every item from fewest to most wears', () => {
    const { leastWorn } = insightsOf([worn('once', 1), item('never'), worn('often', 9)]);

    expect(ids(leastWorn)).toEqual(['never', 'once', 'often']);
  });

  it('lists five of each', () => {
    const items = [1, 2, 3, 4, 5, 6, 7].map((count) => worn(`worn-${count}`, count));

    const { mostWorn, leastWorn } = insightsOf(items);

    expect(ids(mostWorn)).toEqual(['worn-7', 'worn-6', 'worn-5', 'worn-4', 'worn-3']);
    expect(ids(leastWorn)).toEqual(['worn-1', 'worn-2', 'worn-3', 'worn-4', 'worn-5']);
  });

  it('breaks ties by the last wear and then by how long the item has been owned', () => {
    const { mostWorn, leastWorn } = insightsOf([
      worn('recent', 2, '2026-06-20'),
      worn('earlier', 2, '2026-05-01'),
      item('new', { createdAt: '2026-06-01T00:00:00.000Z' }),
      item('old'),
    ]);

    expect(ids(mostWorn)).toEqual(['recent', 'earlier']);
    expect(ids(leastWorn)).toEqual(['old', 'new', 'earlier', 'recent']);
  });

  it('leaves out deleted items everywhere', () => {
    const deleted = { deletedAt: '2026-06-01T00:00:00.000Z', price: 10 };

    const insights = insightsOf([worn('worn', 5, '2026-01-01', deleted), item('never', deleted)]);

    expect(insights).toEqual({
      mostWorn: [],
      leastWorn: [],
      unused: [],
      costPerWear: [],
      leftOut: { withoutPrice: 0, withoutWears: 0 },
    });
  });
});

describe('items unused for 90 days', () => {
  const addedOn = (date: string) => item(date, { createdAt: `${date}T12:00:00.000Z` });

  it('includes a never worn item only once it has been in the closet for 90 days', () => {
    const { unused } = insightsOf([addedOn('2026-04-01'), addedOn('2026-04-02')]);

    expect(ids(unused)).toEqual(['2026-04-01']);
  });

  it('includes a worn item once 90 days have passed since it was last worn', () => {
    const { unused } = insightsOf([
      worn('ninety', 3, '2026-04-01'),
      worn('eighty-nine', 3, '2026-04-02'),
    ]);

    expect(ids(unused)).toEqual(['ninety']);
  });

  it('counts an item’s age from the local date it was added', () => {
    const lateEvening = item('late', { createdAt: '2026-04-01T23:30:00.000Z' });

    expect(ids(insightsOf([lateEvening], 0).unused)).toEqual(['late']);
    expect(ids(insightsOf([lateEvening], 60).unused)).toEqual([]);
  });

  it('puts the longest unused first', () => {
    const { unused } = insightsOf([
      worn('march', 1, '2026-03-01'),
      addedOn('2026-01-15'),
      worn('february', 1, '2026-02-01'),
    ]);

    expect(ids(unused)).toEqual(['2026-01-15', 'february', 'march']);
  });
});

describe('cost per wear', () => {
  it('divides the price by the wears, to two decimals, dearest first', () => {
    const { costPerWear } = insightsOf([
      worn('cheap', 4, today, { price: 10 }),
      worn('dear', 3, today, { price: 100 }),
      worn('free', 2, today, { price: 0 }),
    ]);

    expect(costPerWear.map(({ item: { id }, cost }) => [id, cost])).toEqual([
      ['dear', 33.33],
      ['cheap', 2.5],
      ['free', 0],
    ]);
  });

  it('leaves out and counts items without a price or without wears', () => {
    const { costPerWear, leftOut } = insightsOf([
      worn('unpriced', 2),
      item('neither'),
      item('unworn', { price: 20 }),
      worn('counted', 1, today, { price: 5 }),
    ]);

    expect(costPerWear.map(({ item: { id } }) => id)).toEqual(['counted']);
    expect(leftOut).toEqual({ withoutPrice: 2, withoutWears: 1 });
  });
});
