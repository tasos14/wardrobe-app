import type { Item } from '@wardrobe/shared';
import type { items } from '../database/schema';
import type { PhotoStore } from '../photos/store';

type Row = typeof items.$inferSelect;

const toItem = (row: Row, urls: Map<string, string>): Item => ({
  id: row.id,
  category: row.category,
  color: row.color,
  warmth: row.warmth,
  occasions: row.occasions,
  originalPhotoPath: row.originalPhotoPath,
  cutoutPhotoPath: row.cutoutPhotoPath,
  originalPhotoUrl: urls.get(row.originalPhotoPath) ?? null,
  cutoutPhotoUrl: urls.get(row.cutoutPhotoPath ?? '') ?? null,
  brand: row.brand,
  price: row.price,
  purchaseDate: row.purchaseDate,
  notes: row.notes,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  deletedAt: row.deletedAt?.toISOString() ?? null,
});

export const toItems = async (store: PhotoStore, rows: Row[]) => {
  const paths = rows.flatMap((row) => [row.originalPhotoPath, row.cutoutPhotoPath ?? []].flat());
  const urls = await store.signedUrls(paths);
  return rows.map((row) => toItem(row, urls));
};
