import type { CityMatch, Coordinates } from '@wardrobe/shared';
import type { Forecast, WeatherProvider } from '../weather/provider';

export const hour = (
  feelsLike: number,
  overrides: Partial<Forecast['hours'][number]> = {},
): Forecast['hours'][number] => ({
  temperature: feelsLike + 2,
  feelsLike,
  rainChance: 0,
  isDay: true,
  ...overrides,
});

export const fakeWeatherProvider = () => {
  const asked: Coordinates[] = [];
  const searched: string[] = [];
  const state = {
    forecast: { utcOffsetMinutes: 0, hours: [hour(15)] } as Forecast,
    cities: [] as CityMatch[],
    failure: null as Error | null,
  };

  const answer = <Value>(value: Value) =>
    state.failure ? Promise.reject(state.failure) : Promise.resolve(value);

  const provider: WeatherProvider = {
    forecast: (location) => {
      asked.push(location);
      return answer(state.forecast);
    },
    searchCities: (query) => {
      searched.push(query);
      return answer(state.cities);
    },
  };

  return { provider, asked, searched, state };
};
