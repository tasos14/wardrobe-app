import { describe, expect, it, vi } from 'vitest';
import { readConfig } from './config';

const environment = {
  SUPABASE_URL: 'https://project.supabase.co',
  DATABASE_URL: 'postgresql://user:password@db.example.com:5432/postgres',
};
const local = { ...environment, SUPABASE_URL: 'http://127.0.0.1:54321' };

describe('the Supabase service key', () => {
  it('comes from the environment', () => {
    const localKey = vi.fn();

    const config = readConfig({ ...local, SUPABASE_SERVICE_KEY: 'given' }, localKey);

    expect(config.supabaseServiceKey).toBe('given');
    expect(localKey).not.toHaveBeenCalled();
  });

  it.each([undefined, ''])('is read from a local Supabase when %j', (value) => {
    const config = readConfig({ ...local, SUPABASE_SERVICE_KEY: value }, () => 'local');

    expect(config.supabaseServiceKey).toBe('local');
  });

  it('is required for a hosted Supabase', () => {
    const localKey = vi.fn(() => 'local');

    expect(() => readConfig(environment, localKey)).toThrow('SUPABASE_SERVICE_KEY');
    expect(localKey).not.toHaveBeenCalled();
  });
});
