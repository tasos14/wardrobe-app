import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Alert, AppState, Linking } from 'react-native';
import { press, resetApp, signIn, startApp, type, wait } from '../testing/app';
import {
  permission,
  permissionRequests,
  reminderDays,
  scheduledReminders,
  tapReminder,
} from '../testing/notifications';
import { boots, closet, jeans, shirt } from '../testing/outfits';
import { secureValues } from '../testing/secureStore';
import { created, fakeServer, noLocation, ok, session } from '../testing/server';
import { sessionStorageKey } from '../auth/client';

const logId = '3c2b0c9e-4a53-4f0e-9a43-6f6f0b7a2d33';
const today = '2026-03-10';
const yesterday = '2026-03-09';
const tomorrow = '2026-03-11';

let server: ReturnType<typeof fakeServer>;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date(2026, 2, 10, 12) });
  server = fakeServer();
  server.on('/v1/items', () => ok({ items: closet, nextCursor: null }));
});

afterEach(async () => {
  await resetApp();
});

const serveReminder = (reminderTime: string | null) => {
  let profile: object = { ...noLocation, reminderTime };
  server.on('/v1/profile', ({ method, body }) => {
    if (method === 'PATCH') profile = { ...profile, ...body };
    return ok(profile);
  });
};

const serveWearLogs = () => {
  const log = (wornOn: unknown) => ({
    id: logId,
    wornOn,
    source: 'manual',
    outfitId: null,
    items: [shirt, jeans, boots],
    createdAt: '2026-03-10T09:30:00.000Z',
  });
  let wearLogs: object[] = [];
  server.on('/v1/wear-logs', ({ method, body }) => {
    if (method !== 'POST') return ok({ wearLogs, nextCursor: null });
    wearLogs = [log(body.wornOn)];
    return created(wearLogs[0]);
  });
  server.on(`/v1/wear-logs/${logId}`, () => ({ status: 204, body: null }));
};

const patches = () => server.requestsTo('/v1/profile').filter(({ method }) => method === 'PATCH');

const open = async () => {
  await startApp();
  await signIn();
  await wait(0);
};

const openSettings = async () => {
  await open();
  await press('Settings');
  await screen.findByLabelText('Reminder time (HH:MM)');
};

const logShirt = async () => {
  await press('Add items');
  await fireEvent.press(await screen.findByRole('button', { name: 'Top, Navy, Shirt' }));
  await press('Save');
  await wait(0);
};

describe('the reminder setting', () => {
  it('is off by default and asks for no permission', async () => {
    await openSettings();

    expect(screen.getByText('The evening reminder is off.')).toBeTruthy();
    expect(permissionRequests()).toHaveLength(0);
    expect(scheduledReminders()).toHaveLength(0);
  });

  it('asks for permission when turned on and schedules the chosen time on the phone', async () => {
    await openSettings();

    await type('Reminder time (HH:MM)', '19:30');
    await press('Turn on reminder');
    await wait(0);

    expect(permissionRequests()).toHaveLength(1);
    expect(patches().map(({ body }) => body)).toEqual([{ reminderTime: '19:30' }]);
    expect(screen.getByText('A reminder arrives around 19:30.')).toBeTruthy();
    expect(reminderDays().slice(0, 2)).toEqual([today, tomorrow]);
    expect(reminderDays()).toHaveLength(60);
    expect(scheduledReminders()[0]!.trigger).toMatchObject({
      type: 'yearly',
      month: 2,
      day: 10,
      hour: 19,
      minute: 30,
    });
  });

  it('starts tomorrow when the chosen time has passed today', async () => {
    await openSettings();

    await type('Reminder time (HH:MM)', '08:00');
    await press('Turn on reminder');
    await wait(0);

    expect(reminderDays()[0]).toBe(tomorrow);
  });

  it('stays off when permission is refused, and offers the phone settings', async () => {
    const openPhoneSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    permission.answer = false;
    await openSettings();

    await press('Turn on reminder');
    await wait(0);

    expect(screen.getByText('Notifications are off for Wardrobe on this phone.')).toBeTruthy();
    expect(screen.getByText('The evening reminder is off.')).toBeTruthy();
    expect(patches()).toHaveLength(0);
    expect(scheduledReminders()).toHaveLength(0);
    await press('Open settings');
    expect(openPhoneSettings).toHaveBeenCalled();
  });

  it('rejects a time that is not HH:MM', async () => {
    await openSettings();

    await type('Reminder time (HH:MM)', '25:00');
    await press('Turn on reminder');

    expect(screen.getByText('Enter the time as HH:MM, such as 20:00.')).toBeTruthy();
    expect(permissionRequests()).toHaveLength(0);
    expect(patches()).toHaveLength(0);
  });

  it('moves the reminders when the time changes', async () => {
    permission.granted = true;
    serveReminder('20:00');
    await openSettings();

    await type('Reminder time (HH:MM)', '21:15');
    await press('Save reminder time');
    await wait(0);

    expect(scheduledReminders()).toHaveLength(60);
    expect(scheduledReminders()[0]!.trigger).toMatchObject({ hour: 21, minute: 15 });
  });

  it('cancels the reminders when turned off', async () => {
    permission.granted = true;
    serveReminder('20:00');
    await openSettings();
    expect(scheduledReminders()).toHaveLength(60);

    await press('Turn off reminder');
    await wait(0);

    expect(patches().map(({ body }) => body)).toEqual([{ reminderTime: null }]);
    expect(scheduledReminders()).toHaveLength(0);
  });

  it('keeps the typed time when saving fails', async () => {
    await openSettings();
    server.on('/v1/profile', () => 'offline');

    await type('Reminder time (HH:MM)', '18:45');
    await press('Turn on reminder');
    await wait(0);

    expect(screen.getByText('Not saved. Check your connection and try again.')).toBeTruthy();
    expect(screen.getByDisplayValue('18:45')).toBeTruthy();
    expect(scheduledReminders()).toHaveLength(0);
  });

  it('asks only when allowed by the user on a phone that lacks permission', async () => {
    serveReminder('20:00');
    await openSettings();

    expect(permissionRequests()).toHaveLength(0);
    expect(scheduledReminders()).toHaveLength(0);

    await press('Allow notifications');
    await wait(0);

    expect(permissionRequests()).toHaveLength(1);
    expect(scheduledReminders()).toHaveLength(60);
  });
});

