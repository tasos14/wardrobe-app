import { z } from 'zod';
import { localSupabase } from './supabase/cli';

const environmentSchema = z.object({
  SUPABASE_URL: z.url(),
  DATABASE_URL: z.url(),
  SUPABASE_SERVICE_KEY: z.string().optional(),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().default(3000),
});

const isLocal = (url: string) => ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);

const localServiceKey = () => localSupabase().serviceRoleKey;

const serviceKeyFor = (supabaseUrl: string, given: string | undefined, fromLocal: () => string) => {
  if (given) return given;
  if (isLocal(supabaseUrl)) return fromLocal();
  throw new Error('Set SUPABASE_SERVICE_KEY to the service key of the Supabase project.');
};

export const readConfig = (environment: NodeJS.ProcessEnv, fromLocal = localServiceKey) => {
  const values = environmentSchema.parse(environment);
  return {
    supabaseUrl: values.SUPABASE_URL,
    databaseUrl: values.DATABASE_URL,
    supabaseServiceKey: serviceKeyFor(values.SUPABASE_URL, values.SUPABASE_SERVICE_KEY, fromLocal),
    host: values.HOST,
    port: values.PORT,
  };
};
