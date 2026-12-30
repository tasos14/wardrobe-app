import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import { queryClient } from '../queryClient';
import { storedFiles } from './files';
import { resetNotifications } from './notifications';
import { secureValues } from './secureStore';

export const startApp = () => renderRouter('src/app');

export const resetApp = () => {
  secureValues.clear();
  storedFiles.clear();
  queryClient.clear();
  resetNotifications();
  jest.restoreAllMocks();
};

export const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));

export const type = (label: string, text: string) =>
  fireEvent.changeText(screen.getByLabelText(label), text);

export const wait = (milliseconds: number) =>
  act(() => jest.advanceTimersByTimeAsync(milliseconds));

export const openTab = (name: string) =>
  fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${name}, tab`) }));

export const openCloset = async () => {
  await startApp();
  await signIn();
  await openTab('Closet');
};

export const requestCode = async (email = 'ada@example.com') => {
  await screen.findByLabelText('Email address');
  await type('Email address', email);
  await press('Send code');
  await screen.findByLabelText('6-digit code');
};

export const enterCode = async (code = '123456') => {
  await type('6-digit code', code);
  await press('Sign in');
};

export const signIn = async () => {
  await requestCode();
  await enterCode();
  await screen.findByText('No suggestions yet');
};
