import { fireEvent, screen } from 'expo-router/testing-library';
import * as Location from 'expo-location';
import { Linking } from 'react-native';
import { queryClient } from '../queryClient';
import { press, resetApp, signIn, startApp, type, wait } from '../testing/app';
import { storedFiles } from '../testing/files';
import { fakeLocation } from '../testing/location';
import { fakeServer, noLocation, ok } from '../testing/server';

const mild = { temperature: 17.4, feelsLike: 15.6, rainChance: 40, band: 'mild' };
const athens = {
  name: 'Athens',
  region: 'Attica',
  country: 'Greece',
  lat: 37.98381,
  lon: 23.72754,
};
const inAthens = {
  ...noLocation,
  locationMode: 'city',
  city: { name: 'Athens, Attica, Greece', lat: 38, lon: 23.7 },
};
const inDevice = { ...noLocation, locationMode: 'device' };
const question = 'Cold, mild or hot?';
const explanation = /only your approximate location/;

let server: ReturnType<typeof fakeServer>;
let location: ReturnType<typeof fakeLocation>;

beforeEach(() => {
  server = fakeServer();
  location = fakeLocation();
  server.on('/v1/weather', () => ok(mild));
});

afterEach(() => {
  jest.useRealTimers();
  resetApp();
});

const open = async () => {
  const app = await startApp();
  await signIn();
  return app;
};

const pressWhenShown = async (name: string) =>
  fireEvent.press(await screen.findByRole('button', { name }));

const showsMildWeather = async () => {
  expect(await screen.findByText('Feels like 15.6 °C · Mild')).toBeTruthy();
  expect(screen.getByText('Temperature 17.4 °C · Rain 40%')).toBeTruthy();
};

const unavailable = () => {
  server.on('/v1/weather', () => ({
    status: 503,
    body: { error: { code: 'weather_unavailable', message: 'Weather is unavailable.' } },
  }));
};

const restart = async () => {
  await startApp();
  await screen.findByText('No suggestions yet');
};

const closeAfterLoading = async (app: Awaited<ReturnType<typeof startApp>>) => {
  await wait(2000);
  await app.unmount();
  queryClient.clear();
};

describe('device location', () => {
  it('is explained first and requested only when asked for', async () => {
    await open();

    expect(await screen.findByText(explanation)).toBeTruthy();
    expect(location.request).not.toHaveBeenCalled();
    expect(location.current).not.toHaveBeenCalled();
  });

  it('sends only rounded coordinates and never keeps the precise ones', async () => {
    await open();

    await pressWhenShown('Use my approximate location');

    await showsMildWeather();
    expect(location.request).toHaveBeenCalledTimes(1);
    expect(location.current).toHaveBeenCalledWith({
      accuracy: Location.Accuracy.Low,
      mayShowUserSettingsDialog: false,
    });
    expect(server.requestsTo('/v1/weather').map(({ query }) => query)).toContainEqual({
      lat: '38',
      lon: '23.7',
    });
    const patches = server.requestsTo('/v1/profile').filter(({ method }) => method === 'PATCH');
    expect(patches.map(({ body }) => body)).toEqual([{ locationMode: 'device' }]);
    await wait(2000);
    expect([...storedFiles.values()].join('')).not.toMatch(/37\.98|23\.72/);
  });

  it('is not requested again once chosen, even if it was switched off', async () => {
    server.on('/v1/profile', () => ok(inDevice));
    await open();

    expect(await screen.findByText(explanation)).toBeTruthy();
    expect(screen.getByText(question)).toBeTruthy();
    expect(location.request).not.toHaveBeenCalled();
    expect(server.requestsTo('/v1/weather')).toEqual([]);
  });

  it('offers a city and the phone settings when refused for good', async () => {
    location.state.answer = false;
    location.state.canAskAgain = false;
    const openSettings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await open();

    await pressWhenShown('Use my approximate location');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Location is off/);
    await press('Open settings');
    expect(openSettings).toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Choose a city' })).toBeTruthy();
    expect(screen.getByText(question)).toBeTruthy();
  });

  it('asks about the weather when the position cannot be found', async () => {
    server.on('/v1/profile', () => ok(inDevice));
    location.state.granted = true;
    location.current.mockRejectedValue(new Error('Location services are off'));

    await open();

    expect(await screen.findByText(question)).toBeTruthy();
  });
});

