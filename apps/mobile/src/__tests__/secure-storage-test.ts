import { secureStorage } from '../auth/secureStorage';
import { secureValues } from '../testing/secureStore';

afterEach(() => secureValues.clear());

const longValue = 'é👕a'.repeat(2000);

const byteLength = (value: string) => new TextEncoder().encode(value).length;

describe('secureStorage', () => {
  it('splits long values into entries the secure store accepts', async () => {
    await secureStorage.setItem('session', longValue);

    expect(await secureStorage.getItem('session')).toBe(longValue);
    expect(Math.max(...[...secureValues.values()].map(byteLength))).toBeLessThanOrEqual(2048);
  });

  it('leaves nothing behind when a value is replaced or removed', async () => {
    await secureStorage.setItem('session', longValue);
    await secureStorage.setItem('session', 'short');

    expect(await secureStorage.getItem('session')).toBe('short');
    expect(secureValues.size).toBe(2);

    await secureStorage.removeItem('session');

    expect(await secureStorage.getItem('session')).toBeNull();
    expect(secureValues.size).toBe(0);
  });

  it('keeps the previous value if a write is interrupted', async () => {
    await secureStorage.setItem('session', 'previous');
    const entries = new Map(secureValues);
    const set = secureValues.set.bind(secureValues);
    jest.spyOn(secureValues, 'set').mockImplementation((key, value) => {
      if (key === 'session') throw new Error('killed');
      return set(key, value);
    });

    await expect(secureStorage.setItem('session', longValue)).rejects.toThrow('killed');

    expect(await secureStorage.getItem('session')).toBe('previous');
    expect(entries.get('session')).toBe(secureValues.get('session'));
    jest.restoreAllMocks();
  });
});
