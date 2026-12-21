import { describe, expect, it } from 'vitest';
import { DEFAULT_LOCALE, directionOf, isLocale } from './locale.js';

describe('locale', () => {
  it('defaults to Hebrew', () => expect(DEFAULT_LOCALE).toBe('he'));
  it('shows Hebrew right to left and English left to right', () => {
    expect(directionOf('he')).toBe('rtl');
    expect(directionOf('en')).toBe('ltr');
  });
  it('accepts only supported locales', () => {
    expect(isLocale('he')).toBe(true);
    expect(isLocale('en')).toBe(true);
    expect(isLocale('fr')).toBe(false);
    expect(isLocale(undefined)).toBe(false);
  });
});
