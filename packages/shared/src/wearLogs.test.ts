import { describe, expect, it } from 'vitest';
import { dateAtOffset } from './wearLogs';

describe('the calendar date at a time zone offset', () => {
  const instant = new Date('2026-03-01T23:30:00.000Z');

  it.each([
    [0, '2026-03-01'],
    [30, '2026-03-02'],
    [840, '2026-03-02'],
    [-720, '2026-03-01'],
  ])('is found %i minutes from UTC', (offset, date) => {
    expect(dateAtOffset(instant, offset)).toBe(date);
  });
});
