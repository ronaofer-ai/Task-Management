import { describe, expect, it } from 'vitest';
import { signInSchema, updateMeSchema } from './index.js';

describe('contracts', () => {
  it('normalizes the sign-in email', () => {
    expect(signInSchema.parse({ email: ' Admin@Acme.TEST ', password: 'x' }).email).toBe('admin@acme.test');
  });
  it('rejects an invalid email', () => {
    expect(signInSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false);
  });
  it('accepts a locale change', () => {
    expect(updateMeSchema.parse({ locale: 'en' })).toEqual({ locale: 'en' });
  });
  it('rejects an unknown locale, unknown fields and an empty update', () => {
    expect(updateMeSchema.safeParse({ locale: 'fr' }).success).toBe(false);
    expect(updateMeSchema.safeParse({ systemRole: 'admin' }).success).toBe(false);
    expect(updateMeSchema.safeParse({}).success).toBe(false);
  });
  it('rejects a one-letter name', () => {
    expect(updateMeSchema.safeParse({ name: 'a' }).success).toBe(false);
  });
});
