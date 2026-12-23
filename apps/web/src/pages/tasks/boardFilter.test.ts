import { describe, expect, it } from 'vitest';
import type { TaskCard } from '@taskflow/contracts';
import { columnTasks, filterTasks, readFilter } from './boardFilter';

const [me, dana] = [{ id: 'me', name: 'Me' }, { id: 'dana', name: 'Dana' }];
const card = (id: string, change: Partial<TaskCard> = {}): TaskCard => ({
  id, key: id, title: id, status: 'todo', dueDate: '2026-12-30', overdue: false, completedAt: null, owner: dana, assignees: [], milestone: null, ...change,
});
const ids = (tasks: TaskCard[]) => tasks.map((t) => t.id);

describe('board filters (BRD-4)', () => {
  const tasks = [
    card('mine', { owner: me }), card('doing', { assignees: [me] }), card('other', { milestone: { id: 'm1', name: 'Beta' } }),
  ];
  const filtered = (query: string) => ids(filterTasks(tasks, readFilter(new URLSearchParams(query)), 'me'));
  it('reads the filter from the address', () => {
    expect(filtered('')).toEqual(['mine', 'doing', 'other']);
    expect(filtered('mine=owner')).toEqual(['mine']);
    expect(filtered('mine=assignee')).toEqual(['doing']);
    expect(filtered('person=dana')).toEqual(['doing', 'other']);
    expect(filtered('person=me')).toEqual(['mine', 'doing']);
    expect(filtered('person=dana&milestone=m1')).toEqual(['other']);
    expect(filtered('mine=nonsense')).toHaveLength(3);
  });
});

describe('board columns (BRD-1, BRD-6)', () => {
  const now = new Date('2026-12-23T12:00:00Z');
  it('puts late tasks first, then sorts by due date', () => {
    const tasks = [card('far', { dueDate: '2027-02-01' }), card('near'), card('late', { dueDate: '2026-12-01', overdue: true }), card('x', { status: 'prog' })];
    expect(ids(columnTasks(tasks, 'todo', false, now).shown)).toEqual(['late', 'near', 'far']);
  });
  it('shows the last 14 days of completed tasks, latest first, and counts them all', () => {
    const done = (id: string, completedAt: string) => card(id, { status: 'done', completedAt });
    const tasks = [done('old', '2026-11-01T10:00:00Z'), done('b', '2026-12-10T10:00:00Z'), done('a', '2026-12-20T10:00:00Z')];
    expect(columnTasks(tasks, 'done', false, now)).toMatchObject({ hidden: 1, total: 3, shown: [{ id: 'a' }, { id: 'b' }] });
    expect(ids(columnTasks(tasks, 'done', true, now).shown)).toEqual(['a', 'b', 'old']);
  });
});
