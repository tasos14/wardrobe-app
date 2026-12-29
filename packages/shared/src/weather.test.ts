import { describe, expect, it } from 'vitest';
import {
  citySearchQuerySchema,
  roundCoordinate,
  temperatureBand,
  weatherQuerySchema,
} from './index';

describe('temperatureBand', () => {
  it.each([
    [-5, 'cold'],
    [11.9, 'cold'],
    [12, 'mild'],
    [21.9, 'mild'],
    [22, 'hot'],
    [35, 'hot'],
  ])('puts %d in %s', (feelsLike, band) => {
    expect(temperatureBand(feelsLike)).toBe(band);
  });
});

describe('roundCoordinate', () => {
  it.each([
    [37.9838, 38],
    [23.7275, 23.7],
    [-0.1276, -0.1],
    [-33.8688, -33.9],
  ])('rounds %d to about 10 km', (value, rounded) => {
    expect(roundCoordinate(value)).toBe(rounded);
  });
});

describe('weather requests', () => {
  it('reads coordinates from the query text', () => {
    expect(weatherQuerySchema.parse({ lat: '38', lon: '-23.7' })).toEqual({
      lat: 38,
      lon: -23.7,
    });
  });

  it.each([{ lat: '', lon: '0' }, { lat: '91', lon: '0' }, { lat: '0', lon: 'east' }, {}])(
    'rejects %j',
    (query) => {
      expect(weatherQuerySchema.safeParse(query).success).toBe(false);
    },
  );

  it('needs at least two letters to search for a city', () => {
    expect(citySearchQuerySchema.safeParse({ q: ' a ' }).success).toBe(false);
    expect(citySearchQuerySchema.parse({ q: ' Ath ' })).toEqual({ q: 'Ath' });
  });
});
