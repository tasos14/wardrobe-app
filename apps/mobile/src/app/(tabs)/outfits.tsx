import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { NextPage } from '../../components/NextPage';
import { OutfitTile } from '../../components/OutfitTile';
import { SavedNotice } from '../../components/SavedNotice';
import { WearToday } from '../../components/WearToday';
import { t } from '../../i18n';
import { useLoadMore } from '../../items/useLoadMore';
import { useOutfits } from '../../outfits/queries';
import { spacing, useThemeColors } from '../../theme';

const newOutfit = () => router.push('/outfits/new');

const openOutfit = (id: string) => router.push({ pathname: '/outfits/[id]', params: { id } });

export default function OutfitsScreen() {
  const colors = useThemeColors();
  const outfits = useOutfits();
  const loadMore = useLoadMore(outfits);
  const { data, isError, isFetching, isFetchNextPageError } = outfits;

  if (!data) {
    if (isError && !isFetching)
      return <ErrorState message={t('errorLoadOutfits')} onRetry={() => void outfits.refetch()} />;
    return <LoadingState />;
  }

  const found = data.pages.flatMap((page) => page.outfits);

  if (found.length === 0 && !outfits.hasNextPage)
    return (
      <EmptyState
        title={t('outfitsEmptyTitle')}
        description={t('outfitsEmptyDescription')}
        action={{ label: t('newOutfit'), onPress: newOutfit }}
      />
    );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {isError && !isFetching && !isFetchNextPageError && (
        <SavedNotice message="showingSavedOutfits" onRetry={() => void outfits.refetch()} />
      )}
      <FlatList
        accessibilityLabel={t('outfitList')}
        data={found}
        keyExtractor={({ id }) => id}
        renderItem={({ item }) => (
          <View style={styles.outfit}>
            <OutfitTile outfit={item} onPress={openOutfit} />
            {!item.incomplete && <WearToday outfit={item} />}
          </View>
        )}
        contentContainerStyle={styles.list}
        onEndReached={loadMore}
        onEndReachedThreshold={1}
        ListFooterComponent={<NextPage query={outfits} failure="errorLoadMoreOutfits" />}
      />
      <View style={styles.footer}>
        <Button label={t('newOutfit')} onPress={newOutfit} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { gap: spacing.small, padding: spacing.small },
  outfit: { gap: spacing.small },
  footer: { padding: spacing.medium },
});
