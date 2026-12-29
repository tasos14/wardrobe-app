import type { Item } from '@wardrobe/shared';
import { router } from 'expo-router';
import type { ReactElement } from 'react';
import { FlatList, useWindowDimensions } from 'react-native';
import { t } from '../i18n';
import { ItemTile } from './ItemTile';

const columns = 3;

const openItem = (id: string) => router.push({ pathname: '/items/[id]', params: { id } });

interface ItemGridProps {
  items: Item[];
  onEndReached: () => void;
  footer: ReactElement;
  onPress?: (id: string) => void;
}

export function ItemGrid({ items, onEndReached, footer, onPress = openItem }: ItemGridProps) {
  const size = useWindowDimensions().width / columns;

  return (
    <FlatList
      accessibilityLabel={t('closetList')}
      data={items}
      numColumns={columns}
      keyExtractor={({ id }) => id}
      renderItem={({ item }) => <ItemTile item={item} size={size} onPress={onPress} />}
      getItemLayout={(_, index) => ({ length: size, offset: size * index, index })}
      initialNumToRender={6}
      maxToRenderPerBatch={6}
      windowSize={7}
      onEndReached={onEndReached}
      onEndReachedThreshold={1}
      ListFooterComponent={footer}
      keyboardShouldPersistTaps="handled"
    />
  );
}
