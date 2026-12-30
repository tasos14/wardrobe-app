import { removeBackground } from '@six33/react-native-bg-removal';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Alert, Image, StyleSheet, type AlertButton } from 'react-native';
import { press, resetApp, signIn, startApp, type } from '../testing/app';
import { item, itemId } from '../testing/items';
import { failure, fakeServer, ok } from '../testing/server';
import { fakeUploads, type FakeUpload } from '../testing/uploads';

jest.mock('@six33/react-native-bg-removal', () => ({ removeBackground: jest.fn() }));

jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

jest.mock('expo-image-manipulator', () =>
  jest.requireActual('../testing/photos').manipulatorModule(),
);

const itemPath = `/v1/items/${itemId}`;

let server: ReturnType<typeof fakeServer>;
let uploads: FakeUpload[];
let stored: ReturnType<typeof item>[];
let buttons: AlertButton[];

const openItem = async () => {
  await startApp();
  await signIn();
  await fireEvent.press(screen.getByRole('button', { name: /^Closet, tab/ }));
  await openForEditing('Top, Navy, Acme');
};

const openForEditing = async (name: string) => {
  await fireEvent.press(await screen.findByRole('button', { name }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Edit item' }));
  await screen.findByRole('button', { name: 'Save changes' });
};

const changes = () => server.requestsTo(itemPath).filter(({ method }) => method === 'PATCH');

const deletions = () => server.requestsTo(itemPath).filter(({ method }) => method === 'DELETE');

const answer = (text: string) =>
  act(async () => buttons.find((button) => button.text === text)!.onPress?.());

const holdDeletion = () => {
  const respond = jest.mocked(fetch).getMockImplementation()!;
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  jest.mocked(fetch).mockImplementation(async (input, init) => {
    if (init?.method === 'DELETE') await held;
    return respond(input, init);
  });
  return () => act(async () => release());
};

beforeEach(() => {
  uploads = fakeUploads();
  stored = [item()];
  server = fakeServer();
  server.on('/v1/items', () => ok({ items: stored, nextCursor: null }));
  server.on(itemPath, ({ method, body }) => {
    if (method === 'DELETE') {
      stored = [];
      return { status: 204, body: null };
    }
    if (method === 'PATCH') stored = [item({ ...stored[0], ...body })];
    return ok(stored[0]);
  });
  server.on('/v1/uploads', () =>
    ok({
      path: 'user/new',
      url: 'http://127.0.0.1:54321/storage/v1/object/upload/sign/photos/user/new?token=t',
      expiresAt: '2026-12-29T12:00:00.000Z',
    }),
  );
  jest.mocked(removeBackground).mockReset().mockRejectedValue(new Error('no model'));
  jest.mocked(ImagePicker.launchImageLibraryAsync).mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/shirt.jpg' }],
  } as ImagePicker.ImagePickerResult);
  jest.spyOn(Image, 'getSize').mockImplementation(async () => ({ width: 800, height: 1200 }));
  buttons = [];
  jest.spyOn(Alert, 'alert').mockImplementation((_, __, shown) => {
    buttons = shown ?? [];
  });
});

afterEach(resetApp);

it('keeps the current photo to its own frame so the fields stay in reach', async () => {
  await openItem();

  const style = StyleSheet.flatten(screen.getByLabelText('Current photo').props.style);

  expect(style).toMatchObject({ width: '50%', aspectRatio: 3 / 4 });
  expect(style.height).toBeUndefined();
});

