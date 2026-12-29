import { useRef, useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { uploadPhoto, type LocalPhoto } from './uploadPhoto';

export interface PhotosToUpload {
  originalUri: string;
  cutoutUri: string | null;
}

export interface UploadedPhotos {
  originalPhotoPath: string;
  cutoutPhotoPath: string | null;
}

type UploadState =
  { status: 'idle' | 'failed' | 'done' } | { status: 'uploading'; fraction: number };

const filesIn = ({ originalUri, cutoutUri }: PhotosToUpload): LocalPhoto[] => [
  { uri: originalUri, contentType: 'image/jpeg' },
  ...(cutoutUri ? [{ uri: cutoutUri, contentType: 'image/webp' } as const] : []),
];

export const useUpload = (onUploaded?: (photos: UploadedPhotos) => void) => {
  const { auth } = useAuth();
  const [state, setState] = useState<UploadState>({ status: 'idle' });
  const uploadedPaths = useRef(new Map<string, string>());

  const accessToken = async () => {
    const { data } = await auth.getSession();
    if (!data.session) throw new Error('Signed out');
    return data.session.access_token;
  };

  const uploadAll = async (files: LocalPhoto[]) => {
    const paths: string[] = [];
    for (const [index, file] of files.entries()) {
      const report = (fraction: number) =>
        setState({ status: 'uploading', fraction: (index + fraction) / files.length });
      report(0);
      const path =
        uploadedPaths.current.get(file.uri) ??
        (await uploadPhoto(file, await accessToken(), report));
      uploadedPaths.current.set(file.uri, path);
      paths.push(path);
    }
    return paths;
  };

  const upload = async (photos: PhotosToUpload) => {
    setState({ status: 'uploading', fraction: 0 });
    try {
      const [originalPhotoPath, cutoutPhotoPath = null] = await uploadAll(filesIn(photos));
      setState({ status: 'done' });
      onUploaded?.({ originalPhotoPath: originalPhotoPath!, cutoutPhotoPath });
    } catch {
      setState({ status: 'failed' });
    }
  };

  const reset = () => {
    uploadedPaths.current.clear();
    setState({ status: 'idle' });
  };

  return { state, upload, reset };
};
