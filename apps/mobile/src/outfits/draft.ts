import type { Category, Item } from '@wardrobe/shared';

export type Body = 'separates' | 'one_piece';

export interface Target {
  category: Category;
  replacing?: string;
}

export const bodies: Body[] = ['separates', 'one_piece'];

const bodyOfCategory: Partial<Record<Category, Body>> = {
  top: 'separates',
  bottom: 'separates',
  one_piece: 'one_piece',
};

export const slotsOf = (body: Body): Category[] => [
  ...(body === 'separates' ? (['top', 'bottom'] as const) : (['one_piece'] as const)),
  'shoes',
  'outer',
  'accessory',
];

export const holdsMany = (category: Category) => category === 'outer' || category === 'accessory';

export const startingBody = (pieces: Item[]): Body =>
  pieces.some(({ category }) => category === 'one_piece') ? 'one_piece' : 'separates';

export const bodyAfterPicking = (current: Body, { category }: Item) =>
  bodyOfCategory[category] ?? current;

const isUsedBy = (body: Body, { category }: Item) => (bodyOfCategory[category] ?? body) === body;

export const splitByBody = (pieces: Item[], body: Body) => ({
  used: pieces.filter((piece) => isUsedBy(body, piece)),
  kept: pieces.filter((piece) => !isUsedBy(body, piece)),
});

export const withPiece = (pieces: Item[], chosen: Item, { category, replacing }: Target) => {
  const isReplaced = (piece: Item) =>
    holdsMany(category) ? piece.id === replacing : piece.category === category;
  return [...pieces.filter((piece) => !isReplaced(piece) && piece.id !== chosen.id), chosen];
};

const missingCategories = (pieces: Item[]): ('top' | 'bottom' | 'shoes')[] => {
  const lacks = (wanted: Category) => !pieces.some(({ category }) => category === wanted);
  const body = lacks('one_piece') ? (['top', 'bottom'] as const) : [];
  return [...body, 'shoes' as const].filter(lacks);
};

export const gapsIn = (pieces: Item[]) => ({
  deleted: pieces.filter(({ deletedAt }) => deletedAt !== null),
  missing: missingCategories(pieces),
});
