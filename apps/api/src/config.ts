import { z } from 'zod';

const environmentSchema = z.object({
  SUPABASE_URL: z.url(),
  DATABASE_URL: z.url(),
  HOST: z.string().default('0.0.0.0'),
  PORT: z.coerce.number().int().default(3000),
});

export const readConfig = (environment: NodeJS.ProcessEnv) => {
  const values = environmentSchema.parse(environment);
  return {
    supabaseUrl: values.SUPABASE_URL,
    databaseUrl: values.DATABASE_URL,
    host: values.HOST,
    port: values.PORT,
  };
};
