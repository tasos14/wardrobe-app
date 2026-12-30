import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const root = fileURLToPath(new URL('../../', import.meta.url));
export const app = `${root}apps/mobile`;
export const apk = `${app}/android/app/build/outputs/apk/release/app-release.apk`;

export const run = (command, args, options = {}) =>
  execFileSync(command, args, { cwd: root, stdio: 'inherit', ...options });

export const capture = (command, args) =>
  execFileSync(command, args, {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  });

const supabase = (args) => ['exec', 'supabase', '--agent', 'no', ...args];

export const startSupabase = () => {
  run('pnpm', supabase(['start']), { stdio: ['ignore', 'ignore', 'inherit'] });
  run('pnpm', supabase(['migration', 'up']));
};

export const supabaseValue = (name) => {
  const status = capture('pnpm', supabase(['status', '-o', 'env']));
  const value = new RegExp(`^${name}="(.*)"$`, 'm').exec(status)?.[1];
  if (!value) throw new Error(`Local Supabase did not report ${name}.`);
  return value;
};
