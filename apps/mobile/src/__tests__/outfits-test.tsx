import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Alert } from 'react-native';
import { openTab, press, resetApp, signIn, startApp, type, wait } from '../testing/app';
import { queryClient } from '../queryClient';
import {
  boots,
  closet,
  coat,
  dress,
  jeans,
  loafers,
  outfit,
  outfitId,
  parka,
  scarf,
  shirt,
} from '../testing/outfits';
import { created, fakeServer, ok } from '../testing/server';

let server: ReturnType<typeof fakeServer>;

beforeEach(() => {
  server = fakeServer();
  server.on('/v1/items', ({ query }) =>
    ok({ items: closet.filter((one) => one.category === query.category), nextCursor: null }),
  );
});

afterEach(resetApp);

const openOutfits = async () => {
  const app = await startApp();
  await signIn();
  await openTab('Outfits');
  return app;
};

const serve = (saved: ReturnType<typeof outfit>) => {
  server.on('/v1/outfits', ({ method }) =>
    method === 'POST' ? created(saved) : ok({ outfits: [saved], nextCursor: null }),
  );
  server.on(`/v1/outfits/${outfitId}`, ({ method }) =>
    method === 'DELETE' ? { status: 204, body: null } : ok(saved),
  );
};

const openBuilder = async () => {
  await openOutfits();
  await screen.findByText('No outfits yet');
  await press('New outfit');
  await screen.findByRole('button', { name: 'Save' });
};

const openSaved = async (saved = outfit()) => {
  serve(saved);
  await openOutfits();
  await fireEvent.press(await screen.findByRole('button', { name: /^Office/ }));
  await screen.findByRole('button', { name: 'Edit outfit' });
};

const tile = (brand: string) =>
  screen.findByRole('button', {
    name: new RegExp(`^(Top|Bottom|One-piece|Shoes|Outer layer|Accessory), Navy, ${brand}$`),
  });

const choose = async (slot: string, brand: string) => {
  await press(slot);
  await fireEvent.press(await tile(brand));
};

const saveButton = () => screen.getByRole('button', { name: 'Save' });

const writes = (path: string, method: string) =>
  server.requestsTo(path).filter((request) => request.method === method);

const chooseMode = (name: string) => fireEvent.press(screen.getByRole('radio', { name }));

const ids = (...pieces: { id: string }[]) => pieces.map(({ id }) => id);

describe('the outfit list', () => {
  it('offers a new user their first outfit', async () => {
    await openOutfits();

    expect(await screen.findByRole('header', { name: 'No outfits yet' })).toBeTruthy();
    await press('New outfit');

    expect(screen).toHavePathname('/outfits/new');
  });

  it('labels incomplete and unnamed outfits', async () => {
    serve(outfit({ name: null, incomplete: true }));

    await openOutfits();

    expect(
      await screen.findByRole('button', { name: /^Untitled outfit, Incomplete, Top/ }),
    ).toBeTruthy();
    expect(screen.getByText('Incomplete')).toBeTruthy();
  });

  it('offers a retry when outfits cannot be loaded', async () => {
    server.on('/v1/outfits', () => 'offline');
    await openOutfits();
    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load your outfits/);
    serve(outfit());

    await press('Try again');

    expect(await screen.findByRole('button', { name: /^Office/ })).toBeTruthy();
  });

  it('loads the next page on reaching the end', async () => {
    server.on('/v1/outfits', ({ query }) =>
      ok({ outfits: [outfit()], nextCursor: query.cursor ? null : 'next' }),
    );
    await openOutfits();
    await screen.findByRole('button', { name: /^Office/ });

    await fireEvent(screen.getByLabelText('Your outfits'), 'endReached');
    await wait(100);

    expect(server.requestsTo('/v1/outfits').map(({ query }) => query)).toEqual([
      {},
      { cursor: 'next' },
    ]);
  });

  it('keeps outfits viewable after a restart without a connection', async () => {
    serve(outfit());
    const app = await openOutfits();
    await screen.findByRole('button', { name: /^Office/ });
    await wait(2000);
    await app.unmount();
    queryClient.clear();
    server.on('/v1/outfits', () => 'offline');

    await startApp();
    await screen.findByText('No suggestions yet');
    await openTab('Outfits');

    expect(await screen.findByRole('button', { name: /^Office/ })).toBeTruthy();
    expect(await screen.findByText(/Showing saved outfits/)).toBeTruthy();
  });
});

