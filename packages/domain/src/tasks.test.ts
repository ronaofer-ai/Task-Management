import { describe, expect, it } from 'vitest';
import { allowedTaskActions, editingRole, isOverdue, isRecentlyDone, peopleOverlap, TASK_ACTIONS, type TaskAccess } from './tasks.js';

const user = { id: 'u1', systemRole: 'user', status: 'active' } as const;
const outside: TaskAccess = { project: { visibility: 'private', archived: false, role: null }, roles: [], leadsTeam: false };
const inProject = (role: 'manager' | 'member' | 'consultant', change: Partial<TaskAccess> = {}): TaskAccess => ({
  ...outside, project: { ...outside.project, role }, ...change,
});

describe('task permissions (PRD permission table)', () => {
  it('lets the owner, the project manager and the team lead edit every field', () => {
    for (const [task, role] of [
      [inProject('member', { roles: ['owner'] }), 'owner'],
      [inProject('manager'), 'manager'],
      [{ ...outside, leadsTeam: true }, 'teamLead'],
    ] as const) {
      expect(editingRole(user, task)).toBe(role);
      expect(allowedTaskActions(user, task)).toEqual([...TASK_ACTIONS]);
    }
  });
  it('uses the widest role when someone has several (PRM-5)', () => {
    expect(editingRole(user, inProject('member', { roles: ['assignee'], leadsTeam: true }))).toBe('teamLead');
    expect(editingRole(user, inProject('manager', { roles: ['owner', 'assignee'] }))).toBe('owner');
  });
  it('lets assignees, watchers and unassigned members only view (PRM-6)', () => {
    for (const task of [inProject('member', { roles: ['assignee'] }), inProject('member', { roles: ['watcher'] }), inProject('member')]) {
      expect(allowedTaskActions(user, task)).toEqual(['task.view']);
    }
  });
  it('shows a private task outside the project only to the people named in it (RACI-3, PRJ-3)', () => {
    expect(allowedTaskActions(user, { ...outside, roles: ['watcher'] })).toEqual(['task.view']);
    expect(allowedTaskActions(user, outside)).toEqual([]);
    expect(allowedTaskActions({ ...user, systemRole: 'admin' }, outside)).toEqual([]);
    expect(allowedTaskActions(user, { ...outside, project: { ...outside.project, visibility: 'org' } })).toEqual(['task.view']);
  });
  it('shows a consultant only tasks they are named in, never to edit (PRJ-7)', () => {
    expect(allowedTaskActions(user, inProject('consultant'))).toEqual([]);
    expect(allowedTaskActions(user, inProject('consultant', { roles: ['watcher'] }))).toEqual(['task.view']);
    expect(allowedTaskActions(user, inProject('consultant', { roles: ['owner'] }))).toEqual(['task.view']);
  });
  it('is read-only in an archived project, and closed to guests and disabled users', () => {
    const owned = inProject('manager', { roles: ['owner'] });
    expect(allowedTaskActions(user, { ...owned, project: { ...owned.project, archived: true } })).toEqual(['task.view']);
    expect(allowedTaskActions({ ...user, systemRole: 'guest' }, owned)).toEqual([]);
    expect(allowedTaskActions({ ...user, status: 'disabled' }, owned)).toEqual([]);
  });
  it('spots a person who is both assignee and watcher (RACI-4)', () => {
    expect(peopleOverlap(['a', 'b'], ['b'])).toBe(true);
    expect(peopleOverlap(['a'], ['b'])).toBe(false);
  });
});

describe('task dates', () => {
  const org = { timezone: 'Asia/Jerusalem', workEnd: '18:00' };
  const task = { status: 'prog', dueDate: '2026-12-23' } as const;
  it('is late from the end of the working day of its due date', () => {
    expect(isOverdue(task, org, new Date('2026-12-23T15:59:00Z'))).toBe(false);
    expect(isOverdue(task, org, new Date('2026-12-23T16:00:00Z'))).toBe(true);
    expect(isOverdue(task, org, new Date('2026-12-22T23:30:00Z'))).toBe(false);
    expect(isOverdue(task, org, new Date('2026-12-24T05:00:00Z'))).toBe(true);
  });
  it('is never late once completed', () => {
    expect(isOverdue({ ...task, status: 'done' }, org, new Date('2027-01-01T00:00:00Z'))).toBe(false);
  });
  it('keeps completed tasks in the short column for 14 days (BRD-6)', () => {
    const now = new Date('2026-12-23T12:00:00Z');
    expect(isRecentlyDone('2026-12-09T12:00:00Z', now)).toBe(true);
    expect(isRecentlyDone('2026-12-09T11:59:59Z', now)).toBe(false);
  });
});
