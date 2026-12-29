import { inject } from 'vitest';
import { buildApp, type AppOptions } from '../app';

export const buildTestApp = (options: Partial<AppOptions> = {}) => {
  const { apiUrl, databaseUrl, serviceRoleKey } = inject('supabase');
  return buildApp({
    supabaseUrl: apiUrl,
    databaseUrl,
    supabaseServiceKey: serviceRoleKey,
    ...options,
  });
};

export type TestApp = ReturnType<typeof buildTestApp>;
