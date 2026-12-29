import type { Item } from '@wardrobe/shared';

export const itemId = '6f1d0c9e-4a53-4f0e-9a43-6f6f0b7a2d11';

export const item = (overrides: Partial<Item> = {}): Item => ({
  id: itemId,
  category: 'top',
  color: 'navy',
  warmth: 'light',
  occasions: ['work'],
  originalPhotoPath: 'user/old.jpg',
  cutoutPhotoPath: null,
  originalPhotoUrl: 'http://127.0.0.1:54321/storage/v1/object/sign/photos/user/old.jpg?token=t',
  cutoutPhotoUrl: null,
  brand: 'Acme',
  price: 19.99,
  purchaseDate: '2026-02-28',
  notes: 'Dry clean',
  timesWorn: 0,
  lastWorn: null,
  createdAt: '2026-03-01T09:30:00.000Z',
  updatedAt: '2026-03-01T09:30:00.000Z',
  deletedAt: null,
  ...overrides,
});
