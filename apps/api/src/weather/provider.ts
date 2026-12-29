import type { CityMatch, Coordinates } from '@wardrobe/shared';

export interface ForecastHour {
  temperature: number;
  feelsLike: number;
  rainChance: number | null;
  isDay: boolean;
}

export interface Forecast {
  utcOffsetMinutes: number;
  hours: ForecastHour[];
}

export interface WeatherProvider {
  forecast: (location: Coordinates) => Promise<Forecast>;
  searchCities: (query: string) => Promise<CityMatch[]>;
}
