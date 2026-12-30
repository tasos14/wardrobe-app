import { FetchError } from 'expo/src/winter/fetch/FetchErrors';

interface Reply {
  status: number;
  body: unknown;
}

interface Request {
  path: string;
  method: string;
  query: Record<string, string>;
  body: Record<string, unknown>;
}

type Handler = (request: Request) => Reply | 'offline' | Promise<Reply>;

export const user = {
  id: '6f6f5a3e-0000-4000-8000-000000000001',
  aud: 'authenticated',
  email: 'ada@example.com',
};

export const session = (overrides: { expiresIn?: number; accessToken?: string } = {}) => {
  const expiresIn = overrides.expiresIn ?? 3600;
  return {
    access_token: overrides.accessToken ?? 'access-token',
    refresh_token: 'refresh-token',
    token_type: 'bearer',
    expires_in: expiresIn,
    expires_at: Math.floor(Date.now() / 1000) + expiresIn,
    user,
  };
};

export const ok = (body: unknown = {}): Reply => ({ status: 200, body });

export const created = (body: unknown): Reply => ({ status: 201, body });

export const failure = (status: number, code: string): Reply => ({
  status,
  body: { code, error_code: code, msg: code },
});

export const noLocation = {
  currency: 'EUR',
  locationMode: 'none',
  city: null,
  reminderTime: null,
};

export const fakeServer = () => {
  let profile: Record<string, unknown> = noLocation;
  const handlers: Record<string, Handler> = {
    '/auth/v1/otp': () => ok(),
    '/auth/v1/verify': () => ok(session()),
    '/auth/v1/token': () => ok(session({ accessToken: 'refreshed-token' })),
    '/auth/v1/logout': () => ok(),
    '/health': () => ok({ status: 'ok' }),
    '/v1/profile': ({ method, body }) => {
      if (method === 'PATCH') profile = { ...profile, ...body };
      return ok(profile);
    },
    '/v1/items': () => ok({ items: [], nextCursor: null }),
    '/v1/outfits': () => ok({ outfits: [], nextCursor: null }),
    '/v1/wear-logs': () => ok({ wearLogs: [], nextCursor: null }),
    '/v1/insights': () =>
      ok({
        mostWorn: [],
        leastWorn: [],
        unused: [],
        costPerWear: [],
        leftOut: { withoutPrice: 0, withoutWears: 0 },
      }),
    '/v1/suggestions': () => ok({ band: 'mild', suggestions: [], missing: [] }),
  };
  const requests: Request[] = [];

  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const { pathname, searchParams } = new URL(String(input));
    const request = {
      path: pathname,
      method: init?.method ?? 'GET',
      query: Object.fromEntries(searchParams),
      body: JSON.parse(String(init?.body ?? '{}')),
    };
    requests.push(request);
    const reply = (await handlers[pathname]?.(request)) ?? failure(404, 'not_found');
    if (reply === 'offline') throw FetchError.createFromError(new Error('Unable to resolve host'));
    return new Response(reply.status === 204 ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'content-type': 'application/json' },
    });
  });

  return {
    on: (path: string, handler: Handler) => {
      handlers[path] = handler;
    },
    requestsTo: (path: string) => requests.filter((request) => request.path === path),
  };
};
