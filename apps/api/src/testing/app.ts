import { inject } from 'vitest';
import { buildApp, type AppOptions } from '../app';

export const buildTestApp = (options: Partial<AppOptions> = {}) => {
  const { apiUrl, databaseUrl } = inject('supabase');
  return buildApp({ supabaseUrl: apiUrl, databaseUrl, ...options });
};

export type TestApp = ReturnType<typeof buildTestApp>;
