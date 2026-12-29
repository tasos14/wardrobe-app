import type { Item } from '@wardrobe/shared';
import { useLocalSearchParams } from 'expo-router';
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useItem } from '../items/queries';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';

export function LoadedItem({ children }: { children: (item: Item) => ReactNode }) {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isError, isFetching, refetch } = useItem(id);

  if (data) return children(data);
  if (isError && !isFetching)
    return <ErrorState message={t('errorLoadItem')} onRetry={() => void refetch()} />;
  return <LoadingState />;
}
