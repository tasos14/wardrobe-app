import type { Item } from '@wardrobe/shared';
import type { items } from '../database/schema';

export const toItem = (row: typeof items.$inferSelect): Item => ({
  id: row.id,
  category: row.category,
  color: row.color,
  warmth: row.warmth,
  occasions: row.occasions,
  originalPhotoPath: row.originalPhotoPath,
  cutoutPhotoPath: row.cutoutPhotoPath,
  brand: row.brand,
  price: row.price,
  purchaseDate: row.purchaseDate,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  deletedAt: row.deletedAt?.toISOString() ?? null,
});
