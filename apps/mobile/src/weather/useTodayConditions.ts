import { LocationDenied } from './deviceLocation';
import { useProfile } from '../profile/queries';
import { placeIn, useChosenBand, useTodayWeather } from './queries';

export const useTodayConditions = () => {
  const profile = useProfile();
  const weather = useTodayWeather(profile.data);
  const chosen = useChosenBand();
  const mode = profile.data?.locationMode;
  const hasPlace = mode === 'device' || (mode === 'city' && Boolean(profile.data?.city));
  const waiting = profile.isPending || (hasPlace && weather.isPending);
  const place = placeIn(profile.data);
  const current = weather.data && !weather.isError;

  return {
    profile,
    weather,
    chosen,
    mode,
    hasPlace,
    waiting,
    needsPermission: mode === 'none' || weather.error instanceof LocationDenied,
    band: weather.data?.band ?? (waiting ? undefined : chosen.band),
    source: place?.source ?? 'chosen',
    locate: current ? place?.locate : undefined,
  };
};

export type TodayConditions = ReturnType<typeof useTodayConditions>;
