import type { Database } from '../database/connection';
import { userBuckets, type FileStore } from './files';
import { filesOf } from './stored';

const removeFiles = async (database: Database, files: FileStore, userId: string) => {
  for (const bucket of userBuckets) {
    await files.remove(bucket, await filesOf(database, bucket, userId));
  }
};

export const deleteAccount = async (database: Database, files: FileStore, userId: string) => {
  await removeFiles(database, files, userId);
  await files.deleteAccount(userId);
  await removeFiles(database, files, userId);
};
