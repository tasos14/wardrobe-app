import { router } from 'expo-router';
import { useEffect, useRef } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { ClosetControls } from '../../components/ClosetControls';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { ItemGrid } from '../../components/ItemGrid';
import { LoadingState } from '../../components/LoadingState';
import { Body, ErrorMessage } from '../../components/Text';
import { t } from '../../i18n';
import { useItems } from '../../items/queries';
import { useClosetFilters } from '../../items/useClosetFilters';
import { spacing, useThemeColors } from '../../theme';

const addItem = () => router.push('/add-item');

type Items = ReturnType<typeof useItems>;

function NextPage({ items }: { items: Items }) {
  const colors = useThemeColors();

  if (items.isFetchingNextPage)
    return <ActivityIndicator accessibilityLabel={t('loading')} color={colors.primary} />;
  if (!items.isFetchNextPageError) return null;
  return (
    <View style={styles.notice}>
      <ErrorMessage message={t('errorLoadMore')} />
      <Button variant="link" label={t('retry')} onPress={() => void items.fetchNextPage()} />
    </View>
  );
}

function useLoadMore(items: Items) {
  const wanted = useRef(false);
  const { isFetching, isFetchingNextPage, isFetchNextPageError, hasNextPage } = items;

  const loadWanted = () => {
    if (!wanted.current || !hasNextPage || isFetching || isFetchNextPageError) return;
    wanted.current = false;
    void items.fetchNextPage();
  };
  useEffect(loadWanted);

  return () => {
    if (isFetchingNextPage || isFetchNextPageError) return;
    wanted.current = true;
    loadWanted();
  };
}

function Results({ items, filtered }: { items: Items; filtered: boolean }) {
  const { data, isError, isFetching, isFetchNextPageError } = items;
  const loadMore = useLoadMore(items);

  if (!data) {
    if (isError && !isFetching)
      return <ErrorState message={t('errorLoadItems')} onRetry={() => void items.refetch()} />;
    return <LoadingState />;
  }

  const found = data.pages.flatMap((page) => page.items);

  return (
    <>
      {isError && !isFetching && !isFetchNextPageError && (
        <View style={styles.notice}>
          <Body accessibilityLiveRegion="polite">{t('showingSaved')}</Body>
          <Button variant="link" label={t('retry')} onPress={() => void items.refetch()} />
        </View>
      )}
      {filtered && found.length === 0 && <Body>{t('noMatches')}</Body>}
      <ItemGrid items={found} onEndReached={loadMore} footer={<NextPage items={items} />} />
    </>
  );
}

export default function ClosetScreen() {
  const colors = useThemeColors();
  const filters = useClosetFilters();
  const items = useItems(filters.applied);
  const filtered = Object.keys(filters.active).length > 0;
  const isNewCloset =
    !filtered &&
    !items.isPlaceholderData &&
    items.data?.pages.every((page) => page.items.length === 0);

  if (isNewCloset)
    return (
      <EmptyState
        title={t('closetEmptyTitle')}
        description={t('closetEmptyDescription')}
        action={{ label: t('addItem'), onPress: addItem }}
      />
    );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      <ClosetControls filters={filters} />
      <View style={styles.results}>
        <Results items={items} filtered={filtered} />
      </View>
      <View style={styles.footer}>
        <Button label={t('addItem')} onPress={addItem} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  results: { flex: 1 },
  notice: { alignItems: 'center', padding: spacing.small },
  footer: { padding: spacing.medium },
});
