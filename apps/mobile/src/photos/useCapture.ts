import { useRef, useState } from 'react';
import { createCutout } from '../cutout/createCutout';
import type { TranslationKey } from '../i18n';
import { pickPhoto, type PhotoSource } from './pickPhoto';
import { preparePhoto } from './preparePhoto';

export type Cutout = { status: 'working' | 'unavailable' } | { status: 'ready'; uri: string };

export interface Capture {
  originalUri: string;
  cutout: Cutout;
}

const cutoutOf = async (originalUri: string): Promise<Cutout> => {
  const result = await createCutout(originalUri);
  if (result.status === 'unavailable') return result;
  try {
    return { status: 'ready', uri: await preparePhoto(result.uri, 'webp') };
  } catch {
    return { status: 'unavailable' };
  }
};

export const useCapture = () => {
  const [capture, setCapture] = useState<Capture | null>(null);
  const [error, setError] = useState<TranslationKey | null>(null);
  const [preparing, setPreparing] = useState(false);
  const latest = useRef(0);

  const removeBackground = async (originalUri: string) => {
    const attempt = ++latest.current;
    setCapture({ originalUri, cutout: { status: 'working' } });
    const cutout = await cutoutOf(originalUri);
    if (attempt === latest.current) setCapture({ originalUri, cutout });
  };

  const prepare = async (uri: string) => {
    try {
      void removeBackground(await preparePhoto(uri, 'jpeg'));
    } catch {
      setError('errorPreparePhoto');
    }
  };

  const clear = () => {
    latest.current += 1;
    setCapture(null);
    setError(null);
  };

  const start = async (source: PhotoSource, onPicked: () => void) => {
    setPreparing(true);
    setError(null);
    try {
      const picked = await pickPhoto(source);
      if (picked === 'denied') setError('errorCameraDenied');
      else if (picked) {
        clear();
        onPicked();
        await prepare(picked);
      }
    } catch {
      setError('errorPhotoPicker');
    }
    setPreparing(false);
  };

  const retryCutout = () => {
    if (capture) void removeBackground(capture.originalUri);
  };

  return { capture, error, preparing, start, retryCutout, clear };
};
