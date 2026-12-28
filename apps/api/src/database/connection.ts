import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';

export const connectDatabase = (url: string) =>
  drizzle({ client: postgres(url, { onnotice: () => {} }) });

export type Database = ReturnType<typeof connectDatabase>;
