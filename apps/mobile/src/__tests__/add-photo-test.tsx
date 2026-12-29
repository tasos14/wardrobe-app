import { removeBackground } from '@six33/react-native-bg-removal';
import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Image, Linking } from 'react-native';
import { press, resetApp, signIn, startApp } from '../testing/app';
import { item } from '../testing/items';
import { created, fakeServer, ok } from '../testing/server';
import { fakeUploads, type FakeUpload } from '../testing/uploads';

jest.mock('@six33/react-native-bg-removal', () => ({ removeBackground: jest.fn() }));

jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: {
    manipulate: (uri: string) => ({
      renderAsync: async () => ({
        saveAsync: async ({ format }: { format: string }) => ({
          uri: `${uri.replace(/\.\w+$/, '')}-small.${format}`,
        }),
      }),
    }),
  },
  SaveFormat: { JPEG: 'jpeg', WEBP: 'webp' },
}));

const library = jest.mocked(removeBackground);
const camera = jest.mocked(ImagePicker.launchCameraAsync);
const gallery = jest.mocked(ImagePicker.launchImageLibraryAsync);
const permission = jest.mocked(ImagePicker.requestCameraPermissionsAsync);

const picked = (uri: string) =>
  ({ canceled: false, assets: [{ uri }] }) as ImagePicker.ImagePickerResult;

let server: ReturnType<typeof fakeServer>;
let uploads: FakeUpload[];

const openScreen = async () => {
  server = fakeServer();
  let links = 0;
  server.on('/v1/uploads', () => {
    links += 1;
    return ok({
      path: `user/${links}`,
      url: `http://127.0.0.1:54321/storage/v1/object/upload/sign/photos/user/${links}?token=t`,
      expiresAt: '2026-12-29T12:00:00.000Z',
    });
  });
  server.on('/v1/items', ({ method }) =>
    method === 'POST' ? created(item()) : ok({ items: [], nextCursor: null }),
  );
  await startApp();
  await signIn();
  await fireEvent.press(screen.getByRole('button', { name: /^Closet, tab/ }));
  await screen.findByRole('button', { name: 'Add item' });
  await press('Add item');
};

