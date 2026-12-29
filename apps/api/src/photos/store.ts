import { createClient } from '@supabase/supabase-js';
import { decodeJwt } from 'jose';

export const photoBucket = 'photos';

const linkLifetimeSeconds = 60 * 60;
const reuseForMs = (linkLifetimeSeconds / 2) * 1000;
const cacheLimit = 10_000;

const expiryOf = (url: string) => {
  const { exp } = decodeJwt(new URL(url).searchParams.get('token')!);
  return new Date(exp! * 1000).toISOString();
};

export const createPhotoStore = (
  supabaseUrl: string,
  serviceKey: string,
  onSignError: (error: unknown) => void = () => {},
) => {
  const bucket = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  }).storage.from(photoBucket);
  const cache = new Map<string, { url: string; reuseUntil: number }>();

  const reusable = (path: string) => {
    const cached = cache.get(path);
    return cached && cached.reuseUntil > Date.now() ? cached.url : undefined;
  };

  const sign = async (paths: string[]) => {
    const { data, error } = await bucket.createSignedUrls(paths, linkLifetimeSeconds);
    if (error) throw error;
    if (cache.size + data.length > cacheLimit) cache.clear();
    for (const { path, signedUrl } of data) {
      if (path && signedUrl)
        cache.set(path, { url: signedUrl, reuseUntil: Date.now() + reuseForMs });
    }
  };

  return {
    createUploadLink: async (path: string) => {
      const { data, error } = await bucket.createSignedUploadUrl(path);
      if (error) throw error;
      return { path, url: data.signedUrl, expiresAt: expiryOf(data.signedUrl) };
    },

    signedUrls: async (paths: string[]) => {
      const unsigned = paths.filter((path) => !reusable(path));
      if (unsigned.length) await sign(unsigned).catch(onSignError);
      return new Map(
        paths.flatMap((path) => {
          const url = reusable(path);
          return url ? [[path, url] as const] : [];
        }),
      );
    },

    remove: async (paths: string[]) => {
      const { error } = await bucket.remove(paths);
      if (error) throw error;
    },
  };
};

export type PhotoStore = ReturnType<typeof createPhotoStore>;
