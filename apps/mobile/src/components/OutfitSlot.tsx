import type { Category, Item } from '@wardrobe/shared';
import { StyleSheet, View } from 'react-native';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { holdsMany, type Target } from '../outfits/draft';
import { spacing } from '../theme';
import { Button } from './Button';
import { PieceRow } from './PieceRow';
import { Title } from './Text';

interface OutfitSlotProps {
  category: Category;
  pieces: Item[];
  locked: boolean;
  onChoose: (target: Target) => void;
  onRemove: (piece: Item) => void;
}

export function OutfitSlot({ category, pieces, locked, onChoose, onRemove }: OutfitSlotProps) {
  const many = holdsMany(category);
  const change = !many && pieces.length > 0 ? `change.${category}` : `choose.${category}`;

  return (
    <View style={styles.slot}>
      <Title style={styles.title}>{t(`slot.${category}`)}</Title>
      {pieces.map((piece) => (
        <View key={piece.id}>
          <PieceRow piece={piece} />
          {many && piece.deletedAt && (
            <Button
              variant="link"
              label={t('replacePiece', { name: nameOf(piece) })}
              disabled={locked}
              onPress={() => onChoose({ category, replacing: piece.id })}
            />
          )}
          <Button
            variant="link"
            label={t('removePiece', { name: nameOf(piece) })}
            disabled={locked}
            onPress={() => onRemove(piece)}
          />
        </View>
      ))}
      <Button
        variant="link"
        label={t(change as `choose.${Category}`)}
        disabled={locked}
        onPress={() => onChoose({ category })}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  slot: { gap: spacing.small },
  title: { fontSize: 18, textAlign: 'left' },
});
