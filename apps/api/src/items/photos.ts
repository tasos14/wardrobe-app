import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { storageObjects } from '../database/schema';
import { validationFailed } from '../errors';
import { photoBucket } from '../photos/store';

export interface PhotoPaths {
  originalPhotoPath?: string;
  cutoutPhotoPath?: string | null;
}

const storedNames = async (database: Database, paths: string[]) => {
  if (paths.length === 0) return new Set<string>();
  const rows = await database
    .select({ name: storageObjects.name })
    .from(storageObjects)
    .where(and(eq(storageObjects.bucketId, photoBucket), inArray(storageObjects.name, paths)));
  return new Set(rows.map(({ name }) => name));
};

export const assertOwnPhotos = async (
  database: Database,
  userId: string,
  { originalPhotoPath, cutoutPhotoPath }: PhotoPaths,
) => {
  const sent = Object.entries({ originalPhotoPath, cutoutPhotoPath }).flatMap(([field, path]) =>
    path ? [{ field, path }] : [],
  );
  const own = sent.map(({ path }) => path).filter((path) => path.startsWith(`${userId}/`));
  const stored = await storedNames(database, own);
  const missing = sent.filter(({ path }) => !stored.has(path));
  if (missing.length === 0) return;
  throw validationFailed(
    Object.fromEntries(missing.map(({ field }) => [field, 'Photo not found'])),
  );
};
