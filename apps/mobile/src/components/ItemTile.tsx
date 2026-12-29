import type { Item } from '@wardrobe/shared';
import { memo } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { t } from '../i18n';
import { spacing, useThemeColors } from '../theme';
import { ItemPhoto } from './ItemPhoto';

const nameOf = ({ category, color, brand }: Item) =>
  [t(`category.${category}`), t(`color.${color}`), brand].filter(Boolean).join(', ');

interface ItemTileProps {
  item: Item;
  size: number;
  onPress: (id: string) => void;
}

export const ItemTile = memo(function ItemTile({ item, size, onPress }: ItemTileProps) {
  const colors = useThemeColors();
  const hasPhoto = Boolean(item.cutoutPhotoUrl ?? item.originalPhotoUrl);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={nameOf(item)}
      onPress={() => onPress(item.id)}
      style={[
        styles.tile,
        { width: size, height: size, backgroundColor: colors.surface },
        { borderColor: colors.background },
      ]}
    >
      {hasPhoto ? (
        <ItemPhoto item={item} />
      ) : (
        <Text style={[styles.name, { color: colors.text }]}>{nameOf(item)}</Text>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center', borderWidth: spacing.small / 4 },
  name: { fontSize: 14, textAlign: 'center' },
});
