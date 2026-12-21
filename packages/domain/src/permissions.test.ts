import { describe, expect, it } from 'vitest';
import { allowedProfileActions } from './permissions.js';

describe('profile permissions', () => {
  it('lets an active user edit their own name and language', () => {
    expect(allowedProfileActions({ id: 'u1', systemRole: 'user', status: 'active' }, 'u1')).toEqual([
      'profile.updateName',
      'profile.updateLocale',
    ]);
  });
  it('gives nothing on another user profile, even to an admin', () => {
    expect(allowedProfileActions({ id: 'a1', systemRole: 'admin', status: 'active' }, 'u1')).toEqual([]);
  });
  it('gives nothing to a disabled user', () => {
    expect(allowedProfileActions({ id: 'u1', systemRole: 'user', status: 'disabled' }, 'u1')).toEqual([]);
  });
});
