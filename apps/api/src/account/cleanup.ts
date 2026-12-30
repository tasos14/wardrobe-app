import { and, eq, or, sql } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { storageObjects } from '../database/schema';
import { exportLifetimeSeconds } from './export';
import { exportBucket, userBuckets, type FileStore, type UserBucket } from './files';

const userFolder = '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/';

const expiredExport = and(
  eq(storageObjects.bucketId, exportBucket),
  sql`${storageObjects.createdAt} < now() - make_interval(secs => ${exportLifetimeSeconds})`,
);

const ofDeletedUser = sql`${storageObjects.name} ~ ${userFolder} and not exists (
  select 1 from auth.users
  where auth.users.id::text = split_part(${storageObjects.name}, '/', 1)
)`;

const expiredIn = async (database: Database, bucket: UserBucket) => {
  const rows = await database
    .select({ name: storageObjects.name })
    .from(storageObjects)
    .where(and(eq(storageObjects.bucketId, bucket), or(expiredExport, ofDeletedUser)));
  return rows.map(({ name }) => name);
};

export const removeExpiredFiles = async (database: Database, files: FileStore) => {
  for (const bucket of userBuckets) {
    await files.remove(bucket, await expiredIn(database, bucket));
  }
};
