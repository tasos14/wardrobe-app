import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export const longSidePixels = 1600;

const quality = 0.8;

const formats = { jpeg: SaveFormat.JPEG, webp: SaveFormat.WEBP };

export const preparePhoto = async (uri: string, format: keyof typeof formats) => {
  const bounds = { maxWidth: longSidePixels, maxHeight: longSidePixels };
  const image = await ImageManipulator.manipulate(uri, bounds).renderAsync();
  const saved = await image.saveAsync({ format: formats[format], compress: quality });
  return saved.uri;
};
