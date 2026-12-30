import { removeBackground } from '@six33/react-native-bg-removal';
import * as ImagePicker from 'expo-image-picker';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Image } from 'react-native';
import { press, resetApp, signIn, startApp, type } from '../testing/app';
import { item } from '../testing/items';
import { created, failure, fakeServer, ok } from '../testing/server';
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

const library = jest.mocked(removeBackground);
const gallery = jest.mocked(ImagePicker.launchImageLibraryAsync);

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

const radio = (name: string) => screen.getByRole('radio', { name });
const checkbox = (name: string) => screen.getByRole('checkbox', { name });
const choose = (name: string) => fireEvent.press(radio(name));
const toggle = (name: string) => fireEvent.press(checkbox(name));

const choosePhoto = async () => {
  await press('Choose photo');
  await screen.findByText('Suggested from the photo');
};

const finishUploads = async (count: number) => {
  for (let index = 0; index < count; index += 1) {
    await act(async () => {});
    await act(async () => uploads[uploads.length - 1]!.succeed());
  }
};

const posted = () => server.requestsTo('/v1/items').filter(({ method }) => method === 'POST');

beforeEach(() => {
  uploads = fakeUploads();
  library.mockReset().mockResolvedValue('file:///files/cutout.png');
  gallery.mockReset().mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///cache/shirt.jpg' }],
  } as ImagePicker.ImagePickerResult);
  jest.spyOn(Image, 'getSize').mockImplementation(async () => ({ width: 800, height: 1200 }));
});

afterEach(resetApp);

