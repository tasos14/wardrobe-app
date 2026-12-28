export const apiUrl = () => process.env.EXPO_PUBLIC_API_URL ?? 'http://10.0.2.2:3000';

export const supabaseUrl = () => process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://10.0.2.2:54321';

export const supabasePublishableKey = () => {
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!key) throw new Error('Set EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env');
  return key;
};
