import type { Rgb } from './seed-photo';

export const colors = {
  black: [20, 20, 20],
  white: [245, 245, 245],
  grey: [128, 128, 128],
  beige: [213, 196, 161],
  brown: [110, 70, 40],
  navy: [25, 35, 80],
  blue: [50, 100, 200],
  green: [50, 130, 70],
  red: [190, 40, 45],
  pink: [235, 150, 175],
  multicolour: [150, 90, 160],
} as const satisfies Record<string, Rgb>;

type SeedItem = {
  key: string;
  category: 'top' | 'bottom' | 'one_piece' | 'outer' | 'shoes' | 'accessory';
  color: keyof typeof colors;
  warmth: 'light' | 'medium' | 'warm';
  occasions: ('work' | 'casual' | 'formal' | 'sport')[];
  price: number | null;
};

const item = (
  key: string,
  category: SeedItem['category'],
  color: SeedItem['color'],
  warmth: SeedItem['warmth'],
  occasions: SeedItem['occasions'],
  price: number | null = null,
): SeedItem => ({ key, category, color, warmth, occasions, price });

export const items = [
  item('white-shirt', 'top', 'white', 'light', ['work', 'formal'], 45),
  item('navy-tee', 'top', 'navy', 'light', ['casual'], 18),
  item('grey-sweater', 'top', 'grey', 'warm', ['work', 'casual'], 70),
  item('red-blouse', 'top', 'red', 'medium', ['work', 'casual']),
  item('running-top', 'top', 'green', 'light', ['sport'], 30),
  item('blue-jeans', 'bottom', 'blue', 'medium', ['casual'], 80),
  item('black-trousers', 'bottom', 'black', 'medium', ['work', 'formal'], 90),
  item('beige-chinos', 'bottom', 'beige', 'medium', ['work', 'casual'], 55),
  item('black-shorts', 'bottom', 'black', 'light', ['sport', 'casual']),
  item('pink-dress', 'one_piece', 'pink', 'light', ['casual', 'formal'], 65),
  item('black-dress', 'one_piece', 'black', 'medium', ['formal', 'work'], 120),
  item('navy-blazer', 'outer', 'navy', 'medium', ['work', 'formal'], 150),
  item('brown-coat', 'outer', 'brown', 'warm', ['work', 'casual', 'formal'], 210),
  item('white-sneakers', 'shoes', 'white', 'light', ['casual', 'work'], 85),
  item('black-shoes', 'shoes', 'black', 'medium', ['work', 'formal'], 130),
  item('running-shoes', 'shoes', 'grey', 'light', ['sport'], 110),
  item('brown-belt', 'accessory', 'brown', 'light', ['work', 'casual'], 25),
  item('patterned-scarf', 'accessory', 'multicolour', 'warm', ['casual', 'formal']),
];

export const outfits = [
  { name: 'Office', itemKeys: ['white-shirt', 'black-trousers', 'black-shoes', 'navy-blazer'] },
  { name: 'Weekend', itemKeys: ['navy-tee', 'blue-jeans', 'white-sneakers', 'brown-belt'] },
  { name: 'Evening', itemKeys: ['black-dress', 'black-shoes', 'brown-coat'] },
  { name: 'Run', itemKeys: ['running-top', 'black-shorts', 'running-shoes'] },
];
