import { removeBackground } from '@six33/react-native-bg-removal';
import * as ImagePicker from 'expo-image-picker';
import { screen } from 'expo-router/testing-library';
import { Image } from 'react-native';
import { press, resetApp, signIn, startApp } from '../testing/app';
import { fakeServer } from '../testing/server';

jest.mock('@six33/react-native-bg-removal', () => ({ removeBackground: jest.fn() }));

jest.mock('expo-image-picker', () => ({
  launchCameraAsync: jest.fn(),
  launchImageLibraryAsync: jest.fn(),
  requestCameraPermissionsAsync: jest.fn(),
}));

const library = jest.mocked(removeBackground);
const camera = jest.mocked(ImagePicker.launchCameraAsync);
const gallery = jest.mocked(ImagePicker.launchImageLibraryAsync);
const permission = jest.mocked(ImagePicker.requestCameraPermissionsAsync);

const size = jest.fn<Promise<{ width: number; height: number }>, [string]>();

const picked = (uri: string) =>
  ({ canceled: false, assets: [{ uri }] }) as ImagePicker.ImagePickerResult;

const answerPermission = (granted: boolean) =>
  permission.mockResolvedValue({ granted } as ImagePicker.CameraPermissionResponse);

const openTestScreen = async () => {
  fakeServer();
  await startApp();
  await signIn();
  await press('Settings');
  await press('Test background removal');
};

const shownUri = (label: string) => screen.getByLabelText(label).props.source.uri;

beforeEach(() => {
  library.mockReset().mockResolvedValue('file:///files/shirt.png');
  camera.mockReset().mockResolvedValue(picked('file:///cache/taken.jpg'));
  gallery.mockReset().mockResolvedValue(picked('file:///cache/shirt.jpg'));
  permission.mockReset();
  size.mockReset().mockResolvedValue({ width: 800, height: 1200 });
  jest.spyOn(Image, 'getSize').mockImplementation(size);
  answerPermission(true);
});

afterEach(resetApp);

describe('the background removal test screen', () => {
  it('shows a chosen photo beside its cutout with the processing time', async () => {
    await openTestScreen();

    await press('Choose photo');

    expect(await screen.findByLabelText('Cutout')).toBeTruthy();
    expect(shownUri('Original photo')).toBe('file:///cache/shirt.jpg');
    expect(shownUri('Cutout')).toBe('file:///files/shirt.png');
    expect(screen.getByText(/^Processing time: \d+ ms$/)).toBeTruthy();
  });

  it('takes a photo with the camera', async () => {
    await openTestScreen();

    await press('Take photo');

    expect(await screen.findByLabelText('Cutout')).toBeTruthy();
    expect(shownUri('Original photo')).toBe('file:///cache/taken.jpg');
  });

  it('keeps the original and offers a retry when no cutout is available', async () => {
    library.mockRejectedValueOnce(new Error('model not downloaded'));
    await openTestScreen();
    await press('Choose photo');
    expect(await screen.findByText('Cutout unavailable')).toBeTruthy();
    expect(shownUri('Original photo')).toBe('file:///cache/shirt.jpg');

    await press('Try again');

    expect(await screen.findByLabelText('Cutout')).toBeTruthy();
  });

  it('explains a denied camera permission', async () => {
    answerPermission(false);
    await openTestScreen();

    await press('Take photo');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Camera access is off/);
    expect(camera).not.toHaveBeenCalled();
  });

  it('reports a camera or gallery that cannot open', async () => {
    gallery.mockRejectedValue(new Error('no activity'));
    await openTestScreen();

    await press('Choose photo');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not open/);
  });

  it('does nothing when choosing a photo is cancelled', async () => {
    gallery.mockResolvedValue({ canceled: true, assets: null });
    await openTestScreen();

    await press('Choose photo');

    expect(screen.queryByLabelText('Original photo')).toBeNull();
    expect(library).not.toHaveBeenCalled();
  });
});
