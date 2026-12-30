import { app, run, startSupabase, supabaseValue } from './shared.mjs';

const architecture = process.arch === 'arm64' ? 'arm64-v8a' : 'x86_64';

startSupabase();

const env = {
  ...process.env,
  WARDROBE_LOCAL_HTTP: 'true',
  EXPO_PUBLIC_API_URL: 'http://10.0.2.2:3000',
  EXPO_PUBLIC_SUPABASE_URL: 'http://10.0.2.2:54321',
  EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: supabaseValue('PUBLISHABLE_KEY'),
  NODE_ENV: 'production',
};

run('pnpm', ['exec', 'expo', 'prebuild', '--platform', 'android', '--clean', '--no-install'], {
  cwd: app,
  env,
});
run('./gradlew', ['app:assembleRelease', `-PreactNativeArchitectures=${architecture}`], {
  cwd: `${app}/android`,
  env,
});
