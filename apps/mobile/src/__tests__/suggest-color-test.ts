import type { Color } from '@wardrobe/shared';
import { colorOfPixel, dominantColor } from '../photos/suggestColor';
import { pngBase64, type Rgba } from '../testing/png';

const clear: Rgba = [255, 0, 0, 0];
const red: Rgba = [200, 30, 40, 255];
const green: Rgba = [40, 150, 60, 255];
const blue: Rgba = [40, 100, 210, 255];
const black: Rgba = [10, 10, 10, 255];
const white: Rgba = [250, 250, 250, 255];

const inMiddle = (x: number, y: number) => x >= 3 && x < 9 && y >= 3 && y < 9;

describe('naming a pixel', () => {
  it.each<[Color, number, number, number]>([
    ['black', 15, 15, 18],
    ['white', 244, 244, 240],
    ['grey', 128, 130, 132],
    ['beige', 217, 199, 167],
    ['brown', 111, 70, 40],
    ['navy', 31, 42, 80],
    ['blue', 59, 110, 170],
    ['green', 46, 139, 87],
    ['green', 107, 112, 40],
    ['yellow', 240, 210, 40],
    ['orange', 235, 120, 30],
    ['red', 190, 25, 35],
    ['pink', 240, 150, 180],
    ['purple', 120, 50, 160],
  ])('calls it %s', (name, red, green, blue) => {
    expect(colorOfPixel(red, green, blue)).toBe(name);
  });
});

describe('the main colour of a photo', () => {
  it('counts only the garment in a cutout', () => {
    const png = pngBase64(12, 12, (x, y) => (x < 3 && y < 3 ? blue : clear));

    expect(dominantColor(png, 'cutout')).toBe('blue');
  });

  it('looks at the middle of a photo that has its background', () => {
    const png = pngBase64(12, 12, (x, y) => (inMiddle(x, y) ? red : white));

    expect(dominantColor(png, 'original')).toBe('red');
  });

  it('calls a garment with no leading colour multicolour', () => {
    const stripes = [red, green, blue, black];
    const png = pngBase64(12, 12, (x) => stripes[x % stripes.length]!);

    expect(dominantColor(png, 'cutout')).toBe('multicolour');
  });

  it('suggests nothing when the cutout is empty', () => {
    expect(
      dominantColor(
        pngBase64(4, 4, () => clear),
        'cutout',
      ),
    ).toBeNull();
  });
});
