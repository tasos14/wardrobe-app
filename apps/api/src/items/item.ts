import type { Item } from '@wardrobe/shared';
import type { Database } from '../database/connection';
import type { items } from '../database/schema';
import type { PhotoStore } from '../photos/store';
import { wearsOf, type Wear } from './wears';

type Row = typeof items.$inferSelect;

const neverWorn: Wear = { timesWorn: 0, lastWorn: null };

const toItem = (row: Row, urls: Map<string, string>, wear: Wear): Item => ({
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
  timesWorn: wear.timesWorn,
  lastWorn: wear.lastWorn,
  createdAt: row.createdAt.toISOString(),
  updatedAt: row.updatedAt.toISOString(),
  deletedAt: row.deletedAt?.toISOString() ?? null,
});

export const toItems = async (database: Database, store: PhotoStore, rows: Row[]) => {
  const paths = rows.flatMap((row) => [row.originalPhotoPath, row.cutoutPhotoPath ?? []].flat());
  const [urls, wears] = await Promise.all([store.signedUrls(paths), wearsOf(database, rows)]);
  return rows.map((row) => toItem(row, urls, wears.get(row.id) ?? neverWorn));
};
