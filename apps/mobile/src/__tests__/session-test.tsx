import { screen, waitFor } from 'expo-router/testing-library';
import { sessionStorageKey } from '../auth/client';
import { secureStorage } from '../auth/secureStorage';
import { queryClient } from '../queryClient';
import { press, resetApp, signIn, startApp, wait } from '../testing/app';
import { secureValues } from '../testing/secureStore';
import { failure, fakeServer, ok, session } from '../testing/server';

afterEach(resetApp);

const storeSession = (value: ReturnType<typeof session>) =>
  secureStorage.setItem(sessionStorageKey, JSON.stringify(value));

const storedSession = async () => {
  const value = await secureStorage.getItem(sessionStorageKey);
  return value ? (JSON.parse(value) as ReturnType<typeof session>) : null;
};

describe('the session', () => {
  it('is kept in secure storage and survives a restart', async () => {
    fakeServer();
    const first = await startApp();
    await signIn();
    expect((await storedSession())?.refresh_token).toBe('refresh-token');
    await first.unmount();

    await startApp();

    expect(await screen.findByText('No suggestions yet')).toBeTruthy();
  });

  it('refreshes an expired access token', async () => {
    const server = fakeServer();
    await storeSession(session({ expiresIn: -60 }));

    await startApp();

    expect(await screen.findByText('No suggestions yet')).toBeTruthy();
    await wait(1000);
    expect((await storedSession())?.access_token).toBe('refreshed-token');
    expect(server.requestsTo('/auth/v1/token')[0]?.body).toEqual({
      refresh_token: 'refresh-token',
    });
  });

  it('stays signed in offline with an expired token and refreshes once back online', async () => {
    const server = fakeServer();
    server.on('/auth/v1/token', () => 'offline');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await storeSession(session({ expiresIn: -60 }));

    await startApp();
    expect(await screen.findByText('No suggestions yet')).toBeTruthy();
    await wait(60_000);

    expect(screen.getByText('No suggestions yet')).toBeTruthy();
    expect((await storedSession())?.refresh_token).toBe('refresh-token');

    server.on('/auth/v1/token', () => ok(session({ accessToken: 'refreshed-token' })));
    await wait(2 * 60_000);

    expect((await storedSession())?.access_token).toBe('refreshed-token');
  });

  it('returns to sign-in when the refresh token is rejected', async () => {
    const server = fakeServer();
    server.on('/auth/v1/token', () => failure(400, 'refresh_token_not_found'));
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await storeSession(session({ expiresIn: -60 }));

    await startApp();

    expect(await screen.findByLabelText('Email address')).toBeTruthy();
    expect(secureValues.size).toBe(0);
  });
});

describe('signing out', () => {
  const signOut = async () => {
    await press('Settings');
    await screen.findByText('Server connected');
    expect(queryClient.getQueryCache().getAll()).not.toHaveLength(0);
    await press('Sign out');
  };

  it('clears the session and all cached data', async () => {
    const server = fakeServer();
    await startApp();
    await signIn();
    queryClient.setQueryData(['items'], ['navy top']);

    await signOut();

    expect(await screen.findByLabelText('Email address')).toBeTruthy();
    expect(secureValues.size).toBe(0);
    await waitFor(() => expect(queryClient.getQueryCache().getAll()).toHaveLength(0));
    expect(server.requestsTo('/auth/v1/logout')).toHaveLength(1);
  });

  it('works without a connection', async () => {
    const server = fakeServer();
    await startApp();
    await signIn();
    server.on('/auth/v1/logout', () => 'offline');

    await signOut();

    expect(await screen.findByLabelText('Email address')).toBeTruthy();
    expect(secureValues.size).toBe(0);
  });
});
