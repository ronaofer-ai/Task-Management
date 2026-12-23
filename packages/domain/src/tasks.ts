/** Tasks (TSK-1 to TSK-3, TSK-7, RACI-1 to RACI-6): roles, permissions and dates. */
import type { Actor } from './permissions.js';
import { allowedProjectActions, ALERT_POINT, todayIn, type ProjectAccess } from './projects.js';

/** The four fixed board columns, in order (BRD-1). */
export const TASK_STATUSES = ['todo', 'prog', 'review', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

/** Columns a new task can start in: closing a task has its own rules, so none starts in "done". */
export const NEW_TASK_STATUSES = ['todo', 'prog', 'review'] as const satisfies readonly TaskStatus[];

export const TASK_ROLES = ['owner', 'assignee', 'watcher'] as const;
export type TaskRole = (typeof TASK_ROLES)[number];

/** `task.editDetails` covers title, description, start date and milestone. */
export const TASK_ACTIONS = ['task.view', 'task.editDetails', 'task.changeDueDate', 'task.changeAlertPoint', 'task.changePeople'] as const;
export type TaskAction = (typeof TASK_ACTIONS)[number];

/** The role a change was made in, kept in the task history (TSK-7). */
export const ACTING_ROLES = ['owner', 'teamLead', 'manager', 'member'] as const;
export type ActingRole = (typeof ACTING_ROLES)[number];

/** TSK-3: working hours before the due date, or percent of the task's time. */
export const ALERT_TYPES = ['pct', 'hours'] as const;
export const ALERT_LIMITS = { pct: { min: ALERT_POINT.min, max: ALERT_POINT.max }, hours: { min: 1, max: 500 } } as const;

/** BRD-6: the "done" column shows this many days unless asked for all of it. */
export const DONE_COLUMN_DAYS = 14;

export interface TaskAccess {
  project: ProjectAccess;
  /** The actor's roles in the task. */
  roles: readonly TaskRole[];
  /** The actor leads a team of someone else who is the owner or an assignee (ORG-7). */
  leadsTeam: boolean;
}

/** The role that lets the actor edit the task, or null when they may only view it. */
export function editingRole(actor: Actor, task: TaskAccess): ActingRole | null {
  if (actor.status !== 'active' || actor.systemRole === 'guest' || task.project.archived) return null;
  // Being named in a task does not let a consultant change it (PRJ-7).
  if (task.roles.includes('owner') && task.project.role !== 'consultant') return 'owner';
  if (task.project.role === 'manager') return 'manager';
  // PRM-5: the owner's rights, also in projects the lead is not in.
  return task.leadsTeam ? 'teamLead' : null;
}

/**
 * PRD permission table. Project members see every task on the board (PRM-6); a consultant sees only
 * tasks they are named in (PRJ-7), and anyone else only a task they or their team are part of (PRJ-3).
 */
export function allowedTaskActions(actor: Actor, task: TaskAccess): TaskAction[] {
  if (actor.status !== 'active' || actor.systemRole === 'guest') return [];
  const seesWholeBoard = task.project.role !== 'consultant' && allowedProjectActions(actor, task.project).includes('project.view');
  if (!seesWholeBoard && !task.roles.length && !task.leadsTeam) return [];
  return editingRole(actor, task) ? [...TASK_ACTIONS] : ['task.view'];
}

/** Assignees and watchers with nobody in both lists (RACI-4). */
export const peopleOverlap = (assigneeIds: readonly string[], watcherIds: readonly string[]): boolean =>
  assigneeIds.some((id) => watcherIds.includes(id));

/** A task is due at the end of the working day of its due date, in the organization's time zone. A completed task is never late. */
export function isOverdue(
  task: { status: TaskStatus; dueDate: string },
  org: { timezone: string; workEnd: string },
  now: Date,
): boolean {
  if (task.status === 'done') return false;
  const today = todayIn(org.timezone, now);
  if (task.dueDate !== today) return task.dueDate < today;
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: org.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  return time >= org.workEnd;
}

/** BRD-6: whether a completed task still shows in the short "done" column. */
export const isRecentlyDone = (completedAt: string, now: Date): boolean =>
  now.getTime() - Date.parse(completedAt) <= DONE_COLUMN_DAYS * 24 * 60 * 60 * 1000;
