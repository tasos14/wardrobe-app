import * as Notifications from 'expo-notifications';

interface Scheduled {
  identifier: string;
  content: { title: string; body: string; data: { date: string } };
  trigger: { type: string; month: number; day: number; hour: number; minute: number };
}

const fake = Notifications as unknown as {
  scheduled: Map<string, Scheduled>;
  permission: { granted: boolean; canAskAgain: boolean; answer: boolean };
  respond: (response: unknown) => void;
};

export const { permission } = fake;

export const permissionRequests = () =>
  jest.mocked(Notifications.requestPermissionsAsync).mock.calls;

export const scheduledReminders = () => [...fake.scheduled.values()];

export const reminderDays = () => scheduledReminders().map(({ content }) => content.data.date);

export const tapReminder = (date: string) =>
  fake.respond({
    actionIdentifier: Notifications.DEFAULT_ACTION_IDENTIFIER,
    notification: { request: { identifier: `reminder-${date}`, content: { data: { date } } } },
  });

export const resetNotifications = () => {
  fake.scheduled.clear();
  fake.respond(null);
  Object.assign(permission, { granted: false, canAskAgain: true, answer: true });
  jest.mocked(Notifications.requestPermissionsAsync).mockClear();
};