describe('a day already logged on this phone', () => {
  beforeEach(() => {
    permission.granted = true;
    serveReminder('20:00');
    serveWearLogs();
  });

  const logFromReminder = async () => {
    await open();
    await act(async () => tapReminder(today));
    await logShirt();
  };

  it('has no reminder', async () => {
    await logFromReminder();

    expect(reminderDays()[0]).toBe(tomorrow);
    expect(reminderDays()).not.toContain(today);
  });

  it('stays without one after the app starts again', async () => {
    await logFromReminder();
    await screen.unmount();
    secureValues.set(sessionStorageKey, JSON.stringify(session()));

    await startApp();
    await wait(0);

    expect(reminderDays()[0]).toBe(tomorrow);
  });

  it('gets its reminder back when the entry is deleted', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    await logFromReminder();

    await fireEvent.press(await screen.findByRole('button', { name: /^Delete entry: Today/ }));
    await act(async () =>
      alert.mock.calls[0]![2]!.find(({ text }) => text === 'Delete')!.onPress!(),
    );
    await wait(0);

    expect(reminderDays()[0]).toBe(today);
  });
});

describe('tapping the reminder', () => {
  it('opens wear logging for that day', async () => {
    await open();

    await act(async () => tapReminder(yesterday));

    expect(screen).toHavePathname('/history/new');
    expect(screen.getByDisplayValue(yesterday)).toBeTruthy();
  });

  it('opens wear logging when it starts the app', async () => {
    secureValues.set(sessionStorageKey, JSON.stringify(session()));
    tapReminder(yesterday);

    await startApp();
    await wait(0);

    expect(screen).toHavePathname('/history/new');
    expect(screen.getByDisplayValue(yesterday)).toBeTruthy();
  });
});

describe('keeping the reminders current', () => {
  beforeEach(() => {
    permission.granted = true;
    serveReminder('20:00');
  });

  it('schedules again when the app comes back to the front', async () => {
    const listen = jest.spyOn(AppState, 'addEventListener');
    await open();
    jest.setSystemTime(new Date(2026, 2, 12, 12));

    await act(async () => {
      for (const [, listener] of listen.mock.calls) listener('active');
    });
    await wait(0);

    expect(reminderDays()[0]).toBe('2026-03-12');
    expect(scheduledReminders()).toHaveLength(60);
  });

  it('cancels them on sign out', async () => {
    await openSettings();
    expect(scheduledReminders()).toHaveLength(60);

    await press('Sign out');
    await screen.findByLabelText('Email address');
    await wait(0);

    expect(scheduledReminders()).toHaveLength(0);
  });
});
