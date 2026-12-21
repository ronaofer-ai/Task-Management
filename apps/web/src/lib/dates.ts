import { format } from 'date-fns';
import { enUS, he } from 'date-fns/locale';

const localeOf = (language: string) => (language === 'he' ? he : enUS);

/** A calendar date (YYYY-MM-DD) or a timestamp, in the local format of the interface language. */
export function formatDate(value: string, language: string): string {
  return format(new Date(value.length === 10 ? `${value}T00:00` : value), 'd MMM yyyy', { locale: localeOf(language) });
}

export function formatWeekday(date: string, language: string): string {
  return format(new Date(`${date}T00:00`), 'EEEE', { locale: localeOf(language) });
}
