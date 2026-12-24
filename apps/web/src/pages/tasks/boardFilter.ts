import type { TaskCard } from '@taskflow/contracts';
import { isRecentlyDone, type TaskStatus } from '@taskflow/domain';

/** BRD-4. Kept in the address, so a link opens the board with the same filter. "Mine" is whoever opens the link. */
export interface BoardFilter {
  mine: 'owner' | 'assignee' | null;
  person: string | null;
  milestone: string | null;
}

export function readFilter(params: URLSearchParams): BoardFilter {
  const mine = params.get('mine');
  return { mine: mine === 'owner' || mine === 'assignee' ? mine : null, person: params.get('person'), milestone: params.get('milestone') };
}

const isAssignee = (task: TaskCard, id: string) => task.assignees.some((p) => p.id === id);

export function filterTasks(tasks: readonly TaskCard[], filter: BoardFilter, meId: string): TaskCard[] {
  return tasks.filter((task) =>
    (filter.mine !== 'owner' || task.owner.id === meId)
    && (filter.mine !== 'assignee' || isAssignee(task, meId))
    && (!filter.person || task.owner.id === filter.person || isAssignee(task, filter.person))
    && (!filter.milestone || task.milestone?.id === filter.milestone));
}

/** A column in display order: late first, then by due date; completed tasks from the latest. `hidden` counts older completed ones (BRD-6). */
export function columnTasks(tasks: readonly TaskCard[], status: TaskStatus, showAllDone: boolean, now: Date): { shown: TaskCard[]; hidden: number; total: number } {
  const all = tasks.filter((task) => task.status === status);
  if (status !== 'done') {
    const shown = all.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.dueDate.localeCompare(b.dueDate));
    return { shown, hidden: 0, total: all.length };
  }
  all.sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));
  const shown = showAllDone ? all : all.filter((task) => !task.completedAt || isRecentlyDone(task.completedAt, now));
  return { shown, hidden: all.length - shown.length, total: all.length };
}
