import type { Item, Occasion, TemperatureBand } from '@wardrobe/shared';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { t } from '../i18n';
import { nameOf } from '../items/details';
import { useItems } from '../items/queries';
import { useLoadMore } from '../items/useLoadMore';
import { canReplace, type Card } from '../suggestions/cards';
import { spacing, useThemeColors } from '../theme';
import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { ErrorState } from './ErrorState';
import { ItemGrid } from './ItemGrid';
import { LoadingState } from './LoadingState';
import { NextPage } from './NextPage';
import { SavedNotice } from './SavedNotice';
import { Title } from './Text';

interface SwapPickerProps {
  piece: Item;
  card: Card;
  occasion: Occasion;
  band: TemperatureBand;
  onPick: (item: Item) => void;
  onClose: () => void;
}

function Candidates({ piece, card, occasion, band, onPick, onClose }: SwapPickerProps) {
  const { category } = piece;
  const items = useItems(category === 'accessory' ? { category } : { category, occasion });
  const loadMore = useLoadMore(items);
  const found = items.data?.pages
    .flatMap((page) => page.items)
    .filter((item) => canReplace(item, card, occasion, band));
  const nothingYet = found?.length === 0;
  const unreachable = items.isError && !items.isFetching && !items.isFetchNextPageError;

  useEffect(() => {
    if (nothingYet) loadMore();
  });

  const addItem = () => {
    onClose();
    router.push({ pathname: '/add-item', params: { category, occasion } });
  };

  if (!found || (unreachable && nothingYet)) {
    if (items.isError && !items.isFetching)
      return <ErrorState message={t('errorLoadItems')} onRetry={() => void items.refetch()} />;
    return <LoadingState />;
  }
  if (found.length === 0 && !items.hasNextPage)
    return (
      <EmptyState
        title={t('swapTitle', { name: nameOf(piece) })}
        description={t('noSwaps')}
        action={{ label: t('addItem'), onPress: addItem }}
      />
    );

  return (
    <>
      <Title>{t('swapTitle', { name: nameOf(piece) })}</Title>
      {unreachable && <SavedNotice message="showingSaved" onRetry={() => void items.refetch()} />}
      <View style={styles.results}>
        <ItemGrid
          items={found}
          onPress={(id) => onPick(found.find((item) => item.id === id)!)}
          onEndReached={loadMore}
          footer={<NextPage query={items} failure="errorLoadMore" />}
        />
      </View>
    </>
  );
}

export function SwapPicker(props: SwapPickerProps) {
  const colors = useThemeColors();

  return (
    <Modal animationType="slide" onRequestClose={props.onClose}>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
        <View style={styles.results}>
          <Candidates {...props} />
        </View>
        <View style={styles.footer}>
          <Button variant="link" label={t('cancel')} onPress={props.onClose} />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  results: { flex: 1 },
  footer: { padding: spacing.small },
});
