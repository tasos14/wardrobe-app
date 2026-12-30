import {
  categorySchema,
  createItemSchema,
  occasionSchema,
  type Category,
  type Color,
  type Item,
  type NewItem,
  type Occasion,
  type Warmth,
} from '@wardrobe/shared';
import type { TranslationKey } from '../i18n';

export interface Draft {
  category: Category | null;
  color: Color | null;
  warmth: Warmth | null;
  occasions: Occasion[] | null;
  brand: string;
  price: string;
  purchaseDate: string;
  notes: string;
}

export type Details = Omit<NewItem, 'originalPhotoPath' | 'cutoutPhotoPath' | 'requestId'>;

export type ItemChanges = Omit<NewItem, 'originalPhotoPath'> & { originalPhotoPath?: string };

const defaults: Record<Category, { warmth: Warmth; occasions: Occasion[] }> = {
  top: { warmth: 'light', occasions: ['work', 'casual'] },
  bottom: { warmth: 'medium', occasions: ['work', 'casual'] },
  one_piece: { warmth: 'light', occasions: ['casual', 'formal'] },
  outer: { warmth: 'warm', occasions: ['work', 'casual'] },
  shoes: { warmth: 'medium', occasions: ['work', 'casual'] },
  accessory: { warmth: 'light', occasions: ['casual'] },
};

export const warmthOf = ({ category, warmth }: Draft) =>
  warmth ?? (category ? defaults[category].warmth : null);

export const occasionsOf = ({ category, occasions }: Draft) =>
  occasions ?? (category ? defaults[category].occasions : []);

export const draftOf = (item?: Item): Draft => ({
  category: item?.category ?? null,
  color: item?.color ?? null,
  warmth: item?.warmth ?? null,
  occasions: item?.occasions ?? null,
  brand: item?.brand ?? '',
  price: item?.price?.toString() ?? '',
  purchaseDate: item?.purchaseDate ?? '',
  notes: item?.notes ?? '',
});

export const prefillFor = (asked: { category?: string; occasion?: string }): Partial<Draft> => {
  const category = categorySchema.safeParse(asked.category).data;
  if (!category) return {};
  const occasion = occasionSchema.safeParse(asked.occasion).data;
  const usual = defaults[category].occasions;
  if (!occasion || usual.includes(occasion)) return { category };
  return { category, occasions: [...usual, occasion] };
};

const priceOf = (text: string) => {
  if (!text) return null;
  return /^\d+([.,]\d{1,2})?$/.test(text) ? Number(text.replace(',', '.')) : NaN;
};

const fieldMessages: Partial<Record<string, TranslationKey>> = {
  category: 'errorCategoryRequired',
  color: 'errorColorRequired',
  warmth: 'errorWarmthRequired',
  occasions: 'errorOccasionRequired',
  price: 'errorPrice',
  purchaseDate: 'errorPurchaseDate',
};

const detailsSchema = createItemSchema.omit({
  originalPhotoPath: true,
  cutoutPhotoPath: true,
  requestId: true,
});

export const readDraft = (draft: Draft, color: Color | null) => {
  const result = detailsSchema.safeParse({
    category: draft.category,
    color,
    warmth: warmthOf(draft),
    occasions: occasionsOf(draft),
    brand: draft.brand.trim() || null,
    price: priceOf(draft.price.trim()),
    purchaseDate: draft.purchaseDate.trim() || null,
    notes: draft.notes.trim() || null,
  });
  if (result.success) return { details: result.data as Details, errors: [] };
  const errors = result.error.issues.map(
    ({ path }) => fieldMessages[String(path[0])] ?? 'errorSave',
  );
  return { details: null, errors: [...new Set(errors)] };
};
