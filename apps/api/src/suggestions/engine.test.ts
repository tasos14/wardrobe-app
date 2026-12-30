import type { Category } from '@wardrobe/shared';
import { describe, expect, it } from 'vitest';
import { suggest, type EngineInput, type PastFeedback, type Piece } from './engine';

const date = '2026-03-31';

const daysAgo = (days: number) =>
  new Date(Date.parse(date) - days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const piece = (id: string, category: Category, overrides: Partial<Piece> = {}): Piece => ({
  id,
  category,
  color: 'black',
  warmth: 'medium',
  occasions: ['work'],
  lastWorn: null,
  ...overrides,
});

const top = (id = 'top', overrides: Partial<Piece> = {}) => piece(id, 'top', overrides);
const bottom = (id = 'bottom', overrides: Partial<Piece> = {}) => piece(id, 'bottom', overrides);
const shoes = (id = 'shoes', overrides: Partial<Piece> = {}) => piece(id, 'shoes', overrides);
const dress = (id = 'dress', overrides: Partial<Piece> = {}) => piece(id, 'one_piece', overrides);
const outer = (id = 'outer', overrides: Partial<Piece> = {}) => piece(id, 'outer', overrides);
const scarf = (id = 'scarf', overrides: Partial<Piece> = {}) => piece(id, 'accessory', overrides);

const basics = () => [top(), bottom(), shoes()];

const run = (items: Piece[], overrides: Partial<EngineInput> = {}) =>
  suggest({
    items,
    savedOutfits: [],
    feedback: [],
    occasion: 'work',
    band: 'mild',
    date,
    seed: 1,
    ...overrides,
  });

const combinations = (items: Piece[], overrides: Partial<EngineInput> = {}) =>
  run(items, overrides).suggestions.map(({ itemIds }) => [...itemIds].sort().join('+'));

const used = (items: Piece[], overrides: Partial<EngineInput> = {}) =>
  new Set(run(items, overrides).suggestions.flatMap(({ itemIds }) => itemIds));

const first = (items: Piece[], overrides: Partial<EngineInput> = {}) =>
  run(items, overrides).suggestions[0]!;

const scoreOf = (items: Piece[], overrides: Partial<EngineInput> = {}) =>
  first(items, overrides).score;

const past = (itemIds: string[], action: PastFeedback['action'], days = 5): PastFeedback => ({
  itemIds,
  action,
  date: daysAgo(days),
});

describe('filters', () => {
  it('uses only pieces that match the occasion, except accessories', () => {
    const items = [
      ...basics(),
      top('gym-top', { occasions: ['sport'] }),
      shoes('trainers', { occasions: ['sport'] }),
      scarf('scarf', { occasions: ['sport'] }),
    ];

    expect(used(items, { savedOutfits: [['top', 'bottom', 'shoes', 'scarf']] })).toEqual(
      new Set(['top', 'bottom', 'shoes', 'scarf']),
    );
  });

  it('leaves out warm pieces and outer layers when hot', () => {
    const items = [
      ...basics(),
      top('jumper', { warmth: 'warm' }),
      outer('coat', { warmth: 'light' }),
      scarf('wool', { warmth: 'warm' }),
    ];

    expect(
      used(items, { band: 'hot', savedOutfits: [['top', 'bottom', 'shoes', 'wool']] }),
    ).toEqual(new Set(['top', 'bottom', 'shoes']));
  });

  it('allows any warmth and an optional outer layer when mild', () => {
    const items = [top('top', { warmth: 'warm' }), bottom(), shoes(), outer()];

    expect(combinations(items).sort()).toEqual(['bottom+outer+shoes+top', 'bottom+shoes+top']);
  });

  it('leaves out light bottoms and one-pieces when cold', () => {
    const items = [
      top('top', { warmth: 'light' }),
      bottom(),
      bottom('shorts', { warmth: 'light' }),
      dress('sundress', { warmth: 'light' }),
      shoes(),
    ];

    expect(combinations(items, { band: 'cold' })).toEqual(['bottom+shoes+top']);
  });

  it('includes a medium or warm outer layer when cold', () => {
    const items = [
      ...basics(),
      outer('coat', { warmth: 'warm' }),
      outer('shell', { warmth: 'light' }),
    ];

    expect(combinations(items, { band: 'cold' })).toEqual(['bottom+coat+shoes+top']);
  });

  it('still suggests when cold without a matching outer layer', () => {
    const items = [...basics(), outer('gym-coat', { occasions: ['sport'] })];

    expect(combinations(items, { band: 'cold' })).toEqual(['bottom+shoes+top']);
  });

  it('builds only valid outfits', () => {
    const items = [...basics(), dress()];

    expect(combinations(items).sort()).toEqual(['bottom+shoes+top', 'dress+shoes']);
  });

  it('ignores a saved outfit that is not valid or has a missing piece', () => {
    const savedOutfits = [
      ['top', 'shoes'],
      ['top', 'bottom', 'shoes', 'deleted'],
    ];

    expect(combinations(basics(), { savedOutfits })).toEqual(['bottom+shoes+top']);
  });
});

describe('recency score', () => {
  const wornAll = (days: number) =>
    [top(), bottom(), shoes()].map((item) => ({ ...item, lastWorn: daysAgo(days) }));

  it.each([
    [0, 30],
    [1, 30],
    [30, 70],
    [90, 70],
  ])('scores pieces worn %i days ago', (days, score) => {
    expect(scoreOf(wornAll(days))).toBe(score);
  });

  it('rises between one and thirty days', () => {
    expect(scoreOf(wornAll(15))).toBeCloseTo(30 + (40 * 14) / 29);
  });

  it('scores never worn pieces in full and averages across pieces', () => {
    expect(scoreOf(basics())).toBe(70);
    expect(scoreOf([top(), bottom(), shoes('shoes', { lastWorn: daysAgo(0) })])).toBeCloseTo(
      30 + 80 / 3,
    );
  });
});

describe('colour score', () => {
  const coloured = (...colors: Piece['color'][]) => [
    top('top', { color: colors[0] }),
    bottom('bottom', { color: colors[1] }),
    shoes('shoes', { color: colors[2] }),
  ];

  it.each([
    [['white', 'grey', 'beige'], 30],
    [['brown', 'navy', 'red'], 30],
    [['red', 'red', 'black'], 30],
    [['red', 'green', 'black'], 15],
    [['red', 'green', 'multicolour'], 0],
  ] as const)('scores %j', (colors, points) => {
    expect(scoreOf(coloured(...colors))).toBe(40 + points);
  });
});

describe('feedback score', () => {
  const combination = ['top', 'bottom', 'shoes'];

  it.each([
    ['worn', 10],
    ['saved', 10],
    ['skipped', -10],
  ] as const)('counts a %s combination', (action, points) => {
    expect(scoreOf(basics(), { feedback: [past(combination, action)] })).toBe(70 + points);
  });

  it.each([
    ['saved', 20],
    ['skipped', -20],
  ] as const)('limits repeated %s feedback', (action, points) => {
    const feedback = [1, 2, 3].map((days) => past(combination, action, days));

    expect(scoreOf(basics(), { feedback })).toBe(70 + points);
  });

  it('counts only the last 60 days', () => {
    expect(scoreOf(basics(), { feedback: [past(combination, 'saved', 59)] })).toBe(80);
    expect(scoreOf(basics(), { feedback: [past(combination, 'saved', 60)] })).toBe(70);
  });

  it('counts only the same combination, whatever its accessories', () => {
    expect(scoreOf(basics(), { feedback: [past(['top', 'bottom'], 'saved')] })).toBe(70);
    const feedback = [past([...combination, 'scarf'], 'saved')];
    expect(scoreOf([...basics(), scarf()], { feedback })).toBe(80);
  });
});

describe('saved outfit score', () => {
  it('adds ten points and brings the saved accessories', () => {
    const suggestion = first([...basics(), scarf()], {
      savedOutfits: [['top', 'bottom', 'shoes', 'scarf']],
    });

    expect(suggestion.score).toBe(80);
    expect([...suggestion.itemIds].sort()).toEqual(['bottom', 'scarf', 'shoes', 'top']);
  });

  it('keeps a saved outfit with several outer layers', () => {
    const items = [...basics(), outer('coat'), outer('gilet')];

    expect(
      combinations(items, { savedOutfits: [['top', 'bottom', 'shoes', 'coat', 'gilet']] })[0],
    ).toBe('bottom+coat+gilet+shoes+top');
  });
});

describe('selection', () => {
  const several = () => [
    top('a'),
    top('b'),
    top('c'),
    top('d', { lastWorn: daysAgo(0) }),
    bottom('x'),
    bottom('y'),
    shoes(),
  ];

  it('returns the best three, best first', () => {
    const { suggestions } = run(several());

    expect(suggestions).toHaveLength(3);
    expect(suggestions.map(({ score }) => score)).toEqual(
      suggestions.map(({ score }) => score).toSorted((one, other) => other - one),
    );
    expect(used(several()).has('d')).toBe(false);
  });

  it('does not repeat a top or one-piece when alternatives exist', () => {
    const items = [
      top('a'),
      dress(),
      top('d', { lastWorn: daysAgo(0) }),
      bottom('x'),
      bottom('y'),
      shoes(),
    ];
    const anchors = run(items).suggestions.map(({ itemIds }) =>
      itemIds.find((id) => ['a', 'd', 'dress'].includes(id)),
    );

    expect(new Set(anchors).size).toBe(3);
  });

  it('repeats a top when there is no alternative', () => {
    const items = [top(), bottom('x'), bottom('y'), bottom('z'), shoes()];

    expect(new Set(combinations(items)).size).toBe(3);
  });

  it('leaves out a combination skipped today but not one skipped before', () => {
    const items = [top(), bottom('x'), bottom('y'), shoes()];

    expect(combinations(items, { feedback: [past(['top', 'x', 'shoes'], 'skipped', 0)] })).toEqual([
      'shoes+top+y',
    ]);
    expect(
      combinations(items, { feedback: [past(['top', 'x', 'shoes'], 'skipped', 1)] }),
    ).toHaveLength(2);
  });

  it('leaves out excluded combinations', () => {
    const items = [top(), bottom('x'), bottom('y'), shoes()];

    expect(combinations(items, { exclude: [['shoes', 'x', 'top']] })).toEqual(['shoes+top+y']);
  });

  it('breaks ties by seed and date, whatever the order of the input', () => {
    const items = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => top(id)).concat(bottom(), shoes());

    expect(run(items)).toEqual(run([...items].reverse()));
    const seeded = new Set([1, 2, 3, 4, 5].map((seed) => combinations(items, { seed }).join()));
    expect(seeded.size).toBeGreaterThan(1);
    const dated = new Set(
      [1, 2, 3, 4, 5].map((day) => combinations(items, { date: `2026-04-0${day}` }).join()),
    );
    expect(dated.size).toBeGreaterThan(1);
  });
});

