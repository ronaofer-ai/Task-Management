import { addDays, format } from 'date-fns';
import { enUS, he } from 'date-fns/locale';

const localeOf = (language: string) => (language === 'he' ? he : enUS);

/** A calendar date (YYYY-MM-DD) or a timestamp, in the local format of the interface language. */
export function formatDate(value: string, language: string): string {
  return format(new Date(value.length === 10 ? `${value}T00:00` : value), 'd MMM yyyy', { locale: localeOf(language) });
}

export function formatWeekday(date: string, language: string): string {
  return format(new Date(`${date}T00:00`), 'EEEE', { locale: localeOf(language) });
}

/** Day and month, with the year only when it is not the current one. For chips and cards. */
export function formatShortDate(value: string, language: string): string {
  const date = new Date(value.length === 10 ? `${value}T00:00` : value);
  const pattern = date.getFullYear() === new Date().getFullYear() ? 'd MMM' : 'd MMM yyyy';
  return format(date, pattern, { locale: localeOf(language) });
}

export function formatDateTime(value: string, language: string): string {
  return format(new Date(value), 'd MMM yyyy, HH:mm', { locale: localeOf(language) });
}

/** Today plus a number of days, as YYYY-MM-DD in the browser's time zone. */
export function dayFromToday(days = 0): string {
  return format(addDays(new Date(), days), 'yyyy-MM-dd');
}
