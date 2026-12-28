import { createCutout } from '../cutout/createCutout';

jest.mock('@six33/react-native-bg-removal', () => {
  throw new Error('BackgroundRemover is not linked');
});

it('is unavailable when the native library is missing from the build', async () => {
  await expect(createCutout('file:///cache/shirt.jpg')).resolves.toEqual({
    status: 'unavailable',
  });
});
