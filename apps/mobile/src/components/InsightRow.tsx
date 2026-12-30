import type { Item } from '@wardrobe/shared';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { nameOf } from '../items/details';
import { minimumTouchSize, spacing, useThemeColors } from '../theme';
import { ItemPhoto } from './ItemPhoto';

interface InsightRowProps {
  item: Item;
  detail: string;
  onPress: (id: string) => void;
}

export function InsightRow({ item, detail, onPress }: InsightRowProps) {
  const colors = useThemeColors();
  const name = nameOf(item);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${detail}`}
      onPress={() => onPress(item.id)}
      style={styles.row}
    >
      <View style={[styles.photo, { backgroundColor: colors.surface }]}>
        <ItemPhoto item={item} />
      </View>
      <View style={styles.text}>
        <Text style={[styles.name, { color: colors.text }]}>{name}</Text>
        <Text style={{ color: colors.mutedText }}>{detail}</Text>
      </View>
    </Pressable>
  );
}

const photoSize = minimumTouchSize + spacing.medium;

const styles = StyleSheet.create({
  row: {
    minHeight: minimumTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
  },
  photo: { width: photoSize, height: photoSize },
  text: { flex: 1 },
  name: { fontSize: 16 },
});
