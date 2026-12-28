import { createClient } from '@supabase/supabase-js';
import { supabasePublishableKey, supabaseUrl } from '../config';
import { secureStorage } from './secureStorage';

export const sessionStorageKey = 'wardrobe.session';

export const createAuthClient = () =>
  createClient(supabaseUrl(), supabasePublishableKey(), {
    auth: {
      storage: secureStorage,
      storageKey: sessionStorageKey,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  }).auth;

export type AuthClient = ReturnType<typeof createAuthClient>;
