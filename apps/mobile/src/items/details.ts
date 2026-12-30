import type { Item } from '@wardrobe/shared';
import { t, type TranslationKey } from '../i18n';
import { money } from '../profile/money';

const twoDigits = (value: number) => String(value).padStart(2, '0');

const localDate = (timestamp: string) => {
  const date = new Date(timestamp);
  return [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join('-');
};

export const nameOf = ({ category, color, brand }: Item) =>
  [t(`category.${category}`), t(`color.${color}`), brand].filter(Boolean).join(', ');

export const detailsOf = (item: Item, currency?: string): [TranslationKey, string][] => [
  ['categoryLabel', t(`category.${item.category}`)],
  ['colorLabel', t(`color.${item.color}`)],
  ['warmthLabel', t(`warmth.${item.warmth}`)],
  ['occasionsLabel', item.occasions.map((occasion) => t(`occasion.${occasion}`)).join(', ')],
  ['brandLabel', item.brand ?? t('notSet')],
  ['priceLabel', item.price === null ? t('notSet') : money(item.price, currency)],
  ['purchasedLabel', item.purchaseDate ?? t('notSet')],
  ['notesLabel', item.notes ?? t('notSet')],
  ['addedLabel', localDate(item.createdAt)],
  ['timesWornLabel', String(item.timesWorn)],
  ['lastWornLabel', item.lastWorn ?? t('neverWorn')],
];
