/** Interface languages supported by TASKFLOW (ORG-5). Hebrew is the default. */
export const LOCALES = ['he', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'he';

export type Direction = 'rtl' | 'ltr';

/** Hebrew is shown right to left and English left to right (ORG-5). */
export function directionOf(locale: Locale): Direction {
  return locale === 'he' ? 'rtl' : 'ltr';
}

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value);
}
