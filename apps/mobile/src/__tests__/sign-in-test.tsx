import { screen } from 'expo-router/testing-library';
import { enterCode, press, requestCode, resetApp, startApp, type, wait } from '../testing/app';
import { failure, fakeServer } from '../testing/server';

afterEach(resetApp);

const minute = 60_000;

describe('signing in with an emailed code', () => {
  it('sends a code to a new or existing account and signs in', async () => {
    const server = fakeServer();
    await startApp();

    await requestCode(' ada@example.com ');
    expect(screen.getByText('We sent a 6-digit code to ada@example.com.')).toBeTruthy();
    expect(server.requestsTo('/auth/v1/otp')[0]?.body).toMatchObject({
      email: 'ada@example.com',
      create_user: true,
    });

    await enterCode();

    expect(await screen.findByText('No suggestions yet')).toBeTruthy();
    expect(server.requestsTo('/auth/v1/verify')[0]?.body).toMatchObject({
      email: 'ada@example.com',
      token: '123456',
      type: 'email',
    });
  });

  it('rejects an address that is not an email without contacting the server', async () => {
    const server = fakeServer();
    await startApp();
    await screen.findByLabelText('Email address');

    await type('Email address', 'ada');
    await press('Send code');

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a valid email address.');
    expect(server.requestsTo('/auth/v1/otp')).toHaveLength(0);
  });

  it('asks for all six digits', async () => {
    const server = fakeServer();
    await startApp();
    await requestCode();

    await enterCode('123');

    expect(screen.getByRole('alert')).toHaveTextContent('Enter the 6 digits from the email.');
    expect(server.requestsTo('/auth/v1/verify')).toHaveLength(0);
  });

  it('explains a wrong code', async () => {
    const server = fakeServer();
    server.on('/auth/v1/verify', () => failure(403, 'otp_expired'));
    await startApp();
    await requestCode();

    await enterCode();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That code is not right. Check the newest email and try again.',
    );
  });

  it('explains an expired code', async () => {
    const server = fakeServer();
    server.on('/auth/v1/verify', () => failure(403, 'otp_expired'));
    await startApp();
    await requestCode();

    await wait(10 * minute);
    await enterCode();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'That code has expired. Send a new one.',
    );
  });

  it('resends a code and restarts its lifetime', async () => {
    const server = fakeServer();
    server.on('/auth/v1/verify', () => failure(403, 'otp_expired'));
    await startApp();
    await requestCode();
    await wait(10 * minute);

    await press('Send a new code');

    expect(await screen.findByText('We sent a new code to ada@example.com.')).toBeTruthy();
    expect(server.requestsTo('/auth/v1/otp')).toHaveLength(2);

    await enterCode();

    expect(await screen.findByRole('alert')).toHaveTextContent(/That code is not right/);
  });

  it('asks to wait when codes are requested too often', async () => {
    const server = fakeServer();
    await startApp();
    await requestCode();
    server.on('/auth/v1/otp', () => failure(429, 'over_email_send_rate_limit'));

    await press('Send a new code');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Wait a minute and try again.',
    );
  });

  it('says there is no connection when a code cannot be requested', async () => {
    const server = fakeServer();
    server.on('/auth/v1/otp', () => 'offline');
    await startApp();
    await screen.findByLabelText('Email address');

    await type('Email address', 'ada@example.com');
    await press('Send code');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No connection. Check your internet and try again.',
    );
    expect(screen.getByDisplayValue('ada@example.com')).toBeTruthy();
  });

  it('keeps the code when there is no connection to check it', async () => {
    const server = fakeServer();
    server.on('/auth/v1/verify', () => 'offline');
    await startApp();
    await requestCode();

    await enterCode();

    expect(await screen.findByRole('alert')).toHaveTextContent(/No connection/);
    expect(screen.getByDisplayValue('123456')).toBeTruthy();
  });

  it('reports a server failure without blaming the connection', async () => {
    const server = fakeServer();
    server.on('/auth/v1/otp', () => failure(500, 'unexpected_failure'));
    await startApp();
    await screen.findByLabelText('Email address');

    await type('Email address', 'ada@example.com');
    await press('Send code');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
  });

  it('goes back to change the email address', async () => {
    fakeServer();
    await startApp();
    await requestCode();

    await press('Use a different email');

    expect(screen.getByDisplayValue('ada@example.com')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Send code' })).toBeTruthy();
  });
});
