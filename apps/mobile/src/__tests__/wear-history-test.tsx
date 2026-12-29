import { router } from 'expo-router';
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { Alert, AppState } from 'react-native';
import type { WearLog } from '@wardrobe/shared';
import { openTab, press, resetApp, signIn, startApp, type, wait } from '../testing/app';
import { queryClient } from '../queryClient';
import { boots, closet, jeans, outfit, outfitId, shirt } from '../testing/outfits';
import { created, fakeServer, ok } from '../testing/server';

const logId = '3c2b0c9e-4a53-4f0e-9a43-6f6f0b7a2d33';
const logPath = `/v1/wear-logs/${logId}`;

const wearLog = (overrides: Partial<WearLog> = {}): WearLog => ({
  id: logId,
  wornOn: '2026-01-05',
  source: 'outfit',
  outfitId,
  items: [shirt, jeans, boots],
  createdAt: '2026-01-05T09:30:00.000Z',
  ...overrides,
});

let server: ReturnType<typeof fakeServer>;

beforeEach(() => {
  server = fakeServer();
  server.on('/v1/items', () => ok({ items: closet, nextCursor: null }));
});

afterEach(resetApp);

const serve = (...wearLogs: WearLog[]) => {
  server.on('/v1/wear-logs', ({ method }) =>
    method === 'POST' ? created(wearLog()) : ok({ wearLogs, nextCursor: null }),
  );
  server.on(logPath, ({ method }) =>
    method === 'DELETE' ? { status: 204, body: null } : ok(wearLog()),
  );
};

const serveOutfit = (saved = outfit()) => {
  server.on('/v1/outfits', () => ok({ outfits: [saved], nextCursor: null }));
  server.on(`/v1/outfits/${outfitId}`, () => ok(saved));
};

const writes = (path: string, method: string) =>
  server.requestsTo(path).filter((request) => request.method === method);

const openOutfits = async () => {
  await startApp();
  await signIn();
  await openTab('Outfits');
  await screen.findByRole('button', { name: /^Office/ });
};

const openHistory = async () => {
  const app = await startApp();
  await signIn();
  await press('History');
  return app;
};

const today = () => {
  const now = new Date();
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map((part) => String(part).padStart(2, '0'))
    .join('-');
};

const offset = () => 0 - new Date().getTimezoneOffset();

const saveButton = () => screen.getByRole('button', { name: 'Save' });

const pickShirt = async () => {
  await press('Add items');
  await fireEvent.press(await screen.findByRole('button', { name: 'Top, Navy, Shirt' }));
};

