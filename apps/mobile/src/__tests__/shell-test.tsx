import { fireEvent, screen } from 'expo-router/testing-library';
import { press, resetApp, signIn, startApp } from '../testing/app';
import { fakeServer, ok } from '../testing/server';

afterEach(resetApp);

const openSettings = async () => {
  await startApp();
  await signIn();
  await press('Settings');
};

describe('the app shell', () => {
  it.each([
    ['Closet', 'Your closet is empty'],
    ['Outfits', 'No outfits yet'],
    ['Insights', 'No insights yet'],
    ['Today', 'No suggestions yet'],
  ])('shows an empty state on the %s tab', async (tab, title) => {
    fakeServer();
    await startApp();
    await signIn();

    await fireEvent.press(screen.getByRole('button', { name: new RegExp(`^${tab}, tab`) }));

    expect(await screen.findByRole('header', { name: title })).toBeTruthy();
  });

  it('opens settings from the header and reports a connected server', async () => {
    fakeServer();

    await openSettings();

    expect(await screen.findByText('Server connected')).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith('http://10.0.2.2:3000/health');
  });

  it('reports an unexpected health response as unavailable', async () => {
    const server = fakeServer();
    server.on('/health', () => ok({ status: 'down' }));

    await openSettings();

    expect(await screen.findByText('Server unavailable')).toBeTruthy();
  });

  it('reports a failed request as unavailable and allows a retry', async () => {
    const server = fakeServer();
    server.on('/health', () => 'offline');
    await openSettings();
    expect(await screen.findByText('Server unavailable')).toBeTruthy();
    server.on('/health', () => ok({ status: 'ok' }));

    await press('Try again');

    expect(await screen.findByText('Server connected')).toBeTruthy();
  });
});
