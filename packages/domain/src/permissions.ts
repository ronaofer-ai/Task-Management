/**
 * Actions the server reports in `allowedActions` (architecture §5.2).
 * Milestone 1 covers only the signed-in user's own profile.
 */
export const SYSTEM_ROLES = ['user', 'admin', 'guest'] as const;
export type SystemRole = (typeof SYSTEM_ROLES)[number];

export type ProfileAction = 'profile.updateName' | 'profile.updateLocale';

export interface Actor {
  id: string;
  systemRole: SystemRole;
  status: 'invited' | 'active' | 'disabled';
}

/** Every active user may edit their own name and interface language (screen 12). */
export function allowedProfileActions(actor: Actor, profileUserId: string): ProfileAction[] {
  if (actor.status !== 'active' || actor.id !== profileUserId) return [];
  return ['profile.updateName', 'profile.updateLocale'];
}
