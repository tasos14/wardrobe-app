import UPNG from 'upng-js';

export type Rgba = [number, number, number, number];

export const pngBase64 = (width: number, height: number, pixel: (x: number, y: number) => Rgba) => {
  const data = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) data.set(pixel(x, y), (y * width + x) * 4);
  }
  const png = new Uint8Array(UPNG.encode([data.buffer], width, height, 0));
  return btoa(String.fromCharCode(...png));
};