const save = async () => {
  await fireEvent.press(screen.getByRole('radio', { name: 'Top' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Navy' }));
  await press('Save and add another');
};

const saved = () => screen.findByText('Saved. Add the next item.');

const lastUpload = async (count: number) => {
  await act(async () => {});
  expect(uploads).toHaveLength(count);
  return uploads[count - 1]!;
};

const finish = (upload: FakeUpload) => act(async () => upload.succeed());

const shownUri = (label: string) => screen.getByLabelText(label).props.source.uri;

const contentTypes = () => server.requestsTo('/v1/uploads').map(({ body }) => body.contentType);

const choice = (name: RegExp) => screen.getByRole('radio', { name });

beforeEach(() => {
  uploads = fakeUploads();
  library.mockReset().mockResolvedValue('file:///files/cutout.png');
  camera.mockReset().mockResolvedValue(picked('file:///cache/taken.jpg'));
  gallery.mockReset().mockResolvedValue(picked('file:///cache/shirt.jpg'));
  permission.mockReset().mockResolvedValue({ granted: true } as never);
  jest.spyOn(Image, 'getSize').mockImplementation(async () => ({ width: 800, height: 1200 }));
});

afterEach(resetApp);

describe('adding a photo', () => {
  it('previews the resized original beside the cutout, with the cutout chosen', async () => {
    await openScreen();

    await press('Choose photo');

    expect(await screen.findByLabelText('Cutout')).toBeTruthy();
    expect(shownUri('Original photo')).toBe('file:///cache/shirt-small.jpeg');
    expect(shownUri('Cutout')).toBe('file:///files/cutout-small.webp');
    expect(library).toHaveBeenCalledWith('file:///cache/shirt-small.jpeg');
    expect(choice(/Cutout/)).toBeChecked();
    expect(choice(/Original photo/)).not.toBeChecked();
  });

  it('takes a photo with the camera', async () => {
    await openScreen();

    await press('Take photo');

    expect(await screen.findByLabelText('Original photo')).toBeTruthy();
    expect(shownUri('Original photo')).toBe('file:///cache/taken-small.jpeg');
  });

  it('explains a denied camera permission and offers the settings', async () => {
    permission.mockResolvedValue({ granted: false } as never);
    const settings = jest.spyOn(Linking, 'openSettings').mockResolvedValue();
    await openScreen();

    await press('Take photo');
    expect(await screen.findByRole('alert')).toHaveTextContent(/Camera access is off/);
    await press('Open settings');

    expect(settings).toHaveBeenCalled();
    expect(camera).not.toHaveBeenCalled();
    await press('Choose photo');
    expect(await screen.findByLabelText('Original photo')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports a camera or gallery that cannot open', async () => {
    gallery.mockRejectedValue(new Error('no activity'));
    await openScreen();

    await press('Choose photo');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not open/);
  });

  it('uploads the original and the chosen cutout, showing progress', async () => {
    await openScreen();
    await press('Choose photo');
    await screen.findByLabelText('Cutout');

    await save();
    const original = await lastUpload(1);
    expect(original.method).toBe('PUT');
    expect(original.url).toBe(
      'http://10.0.2.2:54321/storage/v1/object/upload/sign/photos/user/1?token=t',
    );
    await act(async () => original.progress(0.5));
    expect(screen.getByRole('progressbar').props.accessibilityValue).toMatchObject({ now: 25 });
    expect(screen.getByText('Uploading… 25%')).toBeTruthy();
    await finish(original);
    await finish(await lastUpload(2));

    expect(await saved()).toBeTruthy();
    expect(contentTypes()).toEqual(['image/jpeg', 'image/webp']);
  });

  it('uploads only the original when the user chooses it', async () => {
    await openScreen();
    await press('Choose photo');
    await screen.findByLabelText('Cutout');

    await fireEvent.press(choice(/Original photo/));
    await save();
    await finish(await lastUpload(1));

    expect(await saved()).toBeTruthy();
    expect(contentTypes()).toEqual(['image/jpeg']);
  });

  it('falls back to the original when there is no cutout, and can try again', async () => {
    library.mockRejectedValueOnce(new Error('model not downloaded'));
    await openScreen();
    await press('Choose photo');
    expect(await screen.findByText(/No cutout this time/)).toBeTruthy();
    expect(choice(/Original photo/)).toBeChecked();

    await press('Try the cutout again');
    expect(await screen.findByLabelText('Cutout')).toBeTruthy();
  });

  it('does not make the user wait for the cutout', async () => {
    library.mockReturnValue(new Promise(() => {}));
    await openScreen();
    await press('Choose photo');
    expect(await screen.findByText('Removing background…')).toBeTruthy();

    await save();
    await finish(await lastUpload(1));

    expect(await saved()).toBeTruthy();
    expect(contentTypes()).toEqual(['image/jpeg']);
  });

  it('retries a failed upload without sending the finished file again', async () => {
    await openScreen();
    await press('Choose photo');
    await screen.findByLabelText('Cutout');
    await save();
    await finish(await lastUpload(1));
    const failed = await lastUpload(2);

    await act(async () => failed.drop());
    expect(await screen.findByRole('alert')).toHaveTextContent(/upload did not finish/);
    await press('Save and add another');
    await finish(await lastUpload(3));

    expect(await saved()).toBeTruthy();
    expect(contentTypes()).toEqual(['image/jpeg', 'image/webp', 'image/webp']);
  });

  it('keeps the photo when storage refuses it or the API cannot be reached', async () => {
    await openScreen();
    await press('Choose photo');
    await screen.findByLabelText('Cutout');
    await save();
    const refused = await lastUpload(1);
    await act(async () => refused.reject(400));
    expect(await screen.findByRole('alert')).toHaveTextContent(/upload did not finish/);

    server.on('/v1/uploads', () => 'offline');
    await press('Save and add another');

    expect(await screen.findByRole('alert')).toHaveTextContent(/upload did not finish/);
    expect(screen.getByLabelText('Original photo')).toBeTruthy();
    expect(uploads).toHaveLength(1);
  });

  it('keeps the preview when choosing another photo is cancelled', async () => {
    await openScreen();
    await press('Choose photo');
    await screen.findByLabelText('Cutout');
    gallery.mockResolvedValue({ canceled: true, assets: null });

    await press('Choose photo');

    expect(shownUri('Original photo')).toBe('file:///cache/shirt-small.jpeg');
  });

  it('starts over for another photo', async () => {
    await openScreen();
    await press('Choose photo');
    await screen.findByLabelText('Cutout');
    await fireEvent.press(choice(/Original photo/));
    await save();
    await finish(await lastUpload(1));
    await saved();

    expect(screen.queryByLabelText('Original photo')).toBeNull();
    expect(screen.getByRole('button', { name: 'Take photo' })).toBeTruthy();
  });
});
