import { act, fireEvent, screen } from 'expo-router/testing-library';
import { openCloset, press, resetApp, type, wait } from '../testing/app';
import { queryClient } from '../queryClient';
import { item } from '../testing/items';
import { fakeServer, ok } from '../testing/server';

const numbered = (from: number, count: number) =>
  Array.from({ length: count }, (_, index) =>
    item({
      id: `6f6f5a3e-0000-4000-8000-${String(from + index).padStart(12, '0')}`,
      brand: `Brand ${from + index}`,
    }),
  );

let server: ReturnType<typeof fakeServer>;

const pageOf = (total: number, cursor?: string) => {
  const from = Number(cursor ?? 0);
  const count = Math.min(30, total - from);
  return ok({
    items: numbered(from, count),
    nextCursor: from + count < total ? String(from + count) : null,
  });
};

const serve = (total: number) => server.on('/v1/items', ({ query }) => pageOf(total, query.cursor));

const holdRefresh = (total: number) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  server.on('/v1/items', ({ query }) =>
    query.cursor ? pageOf(total, query.cursor) : held.then(() => pageOf(total)),
  );
  return () => act(async () => release());
};

const viewport = { width: 390, height: 600 };

const contentHeight = 1300;

const scrollDownTo = async (offset: number) => {
  const list = screen.getByLabelText('Your clothes');
  await fireEvent(list, 'layout', { nativeEvent: { layout: { x: 0, y: 0, ...viewport } } });
  await fireEvent(list, 'contentSizeChange', viewport.width, contentHeight);
  await fireEvent.scroll(list, {
    nativeEvent: {
      contentOffset: { x: 0, y: offset },
      contentSize: { width: viewport.width, height: contentHeight },
      layoutMeasurement: viewport,
    },
  });
  await wait(100);
};

const scrollToBottom = () => scrollDownTo(contentHeight - viewport.height);

const queries = () => server.requestsTo('/v1/items').map(({ query }) => query);

const scrollToEnd = () => fireEvent(screen.getByLabelText('Your clothes'), 'endReached');

const tiles = () => screen.queryAllByRole('button', { name: /^Top, Navy, Brand/ });

const filterBy = async (name: string) => fireEvent.press(screen.getByRole('radio', { name }));

beforeEach(() => {
  server = fakeServer();
});

afterEach(resetApp);

describe('the closet grid', () => {
  it('asks a new user to add their first item', async () => {
    await openCloset();

    expect(await screen.findByRole('header', { name: 'Your closet is empty' })).toBeTruthy();
    expect(screen.getByText(/Add your first item/)).toBeTruthy();
    await press('Add item');
    expect(screen).toHavePathname('/add-item');
  });

  it('shows photos that are cached under their storage path', async () => {
    server.on('/v1/items', () => ok({ items: [item()], nextCursor: null }));

    await openCloset();

    expect((await screen.findByTestId('photo')).props).toMatchObject({
      cachePolicy: 'memory-disk',
      source: {
        cacheKey: 'user/old.jpg',
        uri: 'http://10.0.2.2:54321/storage/v1/object/sign/photos/user/old.jpg?token=t',
      },
    });
  });

  it('loads the next page on reaching the end, until there are no more', async () => {
    serve(40);
    await openCloset();
    await screen.findByRole('button', { name: 'Top, Navy, Brand 0' });

    await scrollToEnd();
    await scrollToEnd();

    expect(queries()).toEqual([{}, { cursor: '30' }]);
  });

  it('loads the next page after a refresh that was running when the end was reached', async () => {
    serve(90);
    await openCloset();
    await screen.findByRole('button', { name: 'Top, Navy, Brand 0' });
    const finishRefresh = holdRefresh(90);
    await act(async () => void queryClient.invalidateQueries({ queryKey: ['items', 'list'] }));
    await wait(100);

    await scrollToBottom();

    expect(queries()).toEqual([{}, {}]);
    await finishRefresh();
    await wait(100);

    expect(queries()).toEqual([{}, {}, { cursor: '30' }]);
  });

  it('mounts only part of a closet of 300 items', async () => {
    server.on('/v1/items', () => ok({ items: numbered(0, 300), nextCursor: null }));

    await openCloset();
    await screen.findByRole('button', { name: 'Top, Navy, Brand 0' });

    expect(tiles().length).toBeLessThan(60);
  });

  it('keeps what is shown when the next page fails, and can try again', async () => {
    serve(40);
    await openCloset();
    await screen.findByRole('button', { name: 'Top, Navy, Brand 0' });
    server.on('/v1/items', () => 'offline');

    await scrollToEnd();

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load more/);
    expect(screen.getByRole('button', { name: 'Top, Navy, Brand 0' })).toBeTruthy();
    serve(40);
    await press('Try again');
    await wait(100);

    expect(screen.queryByRole('alert')).toBeNull();
    expect(queries().at(-1)).toEqual({ cursor: '30' });
  });
});

describe('searching and filtering', () => {
  beforeEach(() => {
    server.on('/v1/items', ({ query }) =>
      ok({ items: query.color === 'red' ? [] : [item()], nextCursor: null }),
    );
  });

  const openFilled = async () => {
    await openCloset();
    await screen.findByRole('button', { name: 'Top, Navy, Acme' });
  };

  it('searches once typing pauses', async () => {
    await openFilled();

    await type('Search brand or notes', 'ac');
    await type('Search brand or notes', ' acme ');
    await wait(500);

    expect(queries()).toEqual([{}, { q: 'acme' }]);
  });

  it('combines search with every filter and shows what is active', async () => {
    await openFilled();
    await type('Search brand or notes', 'acme');

    await press('Filters');
    await filterBy('Top');
    await filterBy('Navy');
    await filterBy('Light');
    await filterBy('Work');
    await wait(500);

    expect(queries().at(-1)).toEqual({
      q: 'acme',
      category: 'top',
      color: 'navy',
      warmth: 'light',
      occasion: 'work',
    });
    expect(
      screen.getByText(
        'Showing: “acme”, Category: Top, Colour: Navy, Warmth: Light, Occasion: Work',
      ),
    ).toBeTruthy();
  });

  it('removes a filter that is chosen again', async () => {
    await openFilled();
    await press('Filters');
    await filterBy('Top');

    await filterBy('Top');

    expect(screen.queryByText(/^Showing:/)).toBeNull();
  });

  it('clears the search and all filters in one tap', async () => {
    await openFilled();
    await type('Search brand or notes', 'acme');
    await press('Filters');
    await filterBy('Red');
    await wait(500);
    expect(await screen.findByText('No clothes match.')).toBeTruthy();
    expect(screen.queryByRole('header', { name: 'Your closet is empty' })).toBeNull();

    await press('Clear all');
    await act(async () => {});

    expect(screen.getByLabelText('Search brand or notes').props.value).toBe('');
    expect(screen.queryByText(/^Showing:/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Top, Navy, Acme' })).toBeTruthy();
  });

  it('keeps the filters and offers a retry when filtering fails', async () => {
    await openFilled();
    server.on('/v1/items', () => 'offline');
    await press('Filters');

    await filterBy('Bottom');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Could not load/);
    expect(screen.getByRole('button', { name: 'Clear all' })).toBeTruthy();
  });
});
