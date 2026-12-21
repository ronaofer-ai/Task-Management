import { describe, expect, it } from 'vitest';
import { allowedOrgActions, allowedProfileActions, allowedUserActions } from './permissions.js';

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

describe('organization management permissions', () => {
  const admin = { id: 'a1', systemRole: 'admin', status: 'active' } as const;
  const user = { id: 'u1', systemRole: 'user', status: 'active' } as const;

  it('belongs to active system admins only', () => {
    expect(allowedOrgActions(admin)).toEqual(['org.manageUsers', 'org.manageTeams', 'org.manageSettings']);
    expect(allowedOrgActions(user)).toEqual([]);
    expect(allowedOrgActions({ ...admin, systemRole: 'guest' })).toEqual([]);
    expect(allowedOrgActions({ ...admin, status: 'disabled' })).toEqual([]);
  });
  it('offers actions by the status of the target user', () => {
    expect(allowedUserActions(admin, user)).toEqual(['user.assignTeams', 'user.changeRole', 'user.disable']);
    expect(allowedUserActions(admin, { id: 'u2', status: 'invited' })).toContain('user.resendInvitation');
    expect(allowedUserActions(admin, { id: 'u3', status: 'disabled' })).toEqual(['user.assignTeams', 'user.changeRole', 'user.enable']);
    expect(allowedUserActions(user, { id: 'u2', status: 'active' })).toEqual([]);
  });
  it('never lets admins disable themselves or change their own role', () => {
    expect(allowedUserActions(admin, admin)).toEqual(['user.assignTeams']);
  });
});
