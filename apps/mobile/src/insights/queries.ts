import { useQuery, type QueryClient } from '@tanstack/react-query';
import type { Insights } from '@wardrobe/shared';
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { getInsights } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import { utcOffsetMinutes } from '../wearLogs/days';

export const insightsKey = ['insights'];

export const insightItem = (client: QueryClient, id: string) => {
  const insights = client.getQueryData<Insights>(insightsKey);
  if (!insights) return undefined;
  const item = [
    ...insights.mostWorn,
    ...insights.leastWorn,
    ...insights.unused,
    ...insights.costPerWear.map((cost) => cost.item),
  ].find((listed) => listed.id === id);
  return item && { item, updatedAt: client.getQueryState(insightsKey)?.dataUpdatedAt };
};

export const useInsights = () => {
  const accessToken = useAccessToken();
  const query = useQuery({
    queryKey: insightsKey,
    queryFn: async () => getInsights(await accessToken(), utcOffsetMinutes()),
    retry: false,
    networkMode: 'always',
  });
  const { refetch } = query;

  useFocusEffect(
    useCallback(() => {
      void refetch({ cancelRefetch: false });
    }, [refetch]),
  );

  return query;
};
