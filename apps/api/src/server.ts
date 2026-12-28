import { buildApp } from './app';
import { readConfig } from './config';

const { host, port, supabaseUrl, databaseUrl } = readConfig(process.env);

const app = buildApp({ supabaseUrl, databaseUrl, logger: {} });

await app.listen({ host, port });
