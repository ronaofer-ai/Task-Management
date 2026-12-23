import { describe, expect, it } from 'vitest';
import { allowedProjectActions, allowedProjectListActions, completionPercent, keepsManager, nextMilestone, todayIn } from './projects.js';

const admin = { id: 'a1', systemRole: 'admin', status: 'active' } as const;
const user = { id: 'u1', systemRole: 'user', status: 'active' } as const;
const project = { visibility: 'private', archived: false, role: null } as const;

describe('project permissions', () => {
  it('lets system admins and current project managers create projects (PRJ-1)', () => {
    expect(allowedProjectListActions(admin, false)).toEqual(['project.create']);
    expect(allowedProjectListActions(user, true)).toEqual(['project.create']);
    expect(allowedProjectListActions(user, false)).toEqual([]);
    expect(allowedProjectListActions({ ...user, systemRole: 'guest' }, true)).toEqual([]);
  });
  it('hides a private project from everyone outside it, admins included (PRJ-3)', () => {
    expect(allowedProjectActions(user, project)).toEqual([]);
    expect(allowedProjectActions(admin, project)).toEqual([]);
  });
  it('opens an org project to every employee, to view only', () => {
    expect(allowedProjectActions(user, { ...project, visibility: 'org' })).toEqual(['project.view']);
    expect(allowedProjectActions({ ...user, systemRole: 'guest' }, { ...project, visibility: 'org' })).toEqual([]);
    expect(allowedProjectActions({ ...user, status: 'disabled' }, { ...project, visibility: 'org' })).toEqual([]);
  });
  it('gives settings to managers only', () => {
    expect(allowedProjectActions(user, { ...project, role: 'manager' })).toEqual([
      'project.view', 'project.createTask', 'project.viewSettings', 'project.edit', 'project.archive',
    ]);
    expect(allowedProjectActions(user, { ...project, role: 'member' })).toEqual(['project.view', 'project.createTask']);
    expect(allowedProjectActions(user, { ...project, role: 'consultant' })).toEqual(['project.view']);
  });
  it('makes an archived project read-only, and lets a manager restore it (PRJ-6)', () => {
    expect(allowedProjectActions(user, { ...project, archived: true, role: 'manager' })).toEqual([
      'project.view', 'project.viewSettings', 'project.restore',
    ]);
    expect(allowedProjectActions(user, { ...project, archived: true, role: 'member' })).toEqual(['project.view']);
  });
  it('does not count a disabled manager as the one who stays', () => {
    const members = [
      { id: 'u1', role: 'manager', disabled: false },
      { id: 'u2', role: 'manager', disabled: true },
      { id: 'u3', role: 'member', disabled: false },
    ] as const;
    expect(keepsManager(members, 'u1')).toBe(false);
    expect(keepsManager(members, 'u2')).toBe(true);
  });
});

describe('milestones and progress', () => {
  it('rounds the completed share and handles no tasks', () => {
    expect(completionPercent(0, 0)).toBe(0);
    expect(completionPercent(2, 3)).toBe(67);
  });
  it('takes today from the organization time zone', () => {
    const now = new Date('2026-12-22T22:30:00Z');
    expect(todayIn('Asia/Jerusalem', now)).toBe('2026-12-23');
    expect(todayIn('UTC', now)).toBe('2026-12-22');
  });
  it('picks the closest milestone that has not passed', () => {
    const list = [{ dueDate: '2027-02-01' }, { dueDate: '2026-12-22' }, { dueDate: '2026-12-01' }];
    expect(nextMilestone(list, '2026-12-22')).toEqual({ dueDate: '2026-12-22' });
    expect(nextMilestone(list, '2027-03-01')).toBeNull();
  });
});
