import { describe, expect, it } from 'vitest';
import {
  createOutfitSchema,
  isOutfitIncomplete,
  listOutfitsQuerySchema,
  outfitProblems,
  updateOutfitSchema,
  type Category,
} from './index';

const piecesOf = (...categories: Category[]) =>
  categories.map((category, index) => ({ id: String(index), category }));

const body = 'top_and_bottom_or_one_piece';
const shoes = 'one_pair_of_shoes';

describe('outfitProblems', () => {
  it.each<Category[]>([
    ['top', 'bottom', 'shoes'],
    ['one_piece', 'shoes'],
    ['top', 'bottom', 'shoes', 'outer', 'outer', 'accessory', 'accessory'],
    ['one_piece', 'shoes', 'outer', 'accessory'],
  ])('accepts %s, %s, %s', (...categories) => {
    expect(outfitProblems(piecesOf(...categories))).toEqual([]);
  });

  it.each<[string, Category[]]>([
    ['no top', ['bottom', 'shoes']],
    ['no bottom', ['top', 'shoes']],
    ['neither top, bottom nor one-piece', ['shoes', 'outer', 'accessory']],
    ['two tops', ['top', 'top', 'bottom', 'shoes']],
    ['two bottoms', ['top', 'bottom', 'bottom', 'shoes']],
    ['two one-pieces', ['one_piece', 'one_piece', 'shoes']],
    ['a one-piece with a top', ['one_piece', 'top', 'shoes']],
    ['a one-piece with a bottom', ['one_piece', 'bottom', 'shoes']],
    ['a one-piece with a top and bottom', ['one_piece', 'top', 'bottom', 'shoes']],
  ])('rejects %s', (_name, categories) => {
    expect(outfitProblems(piecesOf(...categories))).toEqual([body]);
  });

  it.each<[string, Category[]]>([
    ['no shoes', ['one_piece']],
    ['two pairs of shoes', ['one_piece', 'shoes', 'shoes']],
  ])('rejects %s', (_name, categories) => {
    expect(outfitProblems(piecesOf(...categories))).toEqual([shoes]);
  });

  it('rejects an item that appears twice', () => {
    const [dress, boots, hat] = piecesOf('one_piece', 'shoes', 'accessory');

    expect(outfitProblems([dress!, boots!, hat!, hat!])).toEqual(['repeated_item']);
  });

  it('reports every problem at once', () => {
    expect(outfitProblems([])).toEqual([body, shoes]);
  });
});

describe('isOutfitIncomplete', () => {
  const present = (...categories: Category[]) =>
    piecesOf(...categories).map((piece) => ({ ...piece, deletedAt: null }));
  const deletedAt = '2026-03-01T00:00:00.000Z';

  it('is complete when valid and nothing is deleted', () => {
    expect(isOutfitIncomplete(present('one_piece', 'shoes', 'accessory'))).toBe(false);
  });

  it.each([0, 1, 2])('is incomplete when piece %i is deleted, even an accessory', (deleted) => {
    const pieces = present('one_piece', 'shoes', 'accessory').map((piece, index) =>
      index === deleted ? { ...piece, deletedAt } : piece,
    );

    expect(isOutfitIncomplete(pieces)).toBe(true);
  });

  it('is incomplete when the pieces no longer make a valid outfit', () => {
    expect(isOutfitIncomplete(present('top', 'shoes'))).toBe(true);
  });
});

const first = '6f1d0c9e-4a53-4f0e-9a43-6f6f0b7a2d11';
const second = '0b3d9a52-8f8e-4d55-9f57-1f0f4f2b9c10';

describe('createOutfitSchema', () => {
  it('needs only the items', () => {
    expect(createOutfitSchema.parse({ itemIds: [first, second] })).toEqual({
      itemIds: [first, second],
    });
  });

  it('trims the name and stores a blank one as nothing', () => {
    expect(createOutfitSchema.parse({ name: ' Office ', itemIds: [first] }).name).toBe('Office');
    expect(createOutfitSchema.parse({ name: ' ', itemIds: [first] }).name).toBeNull();
  });

  it.each([
    {},
    { itemIds: [] },
    { itemIds: ['x'] },
    { itemIds: [first, first] },
    { itemIds: [first, first.toUpperCase()] },
    { itemIds: Array.from({ length: 101 }, (_, index) => `${first.slice(0, -3)}${100 + index}`) },
    { itemIds: [first], name: 'a'.repeat(101) },
    { itemIds: [first], name: 'a\u0000' },
    { itemIds: [first], userId: second },
    { itemIds: [first], deletedAt: null },
  ])('rejects %j', (input) => {
    expect(createOutfitSchema.safeParse(input).success).toBe(false);
  });
});

describe('updateOutfitSchema', () => {
  it('accepts any part of an outfit', () => {
    expect(updateOutfitSchema.parse({})).toEqual({});
    expect(updateOutfitSchema.parse({ name: null })).toEqual({ name: null });
  });

  it.each([{ itemIds: [] }, { itemIds: null }, { id: first }])('rejects %j', (input) => {
    expect(updateOutfitSchema.safeParse(input).success).toBe(false);
  });
});

describe('listOutfitsQuerySchema', () => {
  it('defaults to 30 outfits', () => {
    expect(listOutfitsQuerySchema.parse({})).toEqual({ limit: 30 });
  });

  it.each([{ occasion: 'party' }, { limit: '0' }, { limit: '101' }, { userId: first }])(
    'rejects %j',
    (query) => {
      expect(listOutfitsQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});
