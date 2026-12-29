import {
  categorySchema,
  colorSchema,
  occasionSchema,
  warmthSchema,
  type ItemFilters,
} from '@wardrobe/shared';
import { t, type TranslationKey } from '../i18n';

export type Choices = Omit<ItemFilters, 'q'>;

export type ChoiceName = keyof Choices;

export const filterGroups: {
  name: ChoiceName;
  label: TranslationKey;
  values: readonly string[];
  nameOf: (value: string) => string;
}[] = [
  {
    name: 'category',
    label: 'categoryLabel',
    values: categorySchema.options,
    nameOf: (value) => t(`category.${value}` as TranslationKey),
  },
  {
    name: 'color',
    label: 'colorLabel',
    values: colorSchema.options,
    nameOf: (value) => t(`color.${value}` as TranslationKey),
  },
  {
    name: 'warmth',
    label: 'warmthLabel',
    values: warmthSchema.options,
    nameOf: (value) => t(`warmth.${value}` as TranslationKey),
  },
  {
    name: 'occasion',
    label: 'occasionLabel',
    values: occasionSchema.options,
    nameOf: (value) => t(`occasion.${value}` as TranslationKey),
  },
];

export const toggled = (choices: Choices, name: ChoiceName, value: string): Choices => {
  const { [name]: current, ...others } = choices;
  return current === value ? others : { ...others, [name]: value };
};

export const filtersOf = (search: string, choices: Choices): ItemFilters => {
  const q = search.trim();
  return q ? { q, ...choices } : choices;
};

export const describeFilters = ({ q, ...choices }: ItemFilters) => [
  ...(q ? [t('activeSearch', { search: q })] : []),
  ...filterGroups.flatMap(({ name, label, nameOf }) => {
    const value = choices[name];
    return value ? [`${t(label)}: ${nameOf(value)}`] : [];
  }),
];
