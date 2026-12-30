import { temperatureBand, type Weather } from '@wardrobe/shared';
import type { Forecast, ForecastHour } from './provider';

const average = (values: number[]) =>
  Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10;

const daytimeOf = (hours: ForecastHour[]) => {
  const daytime = hours.filter(({ isDay }) => isDay);
  return daytime.length > 0 ? daytime : hours;
};

export const todaysWeather = ({ hours }: Forecast): Weather => {
  const daytime = daytimeOf(hours);
  const rainChances = daytime.flatMap(({ rainChance }) => rainChance ?? []);
  if (rainChances.length === 0) throw new Error('No forecast for today');
  const feelsLike = average(daytime.map((hour) => hour.feelsLike));
  return {
    temperature: average(daytime.map((hour) => hour.temperature)),
    feelsLike,
    rainChance: Math.round(Math.max(...rainChances)),
    band: temperatureBand(feelsLike),
  };
};
