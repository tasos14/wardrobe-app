import type { Outfit } from '@wardrobe/shared';
import type { ReactNode } from 'react';
import { t } from '../i18n';
import { useOutfit } from '../outfits/queries';
import { ErrorState } from './ErrorState';
import { LoadingState } from './LoadingState';

interface LoadedOutfitProps {
  id: string;
  children: (outfit: Outfit) => ReactNode;
}

export function LoadedOutfit({ id, children }: LoadedOutfitProps) {
  const { data, isError, isFetching, refetch } = useOutfit(id);

  if (data) return children(data);
  if (isError && !isFetching)
    return <ErrorState message={t('errorLoadOutfit')} onRetry={() => void refetch()} />;
  return <LoadingState />;
}
