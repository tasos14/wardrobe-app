import { t } from '../i18n';
import type { useItems } from '../items/queries';
import { useLoadMore } from '../items/useLoadMore';
import { ErrorState } from './ErrorState';
import { ItemGrid } from './ItemGrid';
import { LoadingState } from './LoadingState';
import { NextPage } from './NextPage';
import { SavedNotice } from './SavedNotice';
import { Body } from './Text';

interface ClosetResultsProps {
  items: ReturnType<typeof useItems>;
  filtered: boolean;
  onPress?: (id: string) => void;
}

export function ClosetResults({ items, filtered, onPress }: ClosetResultsProps) {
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
        <SavedNotice message="showingSaved" onRetry={() => void items.refetch()} />
      )}
      {filtered && found.length === 0 && <Body>{t('noMatches')}</Body>}
      <ItemGrid
        items={found}
        onPress={onPress}
        onEndReached={loadMore}
        footer={<NextPage query={items} failure="errorLoadMore" />}
      />
    </>
  );
}
