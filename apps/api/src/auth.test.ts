import { randomUUID } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { errorResponseSchema } from '@wardrobe/shared';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { createUser, deleteUser } from './database/testing';
import { buildTestApp, type TestApp } from './testing/app';

type Keys = Awaited<ReturnType<typeof generateKeyPair>>;

const kid = 'test-key';
let trusted: Keys;
let untrusted: Keys;
let jwks: Server;
let supabaseUrl: string;
let app: TestApp;
let userId: string;

beforeAll(async () => {
  trusted = await generateKeyPair('ES256');
  untrusted = await generateKeyPair('ES256');
  const keys = [{ ...(await exportJWK(trusted.publicKey)), kid, alg: 'ES256', use: 'sig' }];
  jwks = createServer((request, response) => {
    const found = request.url === '/auth/v1/.well-known/jwks.json';
    response.writeHead(found ? 200 : 404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ keys }));
  });
  await new Promise<void>((resolve) => jwks.listen(0, '127.0.0.1', resolve));
  supabaseUrl = `http://127.0.0.1:${(jwks.address() as AddressInfo).port}`;
  app = buildTestApp({ supabaseUrl });
  userId = (await createUser()).id;
});

afterAll(async () => {
  await app.close();
  jwks.close();
  await deleteUser(userId);
});

interface Claims {
  issuer?: string;
  audience?: string;
  subject?: string | null;
  expiresAt?: number | null;
  key?: Keys;
}

const inSeconds = (offset: number) => Math.floor(Date.now() / 1000) + offset;

const sign = ({
  issuer = `${supabaseUrl}/auth/v1`,
  audience = 'authenticated',
  subject = userId,
  expiresAt = inSeconds(60),
  key = trusted,
}: Claims = {}) => {
  const token = new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid })
    .setIssuer(issuer)
    .setAudience(audience);
  if (subject !== null) token.setSubject(subject);
  if (expiresAt !== null) token.setExpirationTime(expiresAt);
  return token.sign(key.privateKey);
};

const getProfile = (authorization?: string) =>
  app.inject({
    method: 'GET',
    url: '/v1/profile',
    headers: authorization === undefined ? {} : { authorization },
  });

const expectUnauthorized = async (authorization?: string) => {
  const response = await getProfile(authorization);

  expect(response.statusCode).toBe(401);
  expect(response.json()).toEqual({
    error: { code: 'unauthorized', message: 'Sign in to continue.' },
  });
};

describe('token verification', () => {
  it('accepts a valid token', async () => {
    const response = await getProfile(`Bearer ${await sign()}`);

    expect(response.statusCode).toBe(200);
  });

  it.each([undefined, '', 'Bearer ', 'Basic abc', 'Bearer not-a-token'])(
    'rejects the header %j',
    async (header) => {
      await expectUnauthorized(header);
    },
  );

  const invalid: [string, () => Claims][] = [
    ['a signature from another key', () => ({ key: untrusted })],
    ['an expired token', () => ({ expiresAt: inSeconds(-60) })],
    ['a token without expiry', () => ({ expiresAt: null })],
    ['another issuer', () => ({ issuer: 'https://elsewhere.example/auth/v1' })],
    ['another audience', () => ({ audience: 'anon' })],
    ['a token without a subject', () => ({ subject: null })],
    ['a subject that is not a user id', () => ({ subject: 'admin' })],
    ['a user that no longer exists', () => ({ subject: randomUUID() })],
  ];

  it.each(invalid)('rejects %s', async (_name, claims) => {
    await expectUnauthorized(`Bearer ${await sign(claims())}`);
  });

  it('rejects a token signed with a shared secret', async () => {
    await expectUnauthorized(`Bearer ${inject('supabase').anonKey}`);
  });

  it('reports unreachable keys as a server error, not a bad token', async () => {
    const offline = buildTestApp({ supabaseUrl: 'http://127.0.0.1:1' });

    const response = await offline.inject({
      method: 'GET',
      url: '/v1/profile',
      headers: { authorization: `Bearer ${await sign()}` },
    });

    expect(response.statusCode).toBe(500);
    expect(errorResponseSchema.parse(response.json()).error.code).toBe('internal_error');
    await offline.close();
  });
});