describe('wearing a saved outfit', () => {
  it('logs it for today in one tap from the list, and undoes it', async () => {
    serveOutfit();
    serve();
    await openOutfits();

    await press('Wear today: Office');

    expect(await screen.findByText('✓ Logged for today')).toBeTruthy();
    expect(writes('/v1/wear-logs', 'POST').map(({ body }) => body)).toEqual([
      { source: 'outfit', outfitId, wornOn: today(), utcOffsetMinutes: offset() },
    ]);
    await press('Undo: Office');
    expect(await screen.findByRole('button', { name: 'Wear today: Office' })).toBeTruthy();
    expect(writes(logPath, 'DELETE')).toHaveLength(1);
  });

  describe('once the day has changed', () => {
    const logThenSleep = async () => {
      serveOutfit();
      serve();
      await openOutfits();
      await press('Wear today: Office');
      await screen.findByRole('button', { name: 'Undo: Office' });
    };

    const passADay = () => jest.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);

    const expectToBeOfferedAgain = async () => {
      expect(screen.queryByText('✓ Logged for today')).toBeNull();
      await press('Wear today: Office');
      expect(writes('/v1/wear-logs', 'POST').at(-1)?.body).toMatchObject({ wornOn: today() });
      expect(writes(logPath, 'DELETE')).toHaveLength(0);
    };

    it('offers the outfit again after switching tabs', async () => {
      await logThenSleep();
      passADay();

      await openTab('Closet');
      await openTab('Outfits');

      await expectToBeOfferedAgain();
    });

    it('offers the outfit again when the app comes back from the background', async () => {
      const listen = jest.spyOn(AppState, 'addEventListener');
      await logThenSleep();
      passADay();

      await act(async () => {
        for (const [, listener] of listen.mock.calls) listener('active');
      });

      await expectToBeOfferedAgain();
    });

    it('offers the outfit again while the app stays open', async () => {
      await logThenSleep();
      passADay();

      await wait(60 * 1000);

      await expectToBeOfferedAgain();
    });

    it('does not delete the earlier entry when undo is pressed first', async () => {
      await logThenSleep();
      passADay();

      await press('Undo: Office');

      await expectToBeOfferedAgain();
    });
  });

  describe('once the entry has changed in history', () => {
    const logThenOpenHistory = async () => {
      let entries: WearLog[] = [];
      serveOutfit();
      server.on('/v1/wear-logs', ({ method }) => {
        if (method !== 'POST') return ok({ wearLogs: entries, nextCursor: null });
        entries = [wearLog({ wornOn: today() })];
        return created(entries[0]);
      });
      server.on(logPath, ({ method, body }) => {
        if (method === 'DELETE') {
          entries = [];
          return { status: 204, body: null };
        }
        const moved = body.wornOn as string | undefined;
        const kept = body.itemIds as string[];
        const [entry] = entries;
        const changed = kept.length !== entry!.items.length;
        entries = [
          {
            ...entry!,
            ...(moved && { wornOn: moved }),
            ...(changed && {
              source: 'manual',
              outfitId: null,
              items: entry!.items.filter(({ id }) => kept.includes(id)),
            }),
          },
        ];
        return ok(entries[0]);
      });
      await openOutfits();
      await press('Wear today: Office');
      await screen.findByRole('button', { name: 'Undo: Office' });
      await press('History');
      await screen.findByRole('button', { name: /^Edit entry/ });
    };

    const editEntry = async (change: () => Promise<void>) => {
      await fireEvent.press(screen.getByRole('button', { name: /^Edit entry/ }));
      await screen.findByRole('button', { name: 'Save' });
      await change();
      await press('Save');
      await wait(100);
    };

    const goBack = async () => {
      await act(async () => router.back());
      await wait(100);
    };

    const expectToBeOfferedAgain = async () => {
      expect(screen.queryByText('✓ Logged for today')).toBeNull();
      expect(screen.queryByRole('button', { name: 'Undo: Office' })).toBeNull();
      await press('Wear today: Office');
      expect(writes('/v1/wear-logs', 'POST')).toHaveLength(2);
    };

    it('offers the outfit again when the entry moved to another date', async () => {
      await logThenOpenHistory();
      await editEntry(() => type('Date worn (YYYY-MM-DD)', '2026-01-04'));

      await goBack();

      await expectToBeOfferedAgain();
      expect(writes(logPath, 'DELETE')).toHaveLength(0);
    });

    it('offers the outfit again when the entry no longer records the outfit', async () => {
      await logThenOpenHistory();
      await editEntry(() => press('Remove Top, Navy, Shirt'));

      await goBack();

      await expectToBeOfferedAgain();
      expect(writes(logPath, 'DELETE')).toHaveLength(0);
    });

    it('offers the outfit again when the entry was deleted', async () => {
      const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
      await logThenOpenHistory();
      await fireEvent.press(screen.getByRole('button', { name: /^Delete entry/ }));
      await act(async () =>
        alert.mock.calls[0]![2]!.find(({ text }) => text === 'Delete')!.onPress!(),
      );
      await screen.findByText('No history yet');

      await goBack();

      await expectToBeOfferedAgain();
    });

    it('stays logged when the entry is saved unchanged', async () => {
      await logThenOpenHistory();
      await editEntry(async () => {});

      await goBack();

      expect(screen.getByRole('button', { name: 'Undo: Office' })).toBeTruthy();
    });
  });

  it('logs it from the outfit screen', async () => {
    serveOutfit();
    serve();
    await openOutfits();
    await fireEvent.press(screen.getByRole('button', { name: /^Office/ }));
    await screen.findByRole('button', { name: 'Edit outfit' });

    await press('Wear today: Office');

    expect(await screen.findByRole('button', { name: 'Undo: Office' })).toBeTruthy();
    expect(writes('/v1/wear-logs', 'POST')).toHaveLength(1);
  });

  it('says when it could not be logged', async () => {
    serveOutfit();
    server.on('/v1/wear-logs', () => 'offline');
    await openOutfits();

    await press('Wear today: Office');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Check your connection/);
    expect(screen.getByRole('button', { name: 'Wear today: Office' })).toBeTruthy();
  });

  it('is not offered for an incomplete outfit', async () => {
    serveOutfit(outfit({ incomplete: true }));

    await openOutfits();

    expect(screen.queryByRole('button', { name: 'Wear today: Office' })).toBeNull();
  });
});

