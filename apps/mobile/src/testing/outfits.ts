import type { Category, Item, Outfit } from '@wardrobe/shared';
import { item } from './items';

export const outfitId = '9a1d0c9e-4a53-4f0e-9a43-6f6f0b7a2d99';

const numbers: Record<string, number> = {
  Shirt: 1,
  Jeans: 2,
  Dress: 3,
  Boots: 4,
  Coat: 5,
  Scarf: 6,
  Loafers: 7,
  Parka: 8,
};

export const piece = (brand: string, category: Category, overrides: Partial<Item> = {}) =>
  item({
    id: `6f6f5a3e-0000-4000-8000-${String(numbers[brand]).padStart(12, '0')}`,
    brand,
    category,
    ...overrides,
  });

export const shirt = piece('Shirt', 'top');
export const jeans = piece('Jeans', 'bottom');
export const dress = piece('Dress', 'one_piece');
export const boots = piece('Boots', 'shoes');
export const coat = piece('Coat', 'outer');
export const scarf = piece('Scarf', 'accessory');
export const loafers = piece('Loafers', 'shoes');
export const parka = piece('Parka', 'outer');

export const closet = [shirt, jeans, dress, boots, coat, scarf, loafers, parka];

export const outfit = (overrides: Partial<Outfit> = {}): Outfit => ({
  id: outfitId,
  name: 'Office',
  items: [shirt, jeans, boots],
  incomplete: false,
  createdAt: '2026-03-01T09:30:00.000Z',
  updatedAt: '2026-03-01T09:30:00.000Z',
  deletedAt: null,
  ...overrides,
});
