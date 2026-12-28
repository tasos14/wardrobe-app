import type { SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, inject, it } from 'vitest';
import { client, connect, createRecords, createUser, deleteUser, tables } from './testing';

const sql = connect();
let userId: string;
let ids: Awaited<ReturnType<typeof createRecords>>;
const clients = new Map<string, SupabaseClient>();

const keys = ['anonKey', 'publishableKey'] as const;
const callers = keys.flatMap((key) => [
  { name: `${key}, signed out`, key, signedIn: false },
  { name: `${key}, signed in as the owner`, key, signedIn: true },
]);

beforeAll(async () => {
  const user = await createUser();
  userId = user.id;
  ids = await createRecords(sql, userId);

  for (const caller of callers) {
    const supabase = client(inject('supabase')[caller.key]);
    if (caller.signedIn) {
      const { error } = await supabase.auth.signInWithPassword(user);
      if (error) throw error;
    }
    clients.set(caller.name, supabase);
  }
});

afterAll(async () => {
  await deleteUser(userId);
  await sql.end();
});

const snapshot = async (table: string) =>
  sql`select * from ${sql(table)} where user_id = ${userId}`;

describe('row-level security', () => {
  it('is on for every public table, with no policies', async () => {
    const unprotected = await sql`
      select relname from pg_class
      where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity`;
    const policies = await sql`select policyname from pg_policies where schemaname = 'public'`;

    expect(unprotected).toHaveLength(0);
    expect(policies).toHaveLength(0);
  });

  it.each(tables)('denies %s even if a public role were granted access', async (table) => {
    const rollback = new Error('rollback');
    const attempt = sql.begin(async (tx) => {
      await tx`grant all on ${tx(table)} to anon, authenticated`;
      for (const role of ['anon', 'authenticated']) {
        await tx`set local role ${tx(role)}`;
        expect(await tx`select * from ${tx(table)}`).toHaveLength(0);
        expect((await tx`delete from ${tx(table)}`).count).toBe(0);
        await tx`reset role`;
      }
      throw rollback;
    });

    await expect(attempt).rejects.toBe(rollback);
  });
});

describe.each(callers)('the public key: $name', ({ name }) => {
  const supabase = () => clients.get(name)!;

  it.each(tables)('cannot read %s', async (table) => {
    const { data, error } = await supabase().from(table).select();

    expect(error?.code).toBe('42501');
    expect(data).toBeNull();
  });

  it.each(tables)('cannot insert, update or delete in %s', async (table) => {
    const before = await snapshot(table);
    const [row] = before;

    const inserted = await supabase()
      .from(table)
      .insert({ ...row, id: crypto.randomUUID() });
    const updated = await supabase()
      .from(table)
      .update({ created_at: '2000-01-01T00:00:00Z' })
      .eq('id', ids[table]);
    const deleted = await supabase().from(table).delete().eq('id', ids[table]);

    expect([inserted, updated, deleted].map(({ error }) => error?.code)).toEqual([
      '42501',
      '42501',
      '42501',
    ]);
    expect(await snapshot(table)).toEqual(before);
  });
});
