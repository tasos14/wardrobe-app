import * as Notifications from 'expo-notifications';
import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { prepareChannel } from './schedule';

export const useNotificationPermission = () => {
  const [denied, setDenied] = useState(false);
  const [granted, setGranted] = useState<boolean | null>(null);
  const [canAskAgain, setCanAskAgain] = useState(true);

  const keep = useCallback((permission: { granted: boolean; canAskAgain: boolean }) => {
    setGranted(permission.granted);
    setCanAskAgain(permission.canAskAgain);
    if (permission.granted) setDenied(false);
  }, []);

  useEffect(() => {
    const check = () => void Notifications.getPermissionsAsync().then(keep);
    check();
    const subscription = AppState.addEventListener('change', check);
    return () => subscription.remove();
  }, [keep]);

  const request = async () => {
    await prepareChannel();
    let permission = await Notifications.getPermissionsAsync();
    if (!permission.granted && permission.canAskAgain) {
      permission = await Notifications.requestPermissionsAsync();
    }
    keep(permission);
    setDenied(!permission.granted);
    return permission.granted;
  };

  return { granted, canAskAgain, denied, request };
};
