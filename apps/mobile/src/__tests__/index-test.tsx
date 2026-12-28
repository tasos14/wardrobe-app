import { render, screen } from '@testing-library/react-native';
import HomeScreen from '../app/index';

const respondWith = (body: unknown) =>
  jest.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(JSON.stringify(body)));

afterEach(() => jest.restoreAllMocks());

describe('HomeScreen', () => {
  it('shows the placeholder and a connected server', async () => {
    respondWith({ status: 'ok' });

    await render(<HomeScreen />);

    expect(screen.getByRole('header', { name: 'Your wardrobe' })).toBeTruthy();
    expect(await screen.findByText('Server connected')).toBeTruthy();
    expect(globalThis.fetch).toHaveBeenCalledWith('http://10.0.2.2:3000/health');
  });

  it('reports an unexpected health response as unavailable', async () => {
    respondWith({ status: 'down' });

    await render(<HomeScreen />);

    expect(await screen.findByText('Server unavailable')).toBeTruthy();
  });

  it('reports a failed request as unavailable', async () => {
    jest.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('offline'));

    await render(<HomeScreen />);

    expect(await screen.findByText('Server unavailable')).toBeTruthy();
  });
});
