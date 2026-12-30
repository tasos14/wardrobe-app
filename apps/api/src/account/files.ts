import { createClient } from '@supabase/supabase-js';
import { photoBucket } from '../photos/store';

export const exportBucket = 'exports';

export const userBuckets = [photoBucket, exportBucket] as const;

export type UserBucket = (typeof userBuckets)[number];

const batchSize = 100;

export const createFileStore = (supabaseUrl: string, serviceKey: string) => {
  const { storage, auth } = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    download: async (bucket: UserBucket, path: string) => {
      const { data, error } = await storage.from(bucket).download(path);
      if (error) throw error;
      return data;
    },

    upload: async (bucket: UserBucket, path: string, contents: Blob) => {
      const { error } = await storage.from(bucket).upload(path, contents);
      if (error) throw error;
    },

    downloadLink: async (bucket: UserBucket, path: string, seconds: number, filename: string) => {
      const { data, error } = await storage
        .from(bucket)
        .createSignedUrl(path, seconds, { download: filename });
      if (error) throw error;
      return data.signedUrl;
    },

    remove: async (bucket: UserBucket, paths: string[]) => {
      for (let start = 0; start < paths.length; start += batchSize) {
        const { error } = await storage.from(bucket).remove(paths.slice(start, start + batchSize));
        if (error) throw error;
      }
    },

    findAccount: async (userId: string) => {
      const { data, error } = await auth.admin.getUserById(userId);
      if (error) throw error;
      return data.user;
    },

    deleteAccount: async (userId: string) => {
      const { error } = await auth.admin.deleteUser(userId);
      if (error && error.code !== 'user_not_found') throw error;
    },
  };
};

export type FileStore = ReturnType<typeof createFileStore>;
