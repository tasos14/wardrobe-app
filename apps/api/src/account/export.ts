import { randomUUID } from 'node:crypto';
import { openAsBlob } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DataExport } from '@wardrobe/shared';
import { downloadZip } from 'client-zip';
import { eq } from 'drizzle-orm';
import { decodeJwt } from 'jose';
import type { Database } from '../database/connection';
import {
  items,
  outfitItems,
  outfits,
  profiles,
  suggestionFeedback,
  wearLogItems,
  wearLogs,
} from '../database/schema';
import { unauthorized } from '../errors';
import { photoBucket } from '../photos/store';
import { exportBucket, type FileStore } from './files';
import { filesOf } from './stored';

export const exportLifetimeSeconds = 24 * 60 * 60;

const archiveName = 'wardrobe-export.zip';

type OwnedTable =
  | typeof profiles
  | typeof items
  | typeof outfits
  | typeof outfitItems
  | typeof wearLogs
  | typeof wearLogItems
  | typeof suggestionFeedback;

const rowsOf = (database: Database, userId: string) =>
  database.transaction(
    async (transaction) => {
      const owned = <Table extends OwnedTable>(table: Table) =>
        transaction
          .select()
          .from(table as OwnedTable)
          .where(eq(table.userId, userId))
          .orderBy(table.id) as unknown as Promise<Table['$inferSelect'][]>;
      const [profile] = await owned(profiles);
      return {
        profiles: profile,
        items: await owned(items),
        outfits: await owned(outfits),
        outfitItems: await owned(outfitItems),
        wearLogs: await owned(wearLogs),
        wearLogItems: await owned(wearLogItems),
        suggestionFeedback: await owned(suggestionFeedback),
      };
    },
    { isolationLevel: 'repeatable read' },
  );

const dataOf = async (database: Database, files: FileStore, userId: string) => {
  const { id, email, created_at: createdAt } = await files.findAccount(userId);
  const rows = await rowsOf(database, userId);
  return JSON.stringify({ account: { id, email, createdAt }, ...rows }, null, 2);
};

async function* entries(database: Database, files: FileStore, userId: string) {
  yield { name: 'data.json', input: await dataOf(database, files, userId) };
  for (const path of await filesOf(database, photoBucket, userId)) {
    const name = `photos/${path.slice(userId.length + 1)}`;
    yield { name, input: await files.download(photoBucket, path) };
  }
}

const storeArchive = async (database: Database, files: FileStore, userId: string, path: string) => {
  const folder = await mkdtemp(join(tmpdir(), 'wardrobe-export-'));
  try {
    const archive = join(folder, archiveName);
    await writeFile(archive, downloadZip(entries(database, files, userId)).body!);
    await files.upload(exportBucket, path, await openAsBlob(archive, { type: 'application/zip' }));
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
};

const discardIfAccountGone = async (files: FileStore, userId: string, path: string) => {
  try {
    await files.findAccount(userId);
  } catch (error) {
    await files.remove(exportBucket, [path]);
    throw (error as { code?: string }).code === 'user_not_found' ? unauthorized() : error;
  }
};

const expiryOf = (url: string) => {
  const { exp } = decodeJwt(new URL(url).searchParams.get('token')!);
  return new Date(exp! * 1000).toISOString();
};

const createExport = async (
  database: Database,
  files: FileStore,
  userId: string,
): Promise<DataExport> => {
  const path = `${userId}/${randomUUID()}.zip`;
  await storeArchive(database, files, userId, path);
  await discardIfAccountGone(files, userId, path);
  const earlier = (await filesOf(database, exportBucket, userId)).filter((name) => name !== path);
  await files.remove(exportBucket, earlier);
  const url = await files.downloadLink(exportBucket, path, exportLifetimeSeconds, archiveName);
  return { url, expiresAt: expiryOf(url) };
};

export const exportCreator = (database: Database, files: FileStore) => {
  const running = new Map<string, Promise<DataExport>>();

  return (userId: string) => {
    const current =
      running.get(userId) ??
      createExport(database, files, userId).finally(() => running.delete(userId));
    running.set(userId, current);
    return current;
  };
};
