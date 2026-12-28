import { connect, type AddressInfo } from 'node:net';
import { errorResponseSchema, healthResponseSchema } from '@wardrobe/shared';
import type { FastifyPluginCallback, InjectOptions } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { buildTestApp } from './testing/app';
import { createSignedInUser, type SignedInUser } from './testing/users';
import { deleteUser } from './database/testing';

const secret = 'secret-detail@example.com';

const failingRoutes: FastifyPluginCallback = (routes, _options, done) => {
  routes.get('/fail', () => {
    throw new Error(`database said ${secret}`, { cause: new Error(secret) });
  });
  routes.get('/fail-with-status', () => {
    throw Object.assign(new Error(secret), { statusCode: 418, code: secret });
  });
  done();
};

let user: SignedInUser;

beforeAll(async () => {
  user = await createSignedInUser();
});

afterAll(async () => {
  await deleteUser(user.id);
});

const captureLogs = () => {
  const lines: string[] = [];
  return {
    lines,
    logger: { level: 'trace', stream: { write: (line: string) => void lines.push(line) } },
  };
};

const run = async (request: InjectOptions) => {
  const app = buildTestApp({ routes: [failingRoutes] });
  const response = await app.inject(request);
  await app.close();
  return response;
};

describe('GET /health', () => {
  it('returns 200 without sign-in', async () => {
    const response = await run({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(healthResponseSchema.parse(response.json())).toEqual({ status: 'ok' });
  });
});

describe('errors', () => {
  const json = { 'content-type': 'application/json' };
  const cases: [string, number, string, () => InjectOptions][] = [
    ['an unknown route', 404, 'not_found', () => ({ url: '/v1/nothing' })],
    ['a malformed URL', 400, 'bad_request', () => ({ url: '/v1/%zz' })],
    [
      'malformed JSON',
      400,
      'bad_request',
      () => ({
        method: 'PATCH',
        url: '/v1/profile',
        headers: { ...user.headers, ...json },
        payload: `{"currency": ${secret}`,
      }),
    ],
    [
      'an unsupported content type',
      415,
      'unsupported_media_type',
      () => ({
        method: 'PATCH',
        url: '/v1/profile',
        headers: { ...user.headers, 'content-type': 'application/xml' },
        payload: '<a/>',
      }),
    ],
    [
      'an oversized body',
      413,
      'payload_too_large',
      () => ({
        method: 'PATCH',
        url: '/v1/profile',
        headers: { ...user.headers, ...json },
        payload: JSON.stringify({ currency: 'a'.repeat(2_000_000) }),
      }),
    ],
    [
      'an unexpected failure',
      500,
      'internal_error',
      () => ({ url: '/v1/fail', headers: user.headers }),
    ],
    [
      'a failure with its own status',
      500,
      'internal_error',
      () => ({ url: '/v1/fail-with-status', headers: user.headers }),
    ],
  ];

  it.each(cases)('use the documented shape for %s', async (_name, status, code, request) => {
    const response = await run(request());

    expect(response.statusCode).toBe(status);
    expect(Object.keys(response.json())).toEqual(['error']);
    expect(errorResponseSchema.strict().parse(response.json()).error.code).toBe(code);
    expect(response.body).not.toContain(secret);
  });
});

const sendRaw = async (request: string) => {
  const { lines, logger } = captureLogs();
  const app = buildTestApp({ logger });
  await app.listen({ host: '127.0.0.1', port: 0 });
  const { port } = app.server.address() as AddressInfo;
  const response = await new Promise<string>((resolve, reject) => {
    let received = '';
    const socket = connect(port, '127.0.0.1', () => socket.write(request));
    socket.on('data', (chunk) => (received += chunk));
    socket.on('error', reject);
    socket.on('close', () => resolve(received));
  });
  await app.close();
  const [head = '', body = ''] = response.split('\r\n\r\n');
  return { status: Number(head.split(' ')[1]), body, logs: lines.join('') };
};

describe('errors raised before routing', () => {
  const rawRequest = (requestLine: string, headers: string[], body = '') =>
    [requestLine, ...headers, 'Connection: close', '', body].join('\r\n');
  const host = 'Host: localhost';
  const bearer = `Authorization: Bearer ${secret}`;
  const cases: [string, number, string, () => string][] = [
    [
      'oversized headers',
      431,
      'headers_too_large',
      () => rawRequest('GET /v1/profile HTTP/1.1', [host, `${bearer}${'a'.repeat(20_000)}`]),
    ],
    [
      'an unknown method',
      400,
      'bad_request',
      () => rawRequest('FOO /v1/profile HTTP/1.1', [host, bearer]),
    ],
    [
      'an invalid chunk size',
      400,
      'bad_request',
      () =>
        rawRequest(
          'PATCH /v1/profile HTTP/1.1',
          [host, `Authorization: Bearer ${user.token}`, 'Transfer-Encoding: chunked'],
          `${secret}\r\n`,
        ),
    ],
    [
      'a missing host header',
      401,
      'unauthorized',
      () => rawRequest('GET /v1/profile HTTP/1.1', [bearer]),
    ],
    [
      'an unmet expectation',
      417,
      'expectation_failed',
      () => rawRequest('GET /v1/profile HTTP/1.1', [host, bearer, `Expect: ${secret}`]),
    ],
  ];

  it.each(cases)('use the documented shape for %s', async (_name, status, code, request) => {
    const response = await sendRaw(request());

    expect(response.status).toBe(status);
    expect(errorResponseSchema.strict().parse(JSON.parse(response.body)).error.code).toBe(code);
    expect(response.body).not.toContain(secret);
    expect(response.logs).toContain('request rejected');
    expect(response.logs).not.toContain(secret);
    expect(response.logs).not.toContain(user.token.split('.')[1]);
  });
});

describe('rate limiting', () => {
  it.each(['/health', '/v1/profile', '/v1/nothing'])('limits %s', async (url) => {
    const app = buildTestApp({ rateLimit: 2 });

    const responses = [];
    for (let attempt = 0; attempt < 3; attempt += 1) {
      responses.push(await app.inject({ url, headers: { authorization: 'Bearer wrong' } }));
    }

    expect(responses.map((response) => response.statusCode).indexOf(429)).toBe(2);
    expect(responses[2]!.json()).toEqual({
      error: { code: 'rate_limited', message: 'Too many requests. Try again shortly.' },
    });
    expect(responses[2]!.headers['retry-after']).toBeDefined();
    await app.close();
  });

  it('is on by default', async () => {
    const response = await run({ url: '/health' });

    expect(Number(response.headers['x-ratelimit-limit'])).toBeGreaterThan(0);
  });
});

describe('logs', () => {
  it('contain no tokens, emails or locations', async () => {
    const { lines, logger } = captureLogs();
    const app = buildTestApp({ logger, routes: [failingRoutes] });
    const city = { name: 'Thessaloniki', lat: 40.6401, lon: 22.9444 };
    const headers = user.headers;

    await app.inject({ url: '/v1/profile', headers });
    await app.inject({ method: 'PATCH', url: '/v1/profile', headers, payload: { city } });
    await app.inject({
      method: 'PATCH',
      url: '/v1/profile',
      headers: { ...headers, 'content-type': 'application/json' },
      payload: `{"city": ${city.name}`,
    });
    await app.inject({ url: `/v1/cities?q=${city.name}&email=${user.email}`, headers });
    await app.inject({ url: `/v1/weather?lat=${city.lat}&lon=${city.lon}` });
    await app.inject({ url: `/v1/%zz?q=${city.name}` });
    await app.inject({ url: '/v1/fail', headers });
    await app.inject({
      url: '/v1/profile',
      headers: { authorization: `Bearer ${user.token}x` },
    });
    await app.close();

    const logs = lines.join('');
    expect(logs).toContain('/v1/profile');
    expect(logs).toContain('request failed');
    const privateValues = [
      user.token.split('.')[1]!,
      user.email,
      secret,
      city.name,
      String(city.lat),
      String(city.lon),
      'postgres:postgres',
    ];
    for (const value of privateValues) expect(logs).not.toContain(value);
  });

  it('contain no database values when a query fails', async () => {
    const { lines, logger } = captureLogs();
    const app = buildTestApp({
      logger,
      databaseUrl: 'postgresql://postgres:hunter2@127.0.0.1:1/postgres',
    });

    const response = await app.inject({ url: '/v1/profile', headers: user.headers });
    await app.close();

    expect(response.statusCode).toBe(500);
    expect(lines.join('')).toContain('request failed');
    for (const value of [user.id, 'hunter2', 'insert into']) {
      expect(lines.join('')).not.toContain(value);
    }
  });
});
