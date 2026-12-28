import { Image } from 'react-native';

export type CutoutResult = { status: 'cutout'; uri: string } | { status: 'unavailable' };

export const cutoutTimeoutMs = 30_000;

const unavailable: CutoutResult = { status: 'unavailable' };

const isBlank = async (uri: string) => {
  const { width, height } = await Image.getSize(uri);
  return width <= 1 && height <= 1;
};

const runLibrary = async (photoUri: string): Promise<CutoutResult> => {
  const { removeBackground } = await import('@six33/react-native-bg-removal');
  const uri = await removeBackground(photoUri);
  if (!uri || uri === photoUri || (await isBlank(uri))) return unavailable;
  return { status: 'cutout', uri };
};

export const createCutout = async (photoUri: string): Promise<CutoutResult> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<CutoutResult>((resolve) => {
    timer = setTimeout(resolve, cutoutTimeoutMs, unavailable);
  });

  try {
    return await Promise.race([runLibrary(photoUri), timeout]);
  } catch {
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
};