describe('adding clothes', () => {
  it('saves with only a photo, category, colour, warmth and occasion', async () => {
    await openScreen();
    await choosePhoto();
    await choose('Top');

    await press('Save');
    await finishUploads(2);

    expect(posted().map(({ body }) => body)).toEqual([
      {
        category: 'top',
        color: 'green',
        warmth: 'light',
        occasions: ['work', 'casual'],
        originalPhotoPath: 'user/1',
        cutoutPhotoPath: 'user/2',
        brand: null,
        price: null,
        purchaseDate: null,
        notes: null,
        requestId: expect.any(String),
      },
    ]);
    expect(await screen.findByRole('header', { name: 'Your closet is empty' })).toBeTruthy();
  });

  it('says what is missing and saves nothing', async () => {
    await openScreen();

    await press('Save');

    expect(screen.getByText('Add a photo.')).toBeTruthy();
    expect(screen.getByText('Choose a category.')).toBeTruthy();
    expect(screen.getByText('Choose a colour.')).toBeTruthy();
    expect(screen.getByText('Choose a warmth.')).toBeTruthy();
    expect(screen.getByText('Choose at least one occasion.')).toBeTruthy();
    expect(posted()).toHaveLength(0);
    expect(uploads).toHaveLength(0);
  });

  it('suggests the colour from the cutout, or the original when that is chosen', async () => {
    await openScreen();
    await choosePhoto();
    expect(radio('Green')).toBeChecked();

    await fireEvent.press(screen.getByRole('radio', { name: /Original photo/ }));

    expect(await screen.findByText('Suggested from the photo')).toBeTruthy();
    expect(radio('Red')).toBeChecked();
  });

  it('suggests the colour from the original when there is no cutout', async () => {
    library.mockRejectedValue(new Error('model not downloaded'));
    await openScreen();

    await choosePhoto();

    expect(radio('Red')).toBeChecked();
  });

  it('keeps the colour the user chose', async () => {
    await openScreen();
    await choose('Black');

    await press('Choose photo');
    await screen.findByLabelText('Cutout');
    await act(async () => {});

    expect(radio('Black')).toBeChecked();
    expect(screen.queryByText('Suggested from the photo')).toBeNull();
  });

  it('prefills warmth and occasions from the category, and lets them be changed', async () => {
    await openScreen();

    await choose('Outer layer');
    expect(radio('Warm')).toBeChecked();
    await choose('One-piece');
    expect(radio('Light')).toBeChecked();
    expect(checkbox('Formal')).toBeChecked();

    await choose('Medium');
    await toggle('Formal');
    await toggle('Sport');
    await choose('Shoes');

    expect(radio('Medium')).toBeChecked();
    expect(checkbox('Formal')).not.toBeChecked();
    expect(checkbox('Sport')).toBeChecked();
    expect(checkbox('Casual')).toBeChecked();
  });

  it('keeps brand, price, purchase date and notes under optional details', async () => {
    await openScreen();
    await choosePhoto();
    await choose('Top');
    expect(screen.queryByLabelText('Brand')).toBeNull();

    await press('Optional details');
    await type('Brand', 'Acme');
    await type('Price', '19,90');
    await type('Purchase date (YYYY-MM-DD)', '2026-02-28');
    await type('Notes', 'Dry clean');
    await press('Save');
    await finishUploads(2);

    expect(posted()[0]!.body).toMatchObject({
      brand: 'Acme',
      price: 19.9,
      purchaseDate: '2026-02-28',
      notes: 'Dry clean',
    });
  });

  it('rejects a price or date it cannot read', async () => {
    await openScreen();
    await press('Optional details');
    await type('Price', 'cheap');
    await type('Purchase date (YYYY-MM-DD)', '2026-02-30');
    await press('Optional details');

    await press('Save');

    expect(screen.getByText(/Enter the price as a number/)).toBeTruthy();
    expect(screen.getByText(/Enter a real date/)).toBeTruthy();
    expect(screen.getByLabelText('Price').props.value).toBe('cheap');
  });

  it('clears the form for the next item after "Save and add another"', async () => {
    await openScreen();
    await choosePhoto();
    await choose('Top');
    await press('Save and add another');
    await finishUploads(2);

    expect(await screen.findByText('Saved. Add the next item.')).toBeTruthy();
    expect(screen.queryByLabelText('Original photo')).toBeNull();
    expect(radio('Top')).not.toBeChecked();
    expect(radio('Green')).not.toBeChecked();

    await choosePhoto();
    await choose('Bottom');
    await press('Save and add another');
    await finishUploads(2);

    expect(posted().map(({ body }) => body.category)).toEqual(['top', 'bottom']);
    const [first, second] = posted().map(({ body }) => body.requestId);
    expect(second).not.toBe(first);
  });

  it.each([
    ['there is no connection', () => 'offline' as const, /Check your connection/],
    ['the server fails', () => failure(500, 'internal_error'), /Something went wrong/],
  ])('keeps everything entered when %s', async (_, reply, message) => {
    await openScreen();
    await choosePhoto();
    await choose('Top');
    await toggle('Sport');
    await press('Optional details');
    await type('Brand', 'Acme');
    server.on('/v1/items', reply);

    await press('Save');
    await finishUploads(2);

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Original photo')).toBeTruthy();
    expect(radio('Top')).toBeChecked();
    expect(radio('Top')).not.toBeDisabled();
    expect(checkbox('Sport')).toBeChecked();
    expect(screen.getByLabelText('Brand').props.value).toBe('Acme');
    expect(screen.getByLabelText('Brand').props.editable).not.toBe(false);

    server.on('/v1/items', () => created(item()));
    await press('Save and add another');

    expect(await screen.findByText('Saved. Add the next item.')).toBeTruthy();
    expect(uploads).toHaveLength(2);
  });

  it('sends the same request again when the reply to a save is lost', async () => {
    await openScreen();
    const saved = new Map<unknown, Record<string, unknown>>();
    let replyLost = true;
    server.on('/v1/items', ({ method, body }) => {
      if (method !== 'POST') return ok({ items: [], nextCursor: null });
      saved.set(body.requestId ?? saved.size, body);
      if (!replyLost) return created(item());
      replyLost = false;
      return 'offline';
    });
    await choosePhoto();
    await choose('Top');

    await press('Save');
    await finishUploads(2);
    expect(await screen.findByRole('alert')).toHaveTextContent(/Check your connection/);
    await choose('Black');
    await press('Save');

    expect(await screen.findByRole('header', { name: 'Your closet is empty' })).toBeTruthy();
    expect(posted()).toHaveLength(2);
    expect([...saved.values()]).toMatchObject([{ category: 'top', color: 'black' }]);
  });

  it('locks every field while a save is running', async () => {
    await openScreen();
    await choosePhoto();
    await choose('Top');
    await press('Optional details');
    await press('Save and add another');

    await choose('Shoes');
    await choose('Black');
    await choose('Warm');
    await toggle('Sport');
    await type('Brand', 'Late');
    await type('Price', '5');
    await type('Purchase date (YYYY-MM-DD)', '2026-01-01');
    await type('Notes', 'Late');

    expect(radio('Top')).toBeChecked();
    expect(radio('Top')).toBeDisabled();
    expect(radio('Green')).toBeChecked();
    expect(radio('Light')).toBeChecked();
    expect(checkbox('Sport')).not.toBeChecked();
    expect(checkbox('Sport')).toBeDisabled();
    for (const label of ['Brand', 'Price', 'Purchase date (YYYY-MM-DD)', 'Notes']) {
      expect(screen.getByLabelText(label).props.value).toBe('');
      expect(screen.getByLabelText(label).props.editable).toBe(false);
    }
    await finishUploads(2);
    expect(await screen.findByText('Saved. Add the next item.')).toBeTruthy();
    expect(radio('Top')).not.toBeDisabled();
  });

  it('uploads the photo again when the server no longer has it', async () => {
    await openScreen();
    await choosePhoto();
    await choose('Top');
    server.on('/v1/items', () => ({
      status: 400,
      body: {
        error: {
          code: 'validation_failed',
          message: 'The request is invalid.',
          fields: { originalPhotoPath: 'Photo not found' },
        },
      },
    }));
    await press('Save');
    await finishUploads(2);
    await screen.findByRole('alert');

    await press('Save');
    await finishUploads(2);

    expect(uploads).toHaveLength(4);
  });
});
