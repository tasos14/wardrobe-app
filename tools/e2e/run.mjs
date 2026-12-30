import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, openSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { apk, app, root, run, startSupabase } from './shared.mjs';

const apiUrl = 'http://127.0.0.1:3000';
const output = `${app}/.maestro/output`;
const startupSeconds = 60;

const healthy = () =>
  fetch(`${apiUrl}/health`).then(
    (response) => response.ok,
    () => false,
  );

const startApi = async () => {
  if (await healthy()) throw new Error('Port 3000 is in use. Stop the running API first.');
  mkdirSync(output, { recursive: true });
  const log = openSync(`${output}/api.log`, 'w');
  const api = spawn('pnpm', ['--filter', '@wardrobe/api', 'start'], {
    cwd: root,
    detached: true,
    stdio: ['ignore', log, log],
    env: {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: '3000',
      SUPABASE_URL: 'http://127.0.0.1:54321',
      DATABASE_URL: 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
    },
  });
  const stop = () => process.kill(-api.pid, 'SIGTERM');
  for (let second = 0; second < startupSeconds; second += 1) {
    if (await healthy()) return stop;
    await sleep(1000);
  }
  stop();
  throw new Error(`The API did not start. See ${output}/api.log`);
};

if (!existsSync(apk)) throw new Error('Build the app first: pnpm e2e:build');

startSupabase();
const stopApi = await startApi();

try {
  run('adb', ['install', '-r', apk]);
  run(
    'maestro',
    [
      'test',
      '--env',
      `EMAIL=e2e-${Date.now()}@example.com`,
      '--test-output-dir',
      output,
      `${app}/.maestro/journey.yaml`,
    ],
    { env: { ...process.env, MAESTRO_CLI_NO_ANALYTICS: '1' } },
  );
} finally {
  stopApi();
}
