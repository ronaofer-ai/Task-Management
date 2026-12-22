/**
 * Actions the server reports in `allowedActions` (architecture §5.2).
 * Milestone 1: the signed-in user's own profile. Milestone 2: organization management.
 */
export const SYSTEM_ROLES = ['user', 'admin', 'guest'] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

export const USER_STATUSES = ['invited', 'active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const PROFILE_ACTIONS = ['profile.updateName', 'profile.updateLocale'] as const;
export type ProfileAction = (typeof PROFILE_ACTIONS)[number];

export const ORG_ACTIONS = ['org.manageUsers', 'org.manageTeams', 'org.manageSettings'] as const;
export type OrgAction = (typeof ORG_ACTIONS)[number];

export const USER_ACTIONS = ['user.changeRole', 'user.disable', 'user.enable', 'user.resendInvitation', 'user.assignTeams'] as const;
export type UserAction = (typeof USER_ACTIONS)[number];

export interface Actor {
  id: string;
  systemRole: SystemRole;
  status: UserStatus;
}

/** Every active user may edit their own name and interface language (screen 12). */
export function allowedProfileActions(actor: Actor, profileUserId: string): ProfileAction[] {
  if (actor.status !== 'active' || actor.id !== profileUserId) return [];
  return [...PROFILE_ACTIONS];
}

const isActiveAdmin = (actor: Actor) => actor.status === 'active' && actor.systemRole === 'admin';

/** Users, teams and organization settings belong to system admins only (screens 13 and 14). */
export function allowedOrgActions(actor: Actor): OrgAction[] {
  return isActiveAdmin(actor) ? [...ORG_ACTIONS] : [];
}

/**
 * What an admin may do with one user. Admins cannot change their own role or disable
 * themselves (prototype), so the organization always keeps an active admin.
 */
export function allowedUserActions(actor: Actor, target: { id: string; status: UserStatus }): UserAction[] {
  if (!isActiveAdmin(actor)) return [];
  const actions: UserAction[] = ['user.assignTeams'];
  if (target.status === 'invited') actions.push('user.resendInvitation');
  if (target.id !== actor.id) {
    actions.push('user.changeRole', target.status === 'disabled' ? 'user.enable' : 'user.disable');
  }
  return actions;
}
