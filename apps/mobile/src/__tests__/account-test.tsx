import { fireEvent, screen } from 'expo-router/testing-library';
import { Linking } from 'react-native';
import { press, resetApp, signIn, startApp, type } from '../testing/app';
import { secureValues } from '../testing/secureStore';
import { failure, fakeServer, ok } from '../testing/server';

afterEach(resetApp);

const openSettings = async () => {
  await startApp();
  await signIn();
  await press('Settings');
  await screen.findByText('Server connected');
};

const exported = {
  url: 'http://127.0.0.1:54321/storage/v1/object/sign/exports/user/file.zip?token=abc',
  expiresAt: '2026-03-02T09:30:00.000Z',
};

describe('exporting data', () => {
  it('offers the download through a link on the Supabase address', async () => {
    const server = fakeServer();
    server.on('/v1/export', () => ({ status: 201, body: exported }));
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await openSettings();

    await press('Export my data');
    expect(await screen.findByText(/Your export is ready/)).toBeTruthy();
    await press('Download export');

    expect(server.requestsTo('/v1/export')[0]?.method).toBe('POST');
    expect(open).toHaveBeenCalledWith(
      'http://10.0.2.2:54321/storage/v1/object/sign/exports/user/file.zip?token=abc',
    );
  });

  it('says when it fails and can be tried again', async () => {
    const server = fakeServer();
    server.on('/v1/export', () => 'offline');
    await openSettings();

    await press('Export my data');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not export/);

    server.on('/v1/export', () => ({ status: 201, body: exported }));
    await press('Export my data');

    expect(await screen.findByText(/Your export is ready/)).toBeTruthy();
  });
});

describe('deleting the account', () => {
  const openDeletion = async () => {
    await openSettings();
    await press('Delete account');
    await screen.findByLabelText('Type DELETE to confirm');
  };

  const confirmButton = () => screen.getByRole('button', { name: 'Delete my account permanently' });

  it('explains that it is permanent and waits for the typed confirmation', async () => {
    const server = fakeServer();
    await openDeletion();

    expect(screen.getByText(/permanent and cannot be undone/)).toBeTruthy();
    for (const typed of ['', 'delete', 'DELET']) {
      await type('Type DELETE to confirm', typed);
      expect(confirmButton()).toBeDisabled();
      await fireEvent.press(confirmButton());
    }

    expect(server.requestsTo('/v1/account')).toHaveLength(0);
  });

  it('deletes the account and signs out', async () => {
    const server = fakeServer();
    server.on('/v1/account', () => ({ status: 204, body: null }));
    server.on('/auth/v1/logout', () => failure(403, 'user_not_found'));
    await openDeletion();

    await type('Type DELETE to confirm', 'DELETE');
    await press('Delete my account permanently');

    expect(await screen.findByLabelText('Email address')).toBeTruthy();
    expect(secureValues.size).toBe(0);
    expect(server.requestsTo('/v1/account')).toEqual([
      expect.objectContaining({ method: 'DELETE', body: { confirmation: 'DELETE' } }),
    ]);
  });

  it.each([
    ['there is no connection', () => 'offline' as const],
    ['the server fails', () => ({ ...ok(), status: 500 })],
  ])('stays signed in and can retry when %s', async (_case, reply) => {
    const server = fakeServer();
    server.on('/v1/account', reply);
    await openDeletion();
    await type('Type DELETE to confirm', 'DELETE');

    await press('Delete my account permanently');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Try again to finish/);
    expect(secureValues.size).toBeGreaterThan(0);

    server.on('/v1/account', () => ({ status: 204, body: null }));
    await press('Delete my account permanently');

    expect(await screen.findByLabelText('Email address')).toBeTruthy();
  });
});
