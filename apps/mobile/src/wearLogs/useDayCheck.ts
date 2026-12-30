import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';
import { today } from './days';

const millisecondsBetweenDayChecks = 60 * 1000;

export const useDayCheck = (check: () => void) =>
  useFocusEffect(
    useCallback(() => {
      check();
      const timer = setInterval(check, millisecondsBetweenDayChecks);
      const subscription = AppState.addEventListener('change', check);
      return () => {
        clearInterval(timer);
        subscription.remove();
      };
    }, [check]),
  );

export const useCurrentDay = () => {
  const [day, setDay] = useState(today);
  const refresh = useCallback(() => setDay(today()), []);
  useDayCheck(refresh);
  return { day, refresh };
};
