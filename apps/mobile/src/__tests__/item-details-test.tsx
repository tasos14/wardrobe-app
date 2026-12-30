import { fireEvent, screen } from 'expo-router/testing-library';
import { openCloset, press, resetApp } from '../testing/app';
import { item, itemId } from '../testing/items';
import { fakeServer, ok } from '../testing/server';

afterEach(resetApp);

const openDetails = async (saved: ReturnType<typeof item>) => {
  const server = fakeServer();
  server.on('/v1/items', () => ok({ items: [saved], nextCursor: null }));
  server.on(`/v1/items/${itemId}`, () => ok(saved));
  await openCloset();
  await fireEvent.press(await screen.findByRole('button', { name: /^Top, Navy/ }));
  await screen.findByRole('button', { name: 'Edit item' });
};

const expectRows = (rows: string[]) => {
  for (const row of rows) expect(screen.getByLabelText(row)).toBeTruthy();
};

describe('item details', () => {
  it('shows every field, times worn and last worn', async () => {
    await openDetails(
      item({
        occasions: ['work', 'casual'],
        createdAt: '2026-03-01T12:00:00.000Z',
        timesWorn: 3,
        lastWorn: '2026-05-04',
      }),
    );

    expectRows([
      'Category: Top',
      'Colour: Navy',
      'Warmth: Light',
      'Occasions: Work, Casual',
      'Brand: Acme',
      'Price: 19.99 EUR',
      'Purchase date: 2026-02-28',
      'Notes: Dry clean',
      'Added: 2026-03-01',
      'Times worn: 3',
      'Last worn: 2026-05-04',
    ]);
    expect(screen.getByLabelText('Current photo')).toBeTruthy();
  });

  it('says which details are missing and that it was never worn', async () => {
    await openDetails(item({ brand: null, price: null, purchaseDate: null, notes: null }));

    expectRows([
      'Brand: Not set',
      'Price: Not set',
      'Purchase date: Not set',
      'Notes: Not set',
      'Times worn: 0',
      'Last worn: Never',
    ]);
  });

  it('opens editing', async () => {
    await openDetails(item());

    await press('Edit item');

    expect(screen).toHavePathname(`/items/${itemId}/edit`);
    expect(await screen.findByRole('button', { name: 'Save changes' })).toBeTruthy();
  });
});
