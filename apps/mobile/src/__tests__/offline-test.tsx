import { fireEvent, screen } from 'expo-router/testing-library';
import { Image } from 'expo-image';
import { queryClient } from '../queryClient';
import {
  enterCode,
  openCloset,
  openTab,
  press,
  requestCode,
  resetApp,
  startApp,
  type,
  wait,
} from '../testing/app';
import { storedFiles } from '../testing/files';
import { item, itemId } from '../testing/items';
import { fakeServer, noLocation, ok, session, user } from '../testing/server';

let server: ReturnType<typeof fakeServer>;

beforeEach(() => {
  server = fakeServer();
  server.on('/v1/items', () => ok({ items: [item()], nextCursor: null }));
  server.on(`/v1/items/${itemId}`, () => ok(item()));
});

afterEach(resetApp);

const loadThenClose = async () => {
  const app = await openCloset();
  await screen.findByRole('button', { name: 'Top, Navy, Acme' });
  await wait(2000);
  return app;
};

const firstRun = async () => {
  const app = await startApp();
  await requestCode();
  await enterCode();
  await screen.findByText('No suggestions yet');
  await openTab('Closet');
  await screen.findByRole('button', { name: 'Top, Navy, Acme' });
  await wait(2000);
  await app.unmount();
  queryClient.clear();
};

const goOffline = () => {
  server.on('/v1/items', () => 'offline');
  server.on(`/v1/items/${itemId}`, () => 'offline');
};

const restart = async () => {
  await startApp();
  await screen.findByText('No suggestions yet');
  await openTab('Closet');
};

describe('without a connection', () => {
  it('still shows clothes, photos and details after a restart', async () => {
    await firstRun();
    goOffline();

    await restart();

    expect(await screen.findByText(/Showing saved clothes/)).toBeTruthy();
    expect(screen.getByTestId('photo').props.source.cacheKey).toBe('user/old.jpg');
    await fireEvent.press(screen.getByRole('button', { name: 'Top, Navy, Acme' }));
    expect(await screen.findByLabelText('Brand: Acme')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('offers saved clothes when building an outfit after a restart', async () => {
    await firstRun();
    goOffline();
    await startApp();
    await screen.findByText('No suggestions yet');
    await openTab('Outfits');
    await fireEvent.press(await screen.findByRole('button', { name: 'New outfit' }));

    await press('Choose top');

    expect(await screen.findByRole('button', { name: 'Top, Navy, Acme' })).toBeTruthy();
    expect(screen.getByText(/Showing saved clothes/)).toBeTruthy();
  });

  it('searches and filters the saved clothes in the closet after a restart', async () => {
    await firstRun();
    goOffline();
    await restart();
    await screen.findByText(/Showing saved clothes/);

    await press('Filters');
    await fireEvent.press(screen.getByRole('radio', { name: 'Top' }));
    await type('Search brand or notes', 'acm');
    await wait(500);

    expect(await screen.findByText(/Showing saved clothes/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Top, Navy, Acme' })).toBeTruthy();
    expect(screen.queryByText(/Could not load your clothes/)).toBeNull();
  });

  it.each([
    ['offers saved clothes', 'casual' as const, 'Top, Navy, Other'],
    ['does not claim there are no swaps', 'work' as const, undefined],
  ])('%s when swapping a piece after a restart', async (_, occasionOfOther, offered) => {
    const worn = item({ occasions: ['casual'] });
    const other = item({
      id: '00000000-0000-4000-8000-000000000020',
      brand: 'Other',
      occasions: [occasionOfOther],
    });
    server.on('/v1/profile', () =>
      ok({ ...noLocation, locationMode: 'city', city: { name: 'Athens', lat: 38, lon: 23.7 } }),
    );
    server.on('/v1/weather', () =>
      ok({ temperature: 17, feelsLike: 16, rainChance: 1, band: 'mild' }),
    );
    server.on('/v1/suggestions', () =>
      ok({
        band: 'mild',
        suggestions: [{ items: [worn], reasons: [{ code: 'never_worn' }] }],
        missing: [],
      }),
    );
    server.on('/v1/items', () => ok({ items: [worn, other], nextCursor: null }));
    const app = await startApp();
    await requestCode();
    await enterCode();
    await screen.findByText('Outfit idea 1');
    await openTab('Closet');
    await screen.findByRole('button', { name: 'Top, Navy, Other' });
    await wait(2000);
    await app.unmount();
    queryClient.clear();
    goOffline();
    server.on('/v1/suggestions', () => 'offline');
    await startApp();

    await fireEvent.press(await screen.findByRole('button', { name: /^Swap Top/ }));
    await wait(500);

    if (offered) {
      expect(await screen.findByRole('button', { name: offered })).toBeTruthy();
      expect(screen.getAllByText(/Showing saved/).length).toBeGreaterThan(0);
    } else {
      expect(await screen.findByText(/Could not load your clothes/)).toBeTruthy();
    }
  });

  it('does not call a category empty when none of the saved clothes are in it', async () => {
    await firstRun();
    goOffline();
    await startApp();
    await screen.findByText('No suggestions yet');
    await openTab('Outfits');
    await fireEvent.press(await screen.findByRole('button', { name: 'New outfit' }));

    await press('Choose bottom');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your clothes/);
  });

  it('keeps them through a second offline restart', async () => {
    await firstRun();
    goOffline();
    const second = await startApp();
    await screen.findByText('No suggestions yet');
    await openTab('Closet');
    await screen.findByText(/Showing saved clothes/);
    await wait(2000);
    await second.unmount();
    queryClient.clear();

    await restart();

    expect(await screen.findByRole('button', { name: 'Top, Navy, Acme' })).toBeTruthy();
  });

  it('does not show one account the clothes saved by another', async () => {
    await firstRun();
    goOffline();
    for (const [name, value] of storedFiles) {
      storedFiles.set(name, value.replace(user.id, session().user.id.replace(/1$/, '2')));
    }

    await restart();

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your clothes/);
  });
});

describe('signing out', () => {
  it('removes the saved clothes and photos from the phone', async () => {
    await loadThenClose();
    expect(storedFiles.size).toBe(1);
    jest.mocked(Image.clearDiskCache).mockClear();

    await press('Settings');
    await press('Sign out');
    await screen.findByLabelText('Email address');
    await wait(2000);

    expect(storedFiles.size).toBe(0);
    expect(Image.clearDiskCache).toHaveBeenCalled();
    expect(Image.clearMemoryCache).toHaveBeenCalled();
  });
});
