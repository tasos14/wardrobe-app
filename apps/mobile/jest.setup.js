process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'test-publishable-key';

jest.mock('expo-secure-store', () => {
  const values = new Map();
  return {
    values,
    getItemAsync: jest.fn(async (key) => values.get(key) ?? null),
    setItemAsync: jest.fn(async (key, value) => {
      values.set(key, value);
    }),
    deleteItemAsync: jest.fn(async (key) => {
      values.delete(key);
    }),
  };
});

jest.mock('expo-crypto', () => ({
  randomUUID: () => require('node:crypto').randomUUID(),
}));

jest.mock('expo-file-system', () => {
  const files = new Map();
  class File {
    constructor(...parts) {
      this.uri = parts.join('/');
    }
    get exists() {
      return files.has(this.uri);
    }
    async text() {
      return files.get(this.uri);
    }
    writeSync(content) {
      files.set(this.uri, content);
    }
    delete() {
      files.delete(this.uri);
    }
  }
  return { files, File, Paths: { document: 'file:///documents' } };
});

jest.mock('expo-image', () => {
  const { createElement } = require('react');
  const Image = (props) => createElement('ExpoImage', props);
  Image.clearDiskCache = jest.fn(async () => true);
  Image.clearMemoryCache = jest.fn(async () => true);
  return { Image };
});

jest.mock('expo-location', () => ({
  Accuracy: { Low: 2 },
  getForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  requestForegroundPermissionsAsync: jest.fn(async () => ({ granted: false, canAskAgain: true })),
  getLastKnownPositionAsync: jest.fn(async () => null),
  getCurrentPositionAsync: jest.fn(),
}));

jest.mock('expo-notifications', () => {
  const { useSyncExternalStore } = require('react');
  const scheduled = new Map();
  const permission = { granted: false, canAskAgain: true, answer: true };
  const listeners = new Set();
  let response = null;
  const respond = (next) => {
    response = next;
    listeners.forEach((listener) => listener());
  };
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    scheduled,
    permission,
    respond,
    AndroidImportance: { DEFAULT: 5 },
    DEFAULT_ACTION_IDENTIFIER: 'default',
    SchedulableTriggerInputTypes: { YEARLY: 'yearly' },
    getPermissionsAsync: jest.fn(async () => ({
      granted: permission.granted,
      canAskAgain: permission.canAskAgain,
    })),
    requestPermissionsAsync: jest.fn(async () => {
      permission.granted = permission.answer;
      permission.canAskAgain = permission.answer;
      return { granted: permission.granted, canAskAgain: permission.canAskAgain };
    }),
    setNotificationChannelAsync: jest.fn(async () => null),
    scheduleNotificationAsync: jest.fn(async (request) => {
      scheduled.set(request.identifier, request);
      return request.identifier;
    }),
    cancelAllScheduledNotificationsAsync: jest.fn(async () => scheduled.clear()),
    useLastNotificationResponse: () => useSyncExternalStore(subscribe, () => response),
    clearLastNotificationResponse: jest.fn(() => respond(null)),
  };
});
