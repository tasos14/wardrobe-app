import type { PhotoContentType } from '@wardrobe/shared';
import { createUpload } from '../api';
import { supabaseUrl } from '../config';

export const uploadTimeoutMs = 120_000;

export interface LocalPhoto {
  uri: string;
  contentType: PhotoContentType;
}

export const onSupabase = (link: string) => {
  const { pathname, search } = new URL(link);
  return `${supabaseUrl()}${pathname}${search}`;
};

const formFor = ({ uri, contentType }: LocalPhoto) => {
  const form = new FormData();
  form.append('cacheControl', '3600');
  form.append('', { uri, type: contentType, name: 'photo' } as unknown as Blob);
  return form;
};

const send = (url: string, photo: LocalPhoto, onProgress: (fraction: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const fail = () => reject(new Error('Upload failed'));
    request.open('PUT', url);
    request.timeout = uploadTimeoutMs;
    request.upload.onprogress = ({ loaded, total }) => {
      if (total > 0) onProgress(loaded / total);
    };
    request.onload = () => (request.status >= 200 && request.status < 300 ? resolve() : fail());
    request.onerror = fail;
    request.ontimeout = fail;
    request.send(formFor(photo));
  });

export const uploadPhoto = async (
  photo: LocalPhoto,
  accessToken: string,
  onProgress: (fraction: number) => void,
) => {
  const { path, url } = await createUpload(accessToken, photo.contentType);
  await send(onSupabase(url), photo, onProgress);
  return path;
};
