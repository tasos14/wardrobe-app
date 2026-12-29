import type { Outfit } from '@wardrobe/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { spacing, useThemeColors } from '../theme';
import { ItemPhoto } from './ItemPhoto';

interface OutfitTileProps {
  outfit: Outfit;
  onPress: (id: string) => void;
}

export function OutfitTile({ outfit, onPress }: OutfitTileProps) {
  const colors = useThemeColors();
  const name = outfit.name ?? t('untitledOutfit');
  const status = outfit.incomplete ? [t('incomplete')] : [];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[name, ...status, ...outfit.items.map(nameOf)].join(', ')}
      onPress={() => onPress(outfit.id)}
      style={[styles.tile, { backgroundColor: colors.surface }]}
    >
      <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
      {outfit.incomplete && <Text style={{ color: colors.danger }}>{t('incomplete')}</Text>}
      <View style={styles.photos}>
        {outfit.items.map((piece) => (
          <View key={piece.id} style={styles.photo}>
            <ItemPhoto item={piece} />
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: { gap: spacing.small, padding: spacing.medium, borderRadius: 8 },
  name: { fontSize: 18, fontWeight: 'bold' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.small },
  photo: { width: 64, height: 64 },
});
