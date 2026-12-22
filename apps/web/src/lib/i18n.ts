import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { resources } from '@taskflow/i18n';
import { DEFAULT_LOCALE, directionOf, isLocale, type Locale } from '@taskflow/domain';

const STORAGE_KEY = 'taskflow.locale';

/** The language before sign-in (sign-in screen choice), or Hebrew by default. */
export function storedLocale(): Locale {
  const v = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
  return isLocale(v) ? v : DEFAULT_LOCALE;
}

/** Applies a language to i18next and to <html dir lang> (RTL for Hebrew, LTR for English). */
export function applyLocale(locale: Locale): void {
  localStorage.setItem(STORAGE_KEY, locale);
  document.documentElement.lang = locale;
  document.documentElement.dir = directionOf(locale);
  if (i18n.language !== locale) void i18n.changeLanguage(locale);
}

void i18n.use(initReactI18next).init({
  resources,
  lng: storedLocale(),
  fallbackLng: DEFAULT_LOCALE,
  interpolation: { escapeValue: false },
  returnNull: false,
});

export { i18n };
