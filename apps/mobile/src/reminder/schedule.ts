import { dateAtOffset } from '@wardrobe/shared';
import { File, Paths } from 'expo-file-system';
import * as Notifications from 'expo-notifications';
import { t } from '../i18n';
import { yesterday } from '../wearLogs/days';

const daysScheduledAhead = 60;
const channelId = 'evening-reminder';

interface Reminders {
  time: string | null;
  wornDays: Record<string, string>;
}

const none: Reminders = { time: null, wornDays: {} };

const remindersFile = () => new File(Paths.document, 'reminder.json');

const read = async (): Promise<Reminders> => {
  const file = remindersFile();
  if (!file.exists) return none;
  try {
    return JSON.parse(await file.text()) as Reminders;
  } catch {
    return none;
  }
};

export const prepareChannel = () =>
  Notifications.setNotificationChannelAsync(channelId, {
    name: t('reminderChannel'),
    importance: Notifications.AndroidImportance.DEFAULT,
  });

const momentsAhead = (time: string) => {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const now = new Date();
  return Array.from({ length: daysScheduledAhead }, (_, daysAhead) => {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + daysAhead, hour, minute);
    return { at, hour, minute, date: dateAtOffset(at, -at.getTimezoneOffset()) };
  }).filter(({ at }) => at > now);
};

const schedule = async ({ time, wornDays }: Reminders) => {
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!time || !(await Notifications.getPermissionsAsync()).granted) return;
  await prepareChannel();
  const logged = new Set(Object.values(wornDays));
  for (const { at, hour, minute, date } of momentsAhead(time)) {
    if (logged.has(date)) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: `reminder-${date}`,
      content: { title: t('reminderTitle'), body: t('reminderBody'), data: { date } },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.YEARLY,
        month: at.getMonth(),
        day: at.getDate(),
        hour,
        minute,
        channelId,
      },
    });
  }
};

let queue = Promise.resolve();

const enqueue = (task: () => Promise<void>) => {
  queue = queue.then(task).catch((error: unknown) => console.warn('Reminder not updated', error));
  return queue;
};

const recentOnly = (wornDays: Record<string, string>) =>
  Object.fromEntries(Object.entries(wornDays).filter(([, date]) => date >= yesterday()));

const remove = () => {
  const file = remindersFile();
  if (file.exists) file.delete();
};

const keep = (reminders: Reminders) => {
  if (!reminders.time && Object.keys(reminders.wornDays).length === 0) return remove();
  remindersFile().writeSync(JSON.stringify(reminders));
};

const change = (update: (current: Reminders) => Reminders) =>
  enqueue(async () => {
    const { time, wornDays } = update(await read());
    const next = { time, wornDays: recentOnly(wornDays) };
    keep(next);
    await schedule(next);
  });

export const setReminderTime = (time: string | null) => change((current) => ({ ...current, time }));

export const recordWornDay = (logId: string, date: string) =>
  change(({ time, wornDays }) => ({ time, wornDays: { ...wornDays, [logId]: date } }));

export const forgetWornLog = (logId: string) =>
  change(({ time, wornDays }) => ({
    time,
    wornDays: Object.fromEntries(Object.entries(wornDays).filter(([id]) => id !== logId)),
  }));

export const refreshReminders = () => change((current) => current);

export const forgetReminders = () =>
  enqueue(async () => {
    remove();
    await Notifications.cancelAllScheduledNotificationsAsync();
  });
