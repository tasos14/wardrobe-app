import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  roundCoordinate,
  type Profile,
  type ProfileUpdate,
  type TemperatureBand,
} from '@wardrobe/shared';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { getProfile, getWeather, searchCities, updateProfile } from '../api';
import { useAccessToken } from '../auth/useAccessToken';
import { today } from '../wearLogs/days';
import { roundedDeviceLocation } from './deviceLocation';

const profileKey = ['profile'];
const currentWeatherKey = ['weather', 'current'];
const refreshEveryMs = 60 * 60 * 1000;

export const useProfile = () => {
  const accessToken = useAccessToken();

  return useQuery({
    queryKey: profileKey,
    queryFn: async () => getProfile(await accessToken()),
    retry: false,
    networkMode: 'always',
  });
};

export const useSaveLocation = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  return async (update: Pick<ProfileUpdate, 'locationMode' | 'city'>) => {
    const profile = await updateProfile(await accessToken(), update);
    await client.cancelQueries({ queryKey: profileKey });
    client.setQueryData(profileKey, profile);
    void client.invalidateQueries({ queryKey: currentWeatherKey });
  };
};

interface Place {
  source: string;
  locate: () => Promise<{ lat: number; lon: number }>;
}

export const placeIn = (profile: Profile | undefined): Place | null => {
  if (profile?.locationMode === 'device') {
    return { source: 'device', locate: roundedDeviceLocation };
  }
  if (profile?.locationMode !== 'city' || !profile.city) return null;
  const lat = roundCoordinate(profile.city.lat);
  const lon = roundCoordinate(profile.city.lon);
  return { source: `city:${lat},${lon}`, locate: async () => ({ lat, lon }) };
};

const useRefreshOnReturn = () => {
  const client = useQueryClient();
  const [, setReturns] = useState(0);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') return;
      setReturns((count) => count + 1);
      void client.invalidateQueries({ queryKey: currentWeatherKey });
    });
    return () => subscription.remove();
  }, [client]);
};

export const useTodayWeather = (profile: Profile | undefined) => {
  const accessToken = useAccessToken();
  const place = placeIn(profile);
  useRefreshOnReturn();

  return useQuery({
    queryKey: [...currentWeatherKey, today(), place?.source],
    queryFn: place ? async () => getWeather(await accessToken(), await place.locate()) : skipToken,
    refetchInterval: refreshEveryMs,
    retry: false,
    networkMode: 'always',
  });
};

export const useChosenBand = () => {
  const client = useQueryClient();
  const queryKey = ['weather', 'chosen', today()];
  const { data } = useQuery<TemperatureBand>({ queryKey, queryFn: skipToken });

  return {
    band: data,
    choose: (band: TemperatureBand) => client.setQueryData(queryKey, band),
  };
};

export const useCitySearch = (term: string | null) => {
  const accessToken = useAccessToken();

  return useQuery({
    queryKey: ['cities', term],
    queryFn: term ? async () => searchCities(await accessToken(), term) : skipToken,
    retry: false,
    networkMode: 'always',
  });
};
