import { removeBackground } from '@six33/react-native-bg-removal';
import { Image } from 'react-native';
import { createCutout, cutoutTimeoutMs } from '../cutout/createCutout';

jest.mock('@six33/react-native-bg-removal', () => ({ removeBackground: jest.fn() }));

const library = jest.mocked(removeBackground);
const photo = 'file:///cache/shirt.jpg';
const size = jest.fn<Promise<{ width: number; height: number }>, [string]>();

beforeEach(() => {
  size.mockReset().mockResolvedValue({ width: 800, height: 1200 });
  jest.spyOn(Image, 'getSize').mockImplementation(size);
});

afterEach(() => {
  jest.useRealTimers();
  library.mockReset();
});

describe('createCutout', () => {
  it('returns the cutout made by the library', async () => {
    library.mockResolvedValue('file:///files/shirt.png');

    await expect(createCutout(photo)).resolves.toEqual({
      status: 'cutout',
      uri: 'file:///files/shirt.png',
    });
    expect(library).toHaveBeenCalledWith(photo);
  });

  it('is unavailable when the library fails, such as before the model is downloaded', async () => {
    library.mockRejectedValue(new Error('Waiting for the subject segmentation module'));

    await expect(createCutout(photo)).resolves.toEqual({ status: 'unavailable' });
  });

  it('is unavailable when the library hands back the original photo', async () => {
    library.mockResolvedValue(photo);

    await expect(createCutout(photo)).resolves.toEqual({ status: 'unavailable' });
  });

  it('is unavailable when the library returns a blank image because nothing was detected', async () => {
    library.mockResolvedValue('file:///files/shirt.png');
    size.mockResolvedValue({ width: 1, height: 1 });

    await expect(createCutout(photo)).resolves.toEqual({ status: 'unavailable' });
    expect(size).toHaveBeenCalledWith('file:///files/shirt.png');
  });

  it('is unavailable when the cutout cannot be read', async () => {
    library.mockResolvedValue('file:///files/shirt.png');
    size.mockRejectedValue(new Error('cannot decode'));

    await expect(createCutout(photo)).resolves.toEqual({ status: 'unavailable' });
  });

  it('is unavailable when the library never answers', async () => {
    jest.useFakeTimers();
    library.mockReturnValue(new Promise(() => {}));
    const result = createCutout(photo);

    await jest.advanceTimersByTimeAsync(cutoutTimeoutMs);

    await expect(result).resolves.toEqual({ status: 'unavailable' });
  });
});