describe('the outfit builder', () => {
  it('has a slot for every kind of piece', async () => {
    await openBuilder();

    for (const name of [
      'Choose top',
      'Choose bottom',
      'Choose shoes',
      'Add outer layer',
      'Add accessory',
    ])
      expect(screen.getByRole('button', { name })).toBeTruthy();
    await chooseMode('One-piece');

    expect(screen.getByRole('button', { name: 'Choose one-piece' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Choose top' })).toBeNull();
  });

  it.each([
    ['Choose top', 'top'],
    ['Choose bottom', 'bottom'],
    ['Choose shoes', 'shoes'],
    ['Add outer layer', 'outer'],
    ['Add accessory', 'accessory'],
  ])('opens the closet for "%s" filtered to %s', async (slot, category) => {
    await openBuilder();

    await press(slot);
    await wait(100);

    expect(server.requestsTo('/v1/items').at(-1)?.query).toEqual({ category });
    await press('Cancel');
    expect(screen.queryByRole('button', { name: 'Cancel' })).toBeNull();
  });

  it('opens the closet filtered to one-pieces', async () => {
    await openBuilder();
    await chooseMode('One-piece');

    await press('Choose one-piece');
    await wait(100);

    expect(server.requestsTo('/v1/items').at(-1)?.query).toEqual({ category: 'one_piece' });
  });

  it('keeps the category while searching and filtering the closet', async () => {
    await openBuilder();
    await press('Choose top');

    await press('Filters');
    expect(screen.queryByRole('radio', { name: 'Bottom' })).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Navy' }));
    await press('Clear all');
    await type('Search brand or notes', 'shi');
    await wait(500);

    expect(server.requestsTo('/v1/items').at(-1)?.query).toEqual({ category: 'top', q: 'shi' });
  });

  it('leads to adding an item when the category is empty', async () => {
    server.on('/v1/items', () => ok({ items: [], nextCursor: null }));
    await openBuilder();
    await press('Choose top');

    expect(await screen.findByText('You have nothing in this category yet.')).toBeTruthy();
    await press('Add item');

    expect(screen).toHavePathname('/add-item');
  });

  it('explains why saving is disabled until the outfit is valid', async () => {
    await openBuilder();
    expect(saveButton()).toBeDisabled();
    expect(screen.getByText(/Choose one top and one bottom/)).toBeTruthy();
    expect(screen.getByText('Choose exactly one pair of shoes.')).toBeTruthy();

    await choose('Choose top', 'Shirt');
    await choose('Choose bottom', 'Jeans');
    expect(saveButton()).toBeDisabled();
    expect(screen.queryByText(/Choose one top and one bottom/)).toBeNull();
    await choose('Choose shoes', 'Boots');

    expect(saveButton()).toBeEnabled();
    expect(screen.queryByText('Choose exactly one pair of shoes.')).toBeNull();
  });

  it('saves a named outfit with layers and accessories', async () => {
    await openBuilder();
    serve(outfit());
    await type('Name (optional)', ' Office ');
    await choose('Choose top', 'Shirt');
    await choose('Choose bottom', 'Jeans');
    await choose('Choose shoes', 'Loafers');
    await choose('Change shoes', 'Boots');
    await choose('Add outer layer', 'Coat');
    await choose('Add outer layer', 'Parka');
    await choose('Add outer layer', 'Coat');
    await choose('Add accessory', 'Scarf');
    await press('Remove Outer layer, Navy, Parka');

    await press('Save');
    await wait(100);

    expect(writes('/v1/outfits', 'POST')[0]?.body).toEqual({
      name: 'Office',
      itemIds: ids(shirt, jeans, boots, coat, scarf),
    });
    expect(screen).toHavePathname('/outfits');
  });

  it('keeps both choices when switching between separates and a one-piece', async () => {
    await openBuilder();
    serve(outfit());
    await choose('Choose top', 'Shirt');
    await choose('Choose bottom', 'Jeans');
    await choose('Choose shoes', 'Boots');

    await chooseMode('One-piece');
    expect(
      screen.getByText(/Not part of this outfit: Top, Navy, Shirt; Bottom, Navy, Jeans/),
    ).toBeTruthy();
    expect(saveButton()).toBeDisabled();
    await choose('Choose one-piece', 'Dress');
    await chooseMode('Top and bottom');

    expect(screen.getByRole('button', { name: 'Change top' })).toBeTruthy();
    expect(screen.getByText(/Not part of this outfit: One-piece, Navy, Dress/)).toBeTruthy();
    await chooseMode('One-piece');
    await press('Save');
    await wait(100);

    expect(writes('/v1/outfits', 'POST')[0]?.body).toEqual({
      name: null,
      itemIds: ids(boots, dress),
    });
  });

  it('keeps everything entered when saving fails', async () => {
    await openBuilder();
    await type('Name (optional)', 'Office');
    await choose('Choose top', 'Shirt');
    await choose('Choose bottom', 'Jeans');
    await choose('Choose shoes', 'Boots');
    server.on('/v1/outfits', () => 'offline');

    await press('Save');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Not saved. Check your connection/);
    expect(screen.getByLabelText('Name (optional)').props.value).toBe('Office');
    expect(screen.getByRole('button', { name: 'Change shoes' })).toBeTruthy();
    expect(saveButton()).toBeEnabled();
  });
});

describe('a saved outfit', () => {
  it('can be renamed and changed', async () => {
    await openSaved();
    await press('Edit outfit');
    await screen.findByRole('button', { name: 'Save' });

    await type('Name (optional)', 'Monday');
    await choose('Change shoes', 'Loafers');
    await press('Save');
    await wait(100);

    expect(writes(`/v1/outfits/${outfitId}`, 'PATCH')[0]?.body).toEqual({
      name: 'Monday',
      itemIds: ids(shirt, jeans, loafers),
    });
    expect(screen).toHavePathname(`/outfits/${outfitId}`);
  });

  it('can be duplicated', async () => {
    await openSaved();

    await press('Duplicate');
    await screen.findByRole('button', { name: 'Save' });
    expect(screen.getByLabelText('Name (optional)').props.value).toBe('Office (copy)');
    await press('Save');
    await wait(100);

    expect(writes('/v1/outfits', 'POST')[0]?.body).toEqual({
      name: 'Office (copy)',
      itemIds: ids(shirt, jeans, boots),
    });
    expect(writes(`/v1/outfits/${outfitId}`, 'PATCH')).toEqual([]);
    expect(screen).toHavePathname('/outfits');
  });

  it('is deleted only after confirming', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await openSaved();

    await press('Delete outfit');
    expect(writes(`/v1/outfits/${outfitId}`, 'DELETE')).toEqual([]);
    server.on('/v1/outfits', () => ok({ outfits: [], nextCursor: null }));
    await act(async () => alert.mock.calls[0]?.[2]?.[1]?.onPress?.());
    await wait(100);

    expect(writes(`/v1/outfits/${outfitId}`, 'DELETE')).toHaveLength(1);
    expect(screen).toHavePathname('/outfits');
    expect(screen.queryByRole('button', { name: /^Office/ })).toBeNull();
  });

  it('says when it could not be deleted', async () => {
    const alert = jest.spyOn(Alert, 'alert');
    await openSaved();
    server.on(`/v1/outfits/${outfitId}`, () => 'offline');

    await press('Delete outfit');
    await act(async () => alert.mock.calls[0]?.[2]?.[1]?.onPress?.());

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not delete the outfit/);
  });

  it('offers to replace a deleted piece', async () => {
    const gone = { ...boots, deletedAt: '2026-04-01T00:00:00.000Z' };
    await openSaved(outfit({ items: [shirt, jeans, gone], incomplete: true }));
    expect(screen.getByText('Incomplete')).toBeTruthy();
    expect(screen.getByText('Deleted from your closet')).toBeTruthy();

    await press('Replace Shoes, Navy, Boots');
    await fireEvent.press(await tile('Loafers'));
    expect(screen.queryByText('Deleted from your closet')).toBeNull();
    await press('Save');
    await wait(100);

    expect(writes(`/v1/outfits/${outfitId}`, 'PATCH')[0]?.body).toEqual({
      name: 'Office',
      itemIds: ids(shirt, jeans, loafers),
    });
  });

  it('replaces only the deleted layer', async () => {
    const gone = { ...coat, deletedAt: '2026-04-01T00:00:00.000Z' };
    await openSaved(outfit({ items: [shirt, jeans, boots, gone, { ...scarf }], incomplete: true }));

    await press('Replace Outer layer, Navy, Coat');
    await fireEvent.press(await tile('Parka'));
    await press('Save');
    await wait(100);

    expect(writes(`/v1/outfits/${outfitId}`, 'PATCH')[0]?.body).toMatchObject({
      itemIds: ids(shirt, jeans, boots, scarf, parka),
    });
  });

  it('cannot be saved while it holds a deleted piece', async () => {
    const gone = { ...boots, deletedAt: '2026-04-01T00:00:00.000Z' };
    await openSaved(outfit({ items: [shirt, jeans, gone], incomplete: true }));

    await press('Edit outfit');
    await screen.findByRole('button', { name: 'Save' });

    expect(saveButton()).toBeDisabled();
    expect(screen.getByText('Replace or remove the deleted pieces.')).toBeTruthy();
  });

  it('offers to add a piece that is no longer there', async () => {
    await openSaved(outfit({ items: [shirt, boots], incomplete: true }));

    await press('Add bottom');
    await fireEvent.press(await tile('Jeans'));

    expect(screen).toHavePathname(`/outfits/${outfitId}/edit`);
    expect(saveButton()).toBeEnabled();
  });

  it('opens a one-piece outfit on the one-piece choice', async () => {
    await openSaved(outfit({ items: [dress, boots] }));

    await press('Edit outfit');
    await screen.findByRole('button', { name: 'Save' });

    expect(screen.getByRole('radio', { name: 'One-piece' })).toBeChecked();
    expect(saveButton()).toBeEnabled();
  });
});
