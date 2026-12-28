import { describe, expect, it } from 'vitest';
import { errorResponseSchema, updateProfileSchema } from './index';

describe('updateProfileSchema', () => {
  it('accepts every setting', () => {
    const update = {
      currency: 'USD',
      locationMode: 'city',
      city: { name: 'Athens', lat: 37.98, lon: 23.73 },
      reminderTime: '20:30',
    };

    expect(updateProfileSchema.parse(update)).toEqual(update);
  });

  it('accepts no changes and clearing values', () => {
    expect(updateProfileSchema.parse({})).toEqual({});
    expect(updateProfileSchema.parse({ city: null, reminderTime: null })).toEqual({
      city: null,
      reminderTime: null,
    });
  });

  it.each([
    { currency: 'eur' },
    { locationMode: 'gps' },
    { city: { name: 'Athens', lat: 91, lon: 0 } },
    { city: { name: 'Athens', lat: 0, lon: 181 } },
    { city: { name: ' ', lat: 0, lon: 0 } },
    { city: { name: 'a\u0000b', lat: 0, lon: 0 } },
    { city: { name: 'Athens' } },
    { reminderTime: '24:00' },
    { userId: 'someone-else' },
  ])('rejects %j', (update) => {
    expect(updateProfileSchema.safeParse(update).success).toBe(false);
  });
});

describe('errorResponseSchema', () => {
  it('accepts an error with and without fields', () => {
    const error = { code: 'validation_failed', message: 'Invalid' };

    expect(errorResponseSchema.parse({ error })).toEqual({ error });
    expect(errorResponseSchema.parse({ error: { ...error, fields: { name: 'Bad' } } })).toEqual({
      error: { ...error, fields: { name: 'Bad' } },
    });
  });
});
