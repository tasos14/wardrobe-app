import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Occasion, TemperatureBand } from '@wardrobe/shared';
import { ApiError, getSuggestions, sendFeedback } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import { useOutfitChanges } from '../outfits/queries';
import { today, utcOffsetMinutes } from '../wearLogs/days';
import { onScreen, toToday, withCard, withoutSkipped, type Card, type Today } from './cards';

export interface Conditions {
  occasion: Occasion | undefined;
  band: TemperatureBand | undefined;
  source: string;
  locate?: () => Promise<{ lat: number; lon: number }>;
}

const weatherUnavailable = 503;

const isWeatherUnavailable = (error: unknown) =>
  error instanceof ApiError && error.status === weatherUnavailable;

export const useSuggestions = ({ occasion, band, source, locate }: Conditions) => {
  const accessToken = useAccessToken();
  const client = useQueryClient();
  const queryKey = ['suggestions', today(), occasion, band, source];
  const ready = occasion !== undefined && band !== undefined;

  const load = async (exclude: string[][] = []) => {
    const asked = { occasion: occasion!, utcOffsetMinutes: utcOffsetMinutes(), exclude };
    const location = await locate?.().catch(() => undefined);
    if (location) {
      try {
        return toToday(await getSuggestions(await accessToken(), { ...asked, location }));
      } catch (error) {
        if (!isWeatherUnavailable(error)) throw error;
      }
    }
    return toToday(await getSuggestions(await accessToken(), { ...asked, band: band! }));
  };

  const query = useQuery({
    queryKey,
    queryFn: ready ? () => load() : skipToken,
    staleTime: Infinity,
    retry: false,
    networkMode: 'always',
  });

  const change = (changed: (current: Today) => Today) =>
    client.setQueryData<Today>(queryKey, (current) => current && changed(current));

  const skip = async (card: Card) => {
    await sendFeedback(await accessToken(), {
      action: 'skipped',
      occasion: occasion!,
      itemIds: card.items.map(({ id }) => id),
    });
    await client.cancelQueries({ queryKey });
    const shown = client.getQueryData<Today>(queryKey);
    const fresh = await load(shown && onScreen(shown)).catch(() => null);
    change((current) => withoutSkipped(current, card, fresh));
  };

  const { create } = useOutfitChanges();

  const save = async (card: Card) => {
    const itemIds = card.items.map(({ id }) => id);
    await create({ name: null, itemIds });
    change((current) => withCard(current, card.id, (saved) => ({ ...saved, saved: true })));
    await sendFeedback(await accessToken(), {
      action: 'saved',
      occasion: occasion!,
      itemIds,
    }).catch(() => undefined);
  };

  return { query, change, skip, save };
};
