import type { UseInfiniteQueryResult } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';

export const useLoadMore = (query: UseInfiniteQueryResult) => {
  const wanted = useRef(false);
  const { isFetching, isFetchingNextPage, isFetchNextPageError, hasNextPage } = query;

  const loadWanted = () => {
    if (!wanted.current || !hasNextPage || isFetching || isFetchNextPageError) return;
    wanted.current = false;
    void query.fetchNextPage();
  };
  useEffect(loadWanted);

  return () => {
    if (isFetchingNextPage || isFetchNextPageError) return;
    wanted.current = true;
    loadWanted();
  };
};
