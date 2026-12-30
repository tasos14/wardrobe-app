import { fireEvent, screen } from 'expo-router/testing-library';
import { openTab, press, resetApp, signIn, startApp, type, wait } from '../testing/app';
import { item, itemId } from '../testing/items';
import { fakeServer, noLocation, ok } from '../testing/server';

afterEach(resetApp);

const often = item({ timesWorn: 9, lastWorn: '2026-05-04', price: 45 });
const rarely = item({
  id: '6f1d0c9e-4a53-4f0e-9a43-6f6f0b7a2d12',
  category: 'shoes',
  color: 'black',
  brand: null,
  price: null,
});

const usage = {
  mostWorn: [often],
  leastWorn: [rarely],
  unused: [rarely],
  costPerWear: [{ item: often, cost: 5 }],
  leftOut: { withoutPrice: 1, withoutWears: 2 },
};

const openInsights = async (insights: object = usage, currency = 'EUR') => {
  const server = fakeServer();
  server.on('/v1/insights', () => ok(insights));
  server.on('/v1/profile', () => ok({ ...noLocation, currency }));
  server.on(`/v1/items/${itemId}`, () => ok(often));
  await startApp();
  await signIn();
  await openTab('Insights');
  return server;
};

const row = (name: string) => screen.getByRole('button', { name });

describe('insights', () => {
  it('shows the most worn, least worn and unused items', async () => {
    const server = await openInsights();

    expect(await screen.findByRole('header', { name: 'Most worn' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Least worn' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Not worn in 90 days' })).toBeTruthy();
    expect(row('Top, Navy, Acme, Times worn: 9')).toBeTruthy();
    expect(row('Shoes, Black, Times worn: 0')).toBeTruthy();
    expect(row('Shoes, Black, Never worn')).toBeTruthy();
    expect(server.requestsTo('/v1/insights')[0]!.query).toEqual({
      utcOffsetMinutes: String(-new Date().getTimezoneOffset()),
    });
  });

  it('shows cost per wear in the chosen currency and explains what is left out', async () => {
    await openInsights(usage, 'GBP');

    expect(
      await screen.findByRole('button', { name: 'Top, Navy, Acme, 5.00 GBP per wear' }),
    ).toBeTruthy();
    expect(
      screen.getByText('Price divided by times worn. An item needs a price and at least one wear.'),
    ).toBeTruthy();
    expect(screen.getByText('Left out with no price: 1')).toBeTruthy();
    expect(screen.getByText('Left out as not worn yet: 2')).toBeTruthy();
  });

  it('says when a list has nothing in it', async () => {
    await openInsights({
      ...usage,
      mostWorn: [],
      unused: [],
      costPerWear: [],
      leftOut: { withoutPrice: 0, withoutWears: 0 },
    });

    expect(await screen.findByText('Nothing has been worn yet.')).toBeTruthy();
    expect(screen.getByText('Nothing has gone unworn for 90 days.')).toBeTruthy();
    expect(screen.getByText('No item has both a price and a wear yet.')).toBeTruthy();
    expect(screen.queryByText(/^Left out/)).toBeNull();
  });

  it('opens the details of a selected item', async () => {
    await openInsights();

    await fireEvent.press(
      await screen.findByRole('button', { name: 'Top, Navy, Acme, Times worn: 9' }),
    );

    expect(screen).toHavePathname(`/items/${itemId}`);
    expect(await screen.findByLabelText('Price: 45.00 EUR')).toBeTruthy();
  });

  it('allows a retry when the insights cannot be loaded', async () => {
    const server = fakeServer();
    server.on('/v1/insights', () => 'offline');
    await startApp();
    await signIn();
    await openTab('Insights');
    expect(
      await screen.findByText('Could not load your insights. Check your connection and try again.'),
    ).toBeTruthy();
    server.on('/v1/insights', () => ok(usage));

    await press('Try again');

    expect(await screen.findByRole('header', { name: 'Most worn' })).toBeTruthy();
  });

  it('keeps showing saved insights when they cannot be refreshed', async () => {
    const server = await openInsights();
    await screen.findByRole('header', { name: 'Most worn' });
    server.on('/v1/insights', () => 'offline');

    await openTab('Today');
    await openTab('Insights');

    expect(await screen.findByText('Showing saved insights. Could not refresh them.')).toBeTruthy();
    expect(row('Top, Navy, Acme, Times worn: 9')).toBeTruthy();
  });
});

describe('the currency setting', () => {
  const openSettings = async () => {
    const server = fakeServer();
    await startApp();
    await signIn();
    await press('Settings');
    await screen.findByDisplayValue('EUR');
    return server;
  };

  const patches = (server: ReturnType<typeof fakeServer>) =>
    server.requestsTo('/v1/profile').filter(({ method }) => method === 'PATCH');

  it('saves a new currency code', async () => {
    const server = await openSettings();

    await type('Currency code', ' gbp ');
    await press('Save currency');

    expect(await screen.findByText('Currency saved.')).toBeTruthy();
    expect(patches(server).map(({ body }) => body)).toEqual([{ currency: 'GBP' }]);
    expect(screen.getByDisplayValue('GBP')).toBeTruthy();
  });

  it('rejects a code that is not three letters', async () => {
    const server = await openSettings();

    await type('Currency code', 'E1');
    await press('Save currency');

    expect(screen.getByText('Enter a three-letter currency code, such as EUR.')).toBeTruthy();
    expect(patches(server)).toEqual([]);
  });

  it('keeps what was typed when saving fails', async () => {
    const server = await openSettings();
    server.on('/v1/profile', () => 'offline');

    await type('Currency code', 'SEK');
    await press('Save currency');
    await wait(0);

    expect(await screen.findByText('Not saved. Check your connection and try again.')).toBeTruthy();
    expect(screen.getByDisplayValue('SEK')).toBeTruthy();
  });
});
