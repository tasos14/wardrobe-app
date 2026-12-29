import { and, eq, notExists, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { items, storageObjects } from '../database/schema';
import { photoBucket, type PhotoStore } from './store';

export const cleanupIntervalMs = 60 * 60 * 1000;

const batchSize = 100;

const abandonedUploads = async (database: Database) => {
  const unusedBy = (column: typeof items.originalPhotoPath | typeof items.cutoutPhotoPath) =>
    notExists(database.select({ id: items.id }).from(items).where(eq(column, storageObjects.name)));
  const rows = await database
    .select({ name: storageObjects.name })
    .from(storageObjects)
    .where(
      and(
        eq(storageObjects.bucketId, photoBucket),
        sql`${storageObjects.createdAt} < now() - interval '24 hours'`,
        unusedBy(items.originalPhotoPath),
        unusedBy(items.cutoutPhotoPath),
      ),
    );
  return rows.map(({ name }) => name);
};

export const removeAbandonedUploads = async (database: Database, store: PhotoStore) => {
  const paths = await abandonedUploads(database);
  for (let start = 0; start < paths.length; start += batchSize) {
    await store.remove(paths.slice(start, start + batchSize));
  }
};

export const scheduleCleanup = (job: () => Promise<void>, onError: (error: unknown) => void) => {
  const run = () => void job().catch(onError);
  run();
  const timer = setInterval(run, cleanupIntervalMs);
  return () => clearInterval(timer);
};