describe('logging clothes by hand', () => {
  const openForm = async () => {
    serve();
    await openHistory();
    await screen.findByText('No history yet');
    await press('Log clothes');
    await screen.findByRole('button', { name: 'Save' });
  };

  it('saves a single item for a past date', async () => {
    await openForm();
    expect(screen.getByLabelText('Date worn (YYYY-MM-DD)').props.value).toBe(today());
    expect(saveButton()).toBeDisabled();

    await pickShirt();
    await type('Date worn (YYYY-MM-DD)', '2026-01-05');
    await press('Save');
    await wait(100);

    expect(writes('/v1/wear-logs', 'POST').map(({ body }) => body)).toEqual([
      { source: 'manual', itemIds: [shirt.id], wornOn: '2026-01-05', utcOffsetMinutes: offset() },
    ]);
    expect(screen).toHavePathname('/history');
  });

  it.each([
    ['2999-01-01', 'Choose today or an earlier date.'],
    ['2026-02-30', 'Enter a real date as YYYY-MM-DD.'],
  ])('does not save the date %s', async (date, message) => {
    await openForm();
    await pickShirt();

    await type('Date worn (YYYY-MM-DD)', date);

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(saveButton()).toBeDisabled();
  });

  it('keeps what was chosen when saving fails', async () => {
    await openForm();
    await pickShirt();
    server.on('/v1/wear-logs', () => 'offline');

    await press('Save');

    expect(await screen.findByRole('alert')).toHaveTextContent(/Not saved/);
    expect(screen.getByRole('button', { name: 'Remove Top, Navy, Shirt' })).toBeTruthy();
  });
});

describe('the history screen', () => {
  const entry = 'Monday,? 5 January 2026';

  it('shows each day once, with photos', async () => {
    serve(wearLog(), wearLog({ id: outfitId, items: [shirt] }));

    await openHistory();

    expect(await screen.findAllByRole('header', { name: new RegExp(entry) })).toHaveLength(1);
    expect(screen.getAllByTestId('photo')).toHaveLength(4);
    expect(screen.getAllByLabelText('Top, Navy, Shirt')).toHaveLength(2);
  });

  it('changes the date of an entry', async () => {
    serve(wearLog());
    await openHistory();
    await fireEvent.press(
      await screen.findByRole('button', { name: new RegExp(`^Edit entry: ${entry}`) }),
    );
    await screen.findByRole('button', { name: 'Save' });

    await type('Date worn (YYYY-MM-DD)', '2026-01-04');
    await press('Save');
    await wait(100);

    expect(writes(logPath, 'PATCH').map(({ body }) => body)).toEqual([
      {
        itemIds: [shirt.id, jeans.id, boots.id],
        wornOn: '2026-01-04',
        utcOffsetMinutes: offset(),
      },
    ]);
    expect(screen).toHavePathname('/history');
  });

  it('changes the items of an entry without sending its date', async () => {
    serve(wearLog());
    await openHistory();
    await fireEvent.press(await screen.findByRole('button', { name: /^Edit entry/ }));

    await press('Remove Top, Navy, Shirt');
    await press('Save');
    await wait(100);

    expect(writes(logPath, 'PATCH').map(({ body }) => body)).toEqual([
      { itemIds: [jeans.id, boots.id] },
    ]);
  });

  it('deletes an entry after confirmation', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    serve(wearLog());
    await openHistory();
    await fireEvent.press(await screen.findByRole('button', { name: /^Delete entry/ }));
    expect(writes(logPath, 'DELETE')).toHaveLength(0);
    serve();

    await act(async () =>
      alert.mock.calls[0]![2]!.find(({ text }) => text === 'Delete')!.onPress!(),
    );

    expect(await screen.findByText('No history yet')).toBeTruthy();
    expect(writes(logPath, 'DELETE')).toHaveLength(1);
  });

  it('stays viewable after a restart without a connection', async () => {
    serve(wearLog());
    const app = await openHistory();
    await screen.findByRole('button', { name: /^Edit entry/ });
    await wait(2000);
    await app.unmount();
    queryClient.clear();
    server.on('/v1/wear-logs', () => 'offline');

    await startApp();
    await screen.findByText('No suggestions yet');
    await press('History');

    expect(await screen.findByRole('button', { name: /^Edit entry/ })).toBeTruthy();
    expect(await screen.findByText(/Showing saved history/)).toBeTruthy();
  });
});
