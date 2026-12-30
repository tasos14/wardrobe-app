import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Profile, ProfileUpdate } from '@wardrobe/shared';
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

const useSaveProfile = () => {
  const accessToken = useAccessToken();
  const client = useQueryClient();

  return async (update: ProfileUpdate) => {
    const profile = await updateProfile(await accessToken(), update);
    await client.cancelQueries({ queryKey: profileKey });
    client.setQueryData(profileKey, profile);
  };
};

export const useSaveCurrency = () => {
  const save = useSaveProfile();
  return (currency: Profile['currency']) => save({ currency });
};

export const useSaveReminderTime = () => {
  const save = useSaveProfile();
  return (reminderTime: Profile['reminderTime']) => save({ reminderTime });
};
