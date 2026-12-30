import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useProfile } from '../profile/queries';
import { refreshReminders, setReminderTime } from './schedule';

const useScheduleKeptCurrent = () => {
  const reminderTime = useProfile().data?.reminderTime;

  useEffect(() => {
    if (reminderTime !== undefined) void setReminderTime(reminderTime);
  }, [reminderTime]);

  useEffect(() => {
    void refreshReminders();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshReminders();
    });
    return () => subscription.remove();
  }, []);
};

const useTappedReminder = () => {
  const response = Notifications.useLastNotificationResponse();

  useEffect(() => {
    const date: unknown = response?.notification.request.content.data?.date;
    if (typeof date !== 'string') return;
    Notifications.clearLastNotificationResponse();
    router.push({ pathname: '/history/new', params: { date } });
  }, [response]);
};

export function ReminderSync() {
  useScheduleKeptCurrent();
  useTappedReminder();
  return null;
}
