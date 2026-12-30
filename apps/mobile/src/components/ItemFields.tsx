import {
  categorySchema,
  colorSchema,
  occasionSchema,
  warmthSchema,
  type Color,
  type Occasion,
} from '@wardrobe/shared';
import { occasionsOf, warmthOf, type Draft } from '../items/draft';
import { t } from '../i18n';
import { useProfile } from '../profile/queries';
import { Button } from './Button';
import { ChoiceGroup } from './ChoiceGroup';
import { Body } from './Text';
import { TextField } from './TextField';

const swatches: Partial<Record<Color, string>> = {
  black: '#000000',
  white: '#ffffff',
  grey: '#808080',
  beige: '#d9c7a7',
  brown: '#6f4628',
  navy: '#1f2a50',
  blue: '#2f6fd0',
  green: '#2e8b57',
  yellow: '#f0d228',
  orange: '#eb781e',
  red: '#be1923',
  pink: '#f096b4',
  purple: '#7832a0',
};

const toggled = (occasions: Occasion[], occasion: Occasion) =>
  occasionSchema.options.filter((option) => (option === occasion) !== occasions.includes(option));

interface ItemFieldsProps {
  draft: Draft;
  color: Color | null;
  locked: boolean;
  onChange: (change: Partial<Draft>) => void;
}

export function ItemFields({ draft, color, locked, onChange }: ItemFieldsProps) {
  const warmth = warmthOf(draft);
  const occasions = occasionsOf(draft);

  return (
    <>
      <ChoiceGroup
        disabled={locked}
        label={t('categoryLabel')}
        values={categorySchema.options}
        selected={draft.category ? [draft.category] : []}
        nameOf={(value) => t(`category.${value}`)}
        onPress={(category) => onChange({ category })}
      />
      <ChoiceGroup
        disabled={locked}
        label={t('colorLabel')}
        values={colorSchema.options}
        selected={color ? [color] : []}
        nameOf={(value) => t(`color.${value}`)}
        swatchOf={(value) => swatches[value]}
        onPress={(value) => onChange({ color: value })}
      />
      {!draft.color && color && <Body>{t('suggestedFromPhoto')}</Body>}
      <ChoiceGroup
        disabled={locked}
        label={t('warmthLabel')}
        values={warmthSchema.options}
        selected={warmth ? [warmth] : []}
        nameOf={(value) => t(`warmth.${value}`)}
        onPress={(value) => onChange({ warmth: value })}
      />
      <ChoiceGroup
        multiple
        disabled={locked}
        label={t('occasionsLabel')}
        values={occasionSchema.options}
        selected={occasions}
        nameOf={(value) => t(`occasion.${value}`)}
        onPress={(value) => onChange({ occasions: toggled(occasions, value) })}
      />
    </>
  );
}

interface OptionalFieldsProps extends Omit<ItemFieldsProps, 'color'> {
  open: boolean;
  onToggle: () => void;
}

export function OptionalFields({ draft, locked, onChange, open, onToggle }: OptionalFieldsProps) {
  const currency = useProfile().data?.currency;

  return (
    <>
      <Button variant="link" label={t('optionalDetails')} expanded={open} onPress={onToggle} />
      {open && (
        <>
          <TextField
            editable={!locked}
            label={t('brandLabel')}
            value={draft.brand}
            onChangeText={(brand) => onChange({ brand })}
            maxLength={100}
          />
          <TextField
            editable={!locked}
            label={t('priceLabel')}
            value={draft.price}
            onChangeText={(price) => onChange({ price })}
            keyboardType="decimal-pad"
          />
          {currency && <Body>{t('priceCurrency', { currency })}</Body>}
          <TextField
            editable={!locked}
            label={t('purchaseDateLabel')}
            value={draft.purchaseDate}
            onChangeText={(purchaseDate) => onChange({ purchaseDate })}
            keyboardType="numbers-and-punctuation"
            maxLength={10}
          />
          <TextField
            editable={!locked}
            label={t('notesLabel')}
            value={draft.notes}
            onChangeText={(notes) => onChange({ notes })}
            multiline
            maxLength={2000}
          />
        </>
      )}
    </>
  );
}