describe('editing clothes', () => {
  it('shows the saved item and its photo through the phone address of Supabase', async () => {
    await openItem();

    expect(screen.getByLabelText('Current photo').props.source.uri).toBe(
      'http://10.0.2.2:54321/storage/v1/object/sign/photos/user/old.jpg?token=t',
    );
    expect(screen.getByRole('radio', { name: 'Navy' })).toBeChecked();
    await press('Optional details');
    expect(screen.getByLabelText('Price').props.value).toBe('19.99');
    expect(await screen.findByText('Amounts are in EUR.')).toBeTruthy();
  });

  it('saves changes without replacing the photo or saved choices', async () => {
    await openItem();

    await fireEvent.press(screen.getByRole('radio', { name: 'Outer layer' }));
    await press('Optional details');
    await type('Brand', '');
    await press('Save changes');

    expect(changes().map(({ body }) => body)).toEqual([
      {
        category: 'outer',
        color: 'navy',
        warmth: 'light',
        occasions: ['work'],
        brand: null,
        price: 19.99,
        purchaseDate: '2026-02-28',
        notes: 'Dry clean',
      },
    ]);
    expect(uploads).toHaveLength(0);
    expect(await screen.findByLabelText('Category: Outer layer')).toBeTruthy();
    await act(async () => router.back());
    expect(await screen.findByRole('button', { name: 'Outer layer, Navy' })).toBeTruthy();
  });

  it('replaces the photo', async () => {
    await openItem();

    await press('Choose photo');
    await screen.findByLabelText('Original photo');
    await press('Save changes');
    await act(async () => uploads[0]!.succeed());

    expect(changes()[0]!.body).toMatchObject({
      color: 'navy',
      originalPhotoPath: 'user/new',
      cutoutPhotoPath: null,
    });
  });

  it('locks the fields while a save is running', async () => {
    await openItem();
    await press('Optional details');
    await press('Choose photo');
    await screen.findByLabelText('Original photo');
    await press('Save changes');

    await fireEvent.press(screen.getByRole('radio', { name: 'Shoes' }));
    await type('Notes', 'Late');

    expect(screen.getByRole('radio', { name: 'Top' })).toBeChecked();
    expect(screen.getByLabelText('Notes').props.value).toBe('Dry clean');
    await act(async () => uploads[0]!.succeed());
    expect(changes()[0]!.body).toMatchObject({ category: 'top', notes: 'Dry clean' });
  });

  it('keeps the edits when saving fails', async () => {
    await openItem();
    await press('Optional details');
    await type('Notes', 'Wash cold');
    server.on(itemPath, () => 'offline');

    await press('Save changes');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Check your connection/);
    expect(screen.getByLabelText('Notes').props.value).toBe('Wash cold');
  });

  it('deletes only after confirmation', async () => {
    await openItem();

    await press('Delete item');
    await answer('Cancel');
    expect(deletions()).toHaveLength(0);
    await press('Delete item');
    await answer('Delete');

    expect(deletions()).toHaveLength(1);
    expect(await screen.findByRole('header', { name: 'Your closet is empty' })).toBeTruthy();
  });

  it('stays on the item when deleting fails', async () => {
    await openItem();
    server.on(itemPath, () => failure(500, 'internal_error'));

    await press('Delete item');
    await answer('Delete');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not delete/);
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeTruthy();
  });

  it('leaves the next screen alone when a slow delete finishes after leaving', async () => {
    const otherId = '6f6f5a3e-0000-4000-8000-0000000000b2';
    const other = item({ id: otherId, category: 'shoes', brand: null });
    stored = [item(), other];
    server.on(`/v1/items/${otherId}`, () => ok(other));
    await openItem();
    const finishDeletion = holdDeletion();
    await press('Delete item');
    await answer('Delete');
    await act(async () => router.dismissTo('/closet'));
    await openForEditing('Shoes, Navy');
    await press('Optional details');
    await type('Notes', 'Typed on other item');

    await finishDeletion();

    expect(deletions()).toHaveLength(1);
    expect(screen).toHavePathname(`/items/${otherId}/edit`);
    expect(screen.getByLabelText('Notes').props.value).toBe('Typed on other item');
  });

  it('does not allow saving while a delete is running', async () => {
    await openItem();
    const finishDeletion = holdDeletion();
    await press('Delete item');
    await answer('Delete');

    expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    await press('Save changes');
    await finishDeletion();

    expect(changes()).toHaveLength(0);
    expect(screen).toHavePathname('/closet');
  });

  it('offers a retry when an item that was never loaded cannot be fetched', async () => {
    server.on(itemPath, () => 'offline');
    await startApp();
    await signIn();
    await act(async () => router.push(`/items/${itemId}/edit`));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load/);
    server.on(itemPath, () => ok(item()));

    await press('Try again');

    expect(await screen.findByRole('button', { name: 'Save changes' })).toBeTruthy();
  });
});
