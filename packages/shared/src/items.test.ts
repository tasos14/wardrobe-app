import { describe, expect, it } from 'vitest';
import { createItemSchema, listItemsQuerySchema, updateItemSchema } from './index';

const required = {
  category: 'top',
  color: 'navy',
  warmth: 'light',
  occasions: ['work'],
  originalPhotoPath: 'user/photo.jpg',
};

describe('createItemSchema', () => {
  it('needs only the photo, category, colour, warmth and an occasion', () => {
    expect(createItemSchema.parse(required)).toEqual(required);
  });

  it('accepts every detail', () => {
    const item = {
      ...required,
      cutoutPhotoPath: 'user/cutout.png',
      brand: 'Acme',
      price: 19.99,
      purchaseDate: '2026-02-28',
      notes: 'Bought on sale',
    };

    expect(createItemSchema.parse(item)).toEqual(item);
  });

  it('stores blank text as nothing', () => {
    expect(createItemSchema.parse({ ...required, brand: ' ', notes: '' })).toMatchObject({
      brand: null,
      notes: null,
    });
  });

  it.each(Object.keys(required))('needs %s', (field) => {
    expect(createItemSchema.safeParse({ ...required, [field]: undefined }).success).toBe(false);
  });

  it.each([
    { category: 'hat' },
    { color: 'teal' },
    { warmth: 'hot' },
    { occasions: [] },
    { occasions: ['party'] },
    { occasions: ['work', 'work'] },
    { brand: 'a'.repeat(101) },
    { notes: 'a'.repeat(2001) },
    { notes: 'a\u0000b' },
    { price: -1 },
    { price: 1.001 },
    { price: 10_000_000_000 },
    { purchaseDate: '2026-02-30' },
    { purchaseDate: '0000-01-01' },
    { originalPhotoPath: null },
    { originalPhotoPath: '' },
    { originalPhotoPath: 'user/../other/photo.jpg' },
    { originalPhotoPath: 'user//photo.jpg' },
    { cutoutPhotoPath: 'user/./photo.jpg' },
    { userId: 'someone-else' },
    { deletedAt: null },
  ])('rejects %j', (change) => {
    expect(createItemSchema.safeParse({ ...required, ...change }).success).toBe(false);
  });
});

describe('updateItemSchema', () => {
  it('accepts any part of an item and clearing optional values', () => {
    expect(updateItemSchema.parse({})).toEqual({});
    expect(updateItemSchema.parse({ brand: null, price: null, cutoutPhotoPath: null })).toEqual({
      brand: null,
      price: null,
      cutoutPhotoPath: null,
    });
  });

  it.each([{ category: null }, { originalPhotoPath: null }, { occasions: [] }, { id: 'x' }])(
    'rejects %j',
    (change) => {
      expect(updateItemSchema.safeParse(change).success).toBe(false);
    },
  );
});

describe('listItemsQuerySchema', () => {
  it('defaults to the newest 30 items', () => {
    expect(listItemsQuerySchema.parse({})).toEqual({ sort: 'newest', limit: 30 });
  });

  it('reads the limit from text', () => {
    expect(listItemsQuerySchema.parse({ limit: '100' }).limit).toBe(100);
  });

  it.each([
    { limit: '0' },
    { limit: '101' },
    { limit: '1.5' },
    { sort: 'price' },
    { category: ['top', 'bottom'] },
    { q: 'a\u0000' },
    { userId: 'someone-else' },
  ])('rejects %j', (query) => {
    expect(listItemsQuerySchema.safeParse(query).success).toBe(false);
  });
});
