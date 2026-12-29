import { buildApp } from './app';
import { readConfig } from './config';
import { connectDatabase } from './database/connection';
import { removeAbandonedUploads, scheduleCleanup } from './photos/cleanup';
import { createPhotoStore } from './photos/store';

const { host, port, supabaseUrl, databaseUrl, supabaseServiceKey } = readConfig(process.env);

const app = buildApp({ supabaseUrl, databaseUrl, supabaseServiceKey, logger: {} });

await app.listen({ host, port });

const database = connectDatabase(databaseUrl);
const store = createPhotoStore(supabaseUrl, supabaseServiceKey);

scheduleCleanup(
  () => removeAbandonedUploads(database, store),
  (error) => app.log.error({ err: error }, 'upload cleanup failed'),
);
