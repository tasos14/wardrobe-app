import { useRef, useState } from 'react';
import { useAccessToken } from '../auth/useAccessToken';
import { uploadPhoto, type LocalPhoto } from './uploadPhoto';

export interface PhotosToUpload {
  originalUri: string;
  cutoutUri: string | null;
}

export interface UploadedPhotos {
  originalPhotoPath: string;
  cutoutPhotoPath: string | null;
}

const filesIn = ({ originalUri, cutoutUri }: PhotosToUpload): LocalPhoto[] => [
  { uri: originalUri, contentType: 'image/jpeg' },
  ...(cutoutUri ? [{ uri: cutoutUri, contentType: 'image/webp' } as const] : []),
];

export const useUpload = () => {
  const accessToken = useAccessToken();
  const [fraction, setFraction] = useState<number | null>(null);
  const uploadedPaths = useRef(new Map<string, string>());

  const uploadAll = async (files: LocalPhoto[]) => {
    const paths: string[] = [];
    for (const [index, file] of files.entries()) {
      const report = (done: number) => setFraction((index + done) / files.length);
      report(0);
      const path =
        uploadedPaths.current.get(file.uri) ??
        (await uploadPhoto(file, await accessToken(), report));
      uploadedPaths.current.set(file.uri, path);
      paths.push(path);
    }
    return paths;
  };

  const upload = async (photos: PhotosToUpload): Promise<UploadedPhotos | null> => {
    try {
      const [originalPhotoPath, cutoutPhotoPath = null] = await uploadAll(filesIn(photos));
      return { originalPhotoPath: originalPhotoPath!, cutoutPhotoPath };
    } catch {
      return null;
    } finally {
      setFraction(null);
    }
  };

  const forget = () => uploadedPaths.current.clear();

  return { fraction, upload, forget };
};
