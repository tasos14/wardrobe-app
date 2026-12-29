import { router } from 'expo-router';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button } from '../../components/Button';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { NextPage } from '../../components/NextPage';
import { SavedNotice } from '../../components/SavedNotice';
import { Title } from '../../components/Text';
import { WearLogEntry } from '../../components/WearLogEntry';
import { t } from '../../i18n';
import { useLoadMore } from '../../items/useLoadMore';
import { spacing, useThemeColors } from '../../theme';
import { nameOfDay } from '../../wearLogs/days';
import { useWearLogs } from '../../wearLogs/queries';

const logClothes = () => router.push('/history/new');

export default function HistoryScreen() {
  const colors = useThemeColors();
  const wearLogs = useWearLogs();
  const loadMore = useLoadMore(wearLogs);
  const { data, isError, isFetching, isFetchNextPageError } = wearLogs;

  if (!data) {
    if (isError && !isFetching)
      return <ErrorState message={t('errorLoadHistory')} onRetry={() => void wearLogs.refetch()} />;
    return <LoadingState />;
  }

  const found = data.pages.flatMap((page) => page.wearLogs);

  if (found.length === 0 && !wearLogs.hasNextPage)
    return (
      <EmptyState
        title={t('historyEmptyTitle')}
        description={t('historyEmptyDescription')}
        action={{ label: t('logClothes'), onPress: logClothes }}
      />
    );

  return (
    <View style={[styles.screen, { backgroundColor: colors.background }]}>
      {isError && !isFetching && !isFetchNextPageError && (
        <SavedNotice message="showingSavedHistory" onRetry={() => void wearLogs.refetch()} />
      )}
      <FlatList
        accessibilityLabel={t('historyList')}
        data={found}
        keyExtractor={({ id }) => id}
        renderItem={({ item, index }) => (
          <View style={styles.day}>
            {found[index - 1]?.wornOn !== item.wornOn && (
              <Title style={styles.heading}>{nameOfDay(item.wornOn)}</Title>
            )}
            <WearLogEntry wearLog={item} />
          </View>
        )}
        contentContainerStyle={styles.list}
        onEndReached={loadMore}
        onEndReachedThreshold={1}
        ListFooterComponent={<NextPage query={wearLogs} failure="errorLoadMoreHistory" />}
      />
      <View style={styles.footer}>
        <Button label={t('logClothes')} onPress={logClothes} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  list: { gap: spacing.small, padding: spacing.small },
  day: { gap: spacing.small },
  heading: { fontSize: 18, textAlign: 'left' },
  footer: { padding: spacing.medium },
});
