/** Projects (PRJ-1 to PRJ-7): roles, permissions, limits and progress. */
import type { Actor } from './permissions.js';

export const PROJECT_ROLES = ['manager', 'member', 'consultant'] as const;
export type ProjectRole = (typeof PROJECT_ROLES)[number];

export const PROJECT_VISIBILITIES = ['private', 'org'] as const;
export type ProjectVisibility = (typeof PROJECT_VISIBILITIES)[number];

/** Design-system tokens on which white text reads at 4.5:1 or more. New projects take them in turn. */
export const PROJECT_COLORS = ['blue', 'indigo', 'ok-ink', 'warn-ink', 'crit-ink'] as const;
export type ProjectColor = (typeof PROJECT_COLORS)[number];

/** PRJ-5: working days without activity, and percent of the task's time (limits from the prototype). */
export const STUCK_THRESHOLD = { min: 1, max: 30, default: 5 } as const;
export const ALERT_POINT = { min: 10, max: 100, default: 80 } as const;

export const PROJECT_LIST_ACTIONS = ['project.create'] as const;
export type ProjectListAction = (typeof PROJECT_LIST_ACTIONS)[number];

/** `project.edit` covers details, risk settings, members and milestones. */
export const PROJECT_ACTIONS = [
  'project.view',
  'project.createTask',
  'project.viewSettings',
  'project.edit',
  'project.archive',
  'project.restore',
] as const;
export type ProjectAction = (typeof PROJECT_ACTIONS)[number];

export interface ProjectAccess {
  visibility: ProjectVisibility;
  archived: boolean;
  /** The actor's role in the project; null when they are not in it. */
  role: ProjectRole | null;
}

/** Guests see single tasks only (GST, phase 2), never projects. */
const canUseProjects = (actor: Actor) => actor.status === 'active' && actor.systemRole !== 'guest';

/** PRJ-1: a system admin, or whoever already manages an active project. */
export function allowedProjectListActions(actor: Actor, managesActiveProject: boolean): ProjectListAction[] {
  return canUseProjects(actor) && (actor.systemRole === 'admin' || managesActiveProject) ? ['project.create'] : [];
}

/**
 * A private project is visible to its members only, system admins included (PRJ-3).
 * An archived project is read-only until a manager restores it (PRJ-6).
 */
export function allowedProjectActions(actor: Actor, project: ProjectAccess): ProjectAction[] {
  if (!canUseProjects(actor) || (project.role === null && project.visibility === 'private')) return [];
  const actions: ProjectAction[] = ['project.view'];
  const isManager = project.role === 'manager';
  if (!project.archived && (isManager || project.role === 'member')) actions.push('project.createTask');
  if (isManager) {
    actions.push('project.viewSettings');
    if (project.archived) actions.push('project.restore');
    else actions.push('project.edit', 'project.archive');
  }
  return actions;
}

/** PRJ-1: a project always keeps a manager who can sign in or is about to join. */
export function keepsManager(members: readonly { id: string; role: ProjectRole; disabled: boolean }[], leavingId: string): boolean {
  return members.some((m) => m.id !== leavingId && m.role === 'manager' && !m.disabled);
}

export function completionPercent(done: number, total: number): number {
  return total > 0 ? Math.round((done / total) * 100) : 0;
}

/** Today's date (YYYY-MM-DD) in the organization's time zone. */
export function todayIn(timezone: string, now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** The closest milestone that has not passed; today still counts. */
export function nextMilestone<M extends { dueDate: string }>(milestones: readonly M[], today: string): M | null {
  return milestones.filter((m) => m.dueDate >= today).sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0] ?? null;
}
