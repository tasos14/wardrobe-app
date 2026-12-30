import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Profile } from '@wardrobe/shared';
import { getProfile, updateProfile } from '../api';
import { useAccessToken } from '../auth/useAccessToken';

export const profileKey = ['profile'];

export const useProfile = () => {
  const accessToken = useAccessToken();

  return useQuery({
    queryKey: profileKey,
    queryFn: async () => getProfile(await accessToken()),
    retry: false,
    networkMode: 'always',
  });
};

export const useSaveCurrency = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  return async (currency: Profile['currency']) => {
    const profile = await updateProfile(await accessToken(), { currency });
    await client.cancelQueries({ queryKey: profileKey });
    client.setQueryData(profileKey, profile);
  };
};
