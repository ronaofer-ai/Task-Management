import { beforeEach, describe, expect, it } from 'vitest';
import { applyLocale, i18n, storedLocale } from './i18n';

describe('interface language', () => {
  beforeEach(() => localStorage.clear());

  it('defaults to Hebrew', () => {
    expect(storedLocale()).toBe('he');
  });

  it('sets <html dir lang> and the translations together', async () => {
    applyLocale('en');
    expect(document.documentElement.dir).toBe('ltr');
    expect(document.documentElement.lang).toBe('en');
    await i18n.changeLanguage('en');
    expect(i18n.t('auth.signIn')).toBe('Sign in');
    applyLocale('he');
    expect(document.documentElement.dir).toBe('rtl');
    await i18n.changeLanguage('he');
    expect(i18n.t('auth.signIn')).toBe('כניסה');
    expect(storedLocale()).toBe('he');
  });
});
