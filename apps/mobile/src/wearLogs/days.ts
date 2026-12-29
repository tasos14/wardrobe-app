import { dateAtOffset } from '@wardrobe/shared';
import { t } from '../i18n';

const millisecondsPerDay = 24 * 60 * 60 * 1000;

export const utcOffsetMinutes = () => -new Date().getTimezoneOffset();

export const today = () => dateAtOffset(new Date(), utcOffsetMinutes());

export const yesterday = () =>
  new Date(Date.parse(today()) - millisecondsPerDay).toISOString().slice(0, 10);

export const nameOfDay = (date: string) => {
  if (date === today()) return t('today');
  if (date === yesterday()) return t('yesterday');
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
};
