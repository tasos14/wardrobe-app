import type { Item } from '@wardrobe/shared';
import { Image } from 'expo-image';
import { StyleSheet, type ImageStyle, type StyleProp } from 'react-native';
import { onSupabase } from '../photos/uploadPhoto';

const photoOf = (item: Item) =>
  item.cutoutPhotoUrl
    ? { url: item.cutoutPhotoUrl, path: item.cutoutPhotoPath }
    : { url: item.originalPhotoUrl, path: item.originalPhotoPath };

interface ItemPhotoProps {
  item: Item;
  label?: string;
  style?: StyleProp<ImageStyle>;
}

export function ItemPhoto({ item, label, style }: ItemPhotoProps) {
  const { url, path } = photoOf(item);

  if (!url) return null;
  return (
    <Image
      testID="photo"
      accessible={Boolean(label)}
      accessibilityLabel={label}
      source={{ uri: onSupabase(url), cacheKey: path ?? undefined }}
      recyclingKey={path}
      cachePolicy="memory-disk"
      contentFit="contain"
      style={[styles.photo, style]}
    />
  );
}

const styles = StyleSheet.create({
  photo: { width: '100%', height: '100%' },
});