describe('reasons', () => {
  const lastWorn = (days: number) =>
    basics().map((item) => ({ ...item, color: 'red' as const, lastWorn: daysAgo(days) }));

  it('says pieces were never worn and colours match', () => {
    expect(first(basics()).reasons).toEqual([{ code: 'never_worn' }, { code: 'colours_match' }]);
  });

  it('says how many weeks every piece has rested', () => {
    expect(first(lastWorn(22)).reasons[0]).toEqual({ code: 'not_worn', weeks: 3 });
  });

  it('mentions a saved outfit', () => {
    expect(first(lastWorn(2), { savedOutfits: [['top', 'bottom', 'shoes']] }).reasons[0]).toEqual({
      code: 'saved_outfit',
    });
  });

  it('falls back to the weather', () => {
    const items = [
      top('top', { color: 'red', lastWorn: daysAgo(2) }),
      bottom('bottom', { color: 'green', lastWorn: daysAgo(2) }),
      shoes(),
    ];

    expect(first(items).reasons).toEqual([{ code: 'suits_band', band: 'mild' }]);
    expect(first(items, { feelsLike: 12.4 }).reasons).toEqual([
      { code: 'suits_temperature', feelsLike: 12 },
    ]);
  });
});

describe('missing categories', () => {
  it.each([
    [[], ['top', 'bottom', 'shoes']],
    [[top(), bottom()], ['shoes']],
    [[top(), shoes()], ['bottom']],
    [[bottom(), shoes()], ['top']],
    [[dress()], ['shoes']],
    [[top(), bottom(), shoes('shoes', { occasions: ['sport'] })], ['shoes']],
  ])('reports what %j lacks', (items, missing) => {
    expect(run(items)).toEqual({ suggestions: [], missing });
  });

  it('counts only pieces that suit the weather', () => {
    const items = [top(), bottom('shorts', { warmth: 'light' }), shoes()];

    expect(run(items, { band: 'cold' }).missing).toEqual(['bottom']);
  });

  it('reports nothing missing when every combination was skipped today', () => {
    const feedback = [past(['top', 'bottom', 'shoes'], 'skipped', 0)];

    expect(run(basics(), { feedback })).toEqual({ suggestions: [], missing: [] });
  });
});

describe('large wardrobes', () => {
  const many = (category: Category, count: number) =>
    Array.from({ length: count }, (_, index) => piece(`${category}-${index}`, category));

  it('considers only the longest-unworn pieces of each kind', () => {
    const items = [...many('top', 20), top('recent', { lastWorn: daysAgo(3) }), bottom(), shoes()];
    const feedback = items
      .filter(({ id }) => id.startsWith('top-'))
      .flatMap(({ id }) => [1, 2].map((days) => past([id, 'bottom', 'shoes'], 'skipped', days)));

    expect(used(items, { feedback }).has('recent')).toBe(false);
  });

  it('answers for 300 items well within the limit', () => {
    const items = [
      ...many('top', 90),
      ...many('bottom', 80),
      ...many('one_piece', 30),
      ...many('outer', 40),
      ...many('shoes', 40),
      ...many('accessory', 20),
    ];
    const started = performance.now();

    expect(run(items).suggestions).toHaveLength(3);
    expect(performance.now() - started).toBeLessThan(500);
  });
});
