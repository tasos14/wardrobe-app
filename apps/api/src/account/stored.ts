import { and, eq, like } from 'drizzle-orm';
import type { Database } from '../database/connection';
import { storageObjects } from '../database/schema';
import type { UserBucket } from './files';

export const filesOf = async (database: Database, bucket: UserBucket, userId: string) => {
  const rows = await database
    .select({ name: storageObjects.name })
    .from(storageObjects)
    .where(and(eq(storageObjects.bucketId, bucket), like(storageObjects.name, `${userId}/%`)))
    .orderBy(storageObjects.name);
  return rows.map(({ name }) => name);
};
