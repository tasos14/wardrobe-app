import { execFileSync } from 'node:child_process';

export const supabaseCli = (args: string[]) =>
  execFileSync('pnpm', ['--workspace-root', 'exec', 'supabase', '--agent', 'no', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });

const statusValue = (status: string, name: string) => {
  const value = new RegExp(`^${name}="(.*)"$`, 'm').exec(status)?.[1];
  if (!value) throw new Error(`Local Supabase did not report ${name}. Run pnpm db:start.`);
  return value;
};

export const localSupabase = () => {
  const status = supabaseCli(['status', '-o', 'env']);
  return {
    apiUrl: statusValue(status, 'API_URL'),
    databaseUrl: statusValue(status, 'DB_URL'),
    anonKey: statusValue(status, 'ANON_KEY'),
    publishableKey: statusValue(status, 'PUBLISHABLE_KEY'),
    serviceRoleKey: statusValue(status, 'SERVICE_ROLE_KEY'),
  };
};

export type SupabaseSettings = ReturnType<typeof localSupabase>;
