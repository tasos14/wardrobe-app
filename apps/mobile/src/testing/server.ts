interface Reply {
  status: number;
  body: unknown;
}

type Handler = () => Reply | 'offline';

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

export const failure = (status: number, code: string): Reply => ({
  status,
  body: { code, error_code: code, msg: code },
});

export const fakeServer = () => {
  const handlers: Record<string, Handler> = {
    '/auth/v1/otp': () => ok(),
    '/auth/v1/verify': () => ok(session()),
    '/auth/v1/token': () => ok(session({ accessToken: 'refreshed-token' })),
    '/auth/v1/logout': () => ok(),
    '/health': () => ok({ status: 'ok' }),
  };
  const requests: { path: string; body: Record<string, unknown> }[] = [];

  jest.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input));
    requests.push({ path: pathname, body: JSON.parse(String(init?.body ?? '{}')) });
    const reply = handlers[pathname]?.() ?? failure(404, 'not_found');
    if (reply === 'offline') throw new TypeError('Network request failed');
    return new Response(JSON.stringify(reply.body), {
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
