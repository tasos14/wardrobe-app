import type { Color } from '@wardrobe/shared';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import UPNG from 'upng-js';

export type PhotoKind = 'cutout' | 'original';

const sampleWidth = 48;
const opaqueFrom = 128;
const leadingShare = 0.4;

const hueOf = (red: number, green: number, blue: number, max: number, chroma: number) => {
  if (max === red) return (60 * ((green - blue) / chroma) + 360) % 360;
  if (max === green) return 60 * ((blue - red) / chroma) + 120;
  return 60 * ((red - green) / chroma) + 240;
};

const neutralOf = (lightness: number): Color => {
  if (lightness > 0.8) return 'white';
  return lightness < 0.22 ? 'black' : 'grey';
};

const redOf = (lightness: number): Color => (lightness > 0.65 ? 'pink' : 'red');

export const colorOfPixel = (red: number, green: number, blue: number): Color => {
  const max = Math.max(red, green, blue);
  const chroma = max - Math.min(red, green, blue);
  const value = max / 255;
  const saturation = max === 0 ? 0 : chroma / max;
  const lightness = (max - chroma / 2) / 255;
  if (value < 0.2) return 'black';
  if (chroma < 30 || saturation < 0.12) return neutralOf(lightness);
  const hue = hueOf(red, green, blue, max, chroma);
  if (hue >= 20 && hue < 65 && saturation < 0.45 && value > 0.6) return 'beige';
  if (hue < 15 || hue >= 345) return redOf(lightness);
  if (hue < 45 && value < 0.65) return 'brown';
  if (hue < 40) return 'orange';
  if (hue < 70) return value < 0.6 ? 'green' : 'yellow';
  if (hue < 170) return 'green';
  if (hue < 255) return hue >= 200 && lightness < 0.3 ? 'navy' : 'blue';
  if (hue < 300) return 'purple';
  return value < 0.65 ? 'purple' : 'pink';
};

const isInMiddle = (index: number, width: number, height: number) => {
  const x = (index % width) / width;
  const y = Math.floor(index / width) / height;
  return x >= 0.25 && x < 0.75 && y >= 0.25 && y < 0.75;
};

const bytesOf = (base64: string) => Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));

export const dominantColor = (pngBase64: string, kind: PhotoKind): Color | null => {
  const image = UPNG.decode(bytesOf(pngBase64).buffer);
  const pixels = new Uint8Array(UPNG.toRGBA8(image)[0]!);
  const counts = new Map<Color, number>();
  let counted = 0;
  for (let index = 0; index < image.width * image.height; index += 1) {
    const [red, green, blue, alpha] = pixels.subarray(index * 4, index * 4 + 4);
    const isGarment =
      kind === 'cutout' ? alpha! >= opaqueFrom : isInMiddle(index, image.width, image.height);
    if (!isGarment) continue;
    const color = colorOfPixel(red!, green!, blue!);
    counts.set(color, (counts.get(color) ?? 0) + 1);
    counted += 1;
  }
  const [leading] = [...counts].sort(([, first], [, second]) => second - first);
  if (!leading) return null;
  return leading[1] / counted < leadingShare ? 'multicolour' : leading[0];
};

export const suggestColor = async (uri: string, kind: PhotoKind) => {
  const context = ImageManipulator.manipulate(uri).resize({ width: sampleWidth });
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  return base64 ? dominantColor(base64, kind) : null;
};
