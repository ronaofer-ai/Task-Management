import { describe, expect, it } from 'vitest';
import { inviteUserSchema, updateOrgSettingsSchema } from './index.js';

const settings = {
  name: 'Acme', timezone: 'Asia/Jerusalem', workDays: [0, 1], workHours: { start: '08:00', end: '18:00' },
  holidays: [{ date: '2026-09-21', nameHe: 'יום כיפור', nameEn: 'Yom Kippur' }], updatedAt: '2026-12-21T00:00:00.000Z',
};
const ok = (change: object) => updateOrgSettingsSchema.safeParse({ ...settings, ...change }).success;

describe('admin contracts', () => {
  it('normalizes an invitation and treats an empty name as missing', () => {
    expect(inviteUserSchema.parse({ email: ' New@Acme.test ', name: '' })).toEqual({ email: 'new@acme.test', name: undefined, systemRole: 'user' });
  });
  it('does not invite guests before phase 2', () => {
    expect(inviteUserSchema.safeParse({ email: 'a@b.co', systemRole: 'guest' }).success).toBe(false);
  });
  it('validates organization settings', () => {
    expect(ok({})).toBe(true);
    expect(ok({ workDays: [] })).toBe(false);
    expect(ok({ workDays: [1, 1] })).toBe(false);
    expect(ok({ workHours: { start: '18:00', end: '08:00' } })).toBe(false);
    expect(ok({ holidays: [settings.holidays[0], settings.holidays[0]] })).toBe(false);
    expect(ok({ holidays: [{ date: '2026-02-31', nameHe: 'x', nameEn: 'x' }] })).toBe(false);
    expect(ok({ timezone: 'Mars/Base' })).toBe(false);
  });
});
