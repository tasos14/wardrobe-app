import type { Item } from '@wardrobe/shared';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { t } from '../i18n';
import { onSupabase } from '../photos/uploadPhoto';
import { minimumTouchSize, spacing, useThemeColors } from '../theme';

const nameOf = ({ category, color, brand }: Item) =>
  [t(`category.${category}`), t(`color.${color}`), brand].filter(Boolean).join(', ');

export function ItemRow({ item, onPress }: { item: Item; onPress: () => void }) {
  const colors = useThemeColors();
  const url = item.cutoutPhotoUrl ?? item.originalPhotoUrl;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t('editNamedItem', { name: nameOf(item) })}
      onPress={onPress}
      style={[styles.row, { borderColor: colors.border }]}
    >
      <View style={[styles.photo, { backgroundColor: colors.surface }]}>
        {url && (
          <Image source={{ uri: onSupabase(url) }} resizeMode="contain" style={styles.image} />
        )}
      </View>
      <Text style={[styles.name, { color: colors.text }]}>{nameOf(item)}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: minimumTouchSize,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.medium,
    padding: spacing.small,
    borderBottomWidth: 1,
  },
  photo: { width: 64, height: 64 },
  image: { flex: 1 },
  name: { flex: 1, fontSize: 16 },
});
