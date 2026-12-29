import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { longSidePixels, preparePhoto } from '../photos/preparePhoto';

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg', WEBP: 'webp' },
}));

const manipulate = jest.mocked(ImageManipulator.manipulate);
const saveAsync = jest.fn().mockResolvedValue({ uri: 'file:///cache/prepared.jpg' });

beforeEach(() => {
  manipulate.mockReturnValue({ renderAsync: async () => ({ saveAsync }) } as never);
});

describe('preparePhoto', () => {
  it('fits the photo in 1600px and saves it compressed', async () => {
    await expect(preparePhoto('file:///cache/taken.jpg', 'jpeg')).resolves.toBe(
      'file:///cache/prepared.jpg',
    );

    expect(longSidePixels).toBe(1600);
    expect(manipulate).toHaveBeenCalledWith('file:///cache/taken.jpg', {
      maxWidth: 1600,
      maxHeight: 1600,
    });
    expect(saveAsync).toHaveBeenCalledWith({ format: SaveFormat.JPEG, compress: 0.8 });
  });

  it('keeps transparency by saving a cutout as WebP', async () => {
    await preparePhoto('file:///files/cutout.png', 'webp');

    expect(saveAsync).toHaveBeenCalledWith({ format: SaveFormat.WEBP, compress: 0.8 });
  });
});
