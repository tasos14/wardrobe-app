import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { signInCodeLength, signInCodeLifetimeSeconds } from '@wardrobe/shared';
import { afterAll, describe, expect, inject, it } from 'vitest';
import { client, createUser, deleteUser, serviceClient } from './testing';

const mailUrl = 'http://127.0.0.1:54324/api/v1';
const userIds: string[] = [];

afterAll(async () => {
  await Promise.all(userIds.map(deleteUser));
});

const readJson = async <T>(path: string) => {
  const response = await fetch(`${mailUrl}${path}`);
  return (await response.json()) as T;
};

const latestEmailTo = async (email: string) => {
  const query = encodeURIComponent(`to:${email}`);
  const found = await readJson<{ messages: { ID: string }[] }>(`/search?query=${query}`);
  const id = found.messages[0]?.ID;
  return id ? readJson<{ Text: string; HTML: string }>(`/message/${id}`) : undefined;
};

const requestEmail = async (email: string) => {
  const { error } = await client(inject('supabase').publishableKey).auth.signInWithOtp({ email });
  expect(error).toBeNull();
  await expect.poll(() => latestEmailTo(email), { timeout: 10_000 }).toBeDefined();
  return (await latestEmailTo(email))!.HTML;
};

const codeEmailFor = async (email: string) => {
  let html = '';
  await expect
    .poll(async () => (html = await requestEmail(email)), { interval: 2000, timeout: 30_000 })
    .toContain('Your Wardrobe sign-in code');
  return html;
};

const signInWithEmailedCode = async (email: string) => {
  const html = await codeEmailFor(email);
  expect(html).not.toContain('href=');
  const code = new RegExp(`>\\s*(\\d{${signInCodeLength}})\\s*<`).exec(html)?.[1];
  expect(code).toBeDefined();
  const auth = client(inject('supabase').publishableKey).auth;
  const { data, error } = await auth.verifyOtp({ email, token: code!, type: 'email' });
  expect(error).toBeNull();
  userIds.push(data.user!.id);
  return data;
};

describe('emailed sign-in codes', () => {
  it('create an account for a new email', { timeout: 45_000 }, async () => {
    const email = `${randomUUID()}@example.com`;

    const { session, user } = await signInWithEmailedCode(email);

    expect(session?.access_token).toBeTruthy();
    expect(user?.email).toBe(email);
  });

  it('sign in an existing account', { timeout: 45_000 }, async () => {
    const existing = await createUser();

    const { user } = await signInWithEmailedCode(existing.email);

    expect(user?.id).toBe(existing.id);
    const { data } = await serviceClient().auth.admin.getUserById(existing.id);
    expect(data.user?.email).toBe(existing.email);
  });

  it('are rejected when wrong with the error the app expects', async () => {
    const auth = client(inject('supabase').publishableKey).auth;

    const { error } = await auth.verifyOtp({
      email: `${randomUUID()}@example.com`,
      token: '000000',
      type: 'email',
    });

    expect(error?.code).toBe('otp_expired');
  });

  it('expire when the app says they do', async () => {
    const config = await readFile(
      new URL('../../../../supabase/config.jsonc', import.meta.url),
      'utf8',
    );

    expect(config).toContain(`"otp_expiry": ${signInCodeLifetimeSeconds},`);
  });
});