describe('choosing a city', () => {
  const search = async (text: string) => {
    await pressWhenShown('Choose a city');
    await type('City name', text);
    await press('Search');
  };

  it('saves the chosen city and shows its weather', async () => {
    server.on('/v1/cities', () => ok({ cities: [athens] }));
    await open();

    await search(' Athens ');
    await fireEvent.press(await screen.findByRole('button', { name: 'Athens, Attica, Greece' }));

    await showsMildWeather();
    expect(server.requestsTo('/v1/cities')[0]!.query).toEqual({ q: 'Athens' });
    const patches = server.requestsTo('/v1/profile').filter(({ method }) => method === 'PATCH');
    expect(patches.map(({ body }) => body)).toEqual([
      { locationMode: 'city', city: inAthens.city },
    ]);
    expect(location.request).not.toHaveBeenCalled();
  });

  it('says when nothing matches', async () => {
    server.on('/v1/cities', () => ok({ cities: [] }));
    await open();

    await search('Zzzz');

    expect(await screen.findByText('No cities found.')).toBeTruthy();
  });

  it('asks for at least two letters', async () => {
    await open();

    await search('a');

    expect(await screen.findByRole('alert')).toHaveTextContent(/at least 2 letters/);
    expect(server.requestsTo('/v1/cities')).toEqual([]);
  });

  it('keeps the typed name when the search or the save fails', async () => {
    server.on('/v1/cities', () => 'offline');
    await open();
    await search('Athens');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not search/);
    server.on('/v1/cities', () => ok({ cities: [athens] }));
    await press('Search');
    await screen.findByRole('button', { name: 'Athens, Attica, Greece' });
    server.on('/v1/profile', () => 'offline');

    await press('Athens, Attica, Greece');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Not saved/);
    expect(screen.getByLabelText('City name').props.value).toBe('Athens');
  });

  it('can be reached from settings', async () => {
    await open();
    await press('Settings');

    await press('Location');

    expect(await screen.findByLabelText('City name')).toBeTruthy();
  });
});

describe('when the weather is unavailable', () => {
  beforeEach(() => {
    server.on('/v1/profile', () => ok(inAthens));
  });

  it('asks whether it is cold, mild or hot and remembers the answer today', async () => {
    unavailable();
    const app = await open();
    await screen.findByText(question);

    await fireEvent.press(screen.getByRole('radio', { name: 'Cold' }));

    expect(await screen.findByRole('radio', { name: 'Cold', checked: true })).toBeTruthy();
    await closeAfterLoading(app);
    await restart();
    expect(await screen.findByRole('radio', { name: 'Cold', checked: true })).toBeTruthy();
  });

  it('can be refreshed', async () => {
    unavailable();
    await open();
    await screen.findByText(question);
    server.on('/v1/weather', () => ok(mild));

    await press('Refresh weather');

    await showsMildWeather();
    expect(screen.queryByText(question)).toBeNull();
  });

  it('uses today’s last result, also after a restart', async () => {
    const app = await open();
    await showsMildWeather();
    await closeAfterLoading(app);
    unavailable();

    await restart();

    await showsMildWeather();
    expect(await screen.findByText(/Showing earlier weather from today/)).toBeTruthy();
    expect(screen.queryByText(question)).toBeNull();
  });

  it('does not use a result from another day', async () => {
    jest.useFakeTimers({ now: new Date(2026, 2, 4, 12) });
    const app = await open();
    await showsMildWeather();
    await closeAfterLoading(app);
    unavailable();
    jest.setSystemTime(new Date(2026, 2, 5, 12));

    await restart();

    expect(await screen.findByText(question)).toBeTruthy();
    expect(screen.queryByText(/15\.6/)).toBeNull();
  });
});
