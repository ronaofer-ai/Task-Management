import { useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { TASK_TITLE_MAX, type Project, type TaskCard } from '@taskflow/contracts';
import { NEW_TASK_STATUSES, TASK_STATUSES, type TaskStatus } from '@taskflow/domain';
import { Avatar, EmptyState, Icon, type IconName } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { dayFromToday, formatShortDate } from '../../lib/dates';
import { useMe } from '../../lib/session';
import { useBoard, useCreateTask } from '../../lib/tasks';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { columnTasks, filterTasks, readFilter } from '../tasks/boardFilter';
import { NewTaskDrawer } from '../tasks/NewTaskDrawer';
import { DueChip } from '../tasks/parts';
import { TaskDrawer } from '../tasks/TaskDrawer';
import { useOpenProject } from './ProjectLayout';

type NewTaskStatus = (typeof NEW_TASK_STATUSES)[number];
const canStartIn = (status: TaskStatus): status is NewTaskStatus => (NEW_TASK_STATUSES as readonly TaskStatus[]).includes(status);
const MAX_ASSIGNEES = 3;

/** The board's address: the filter, and which drawer is open. */
function useBoardParams() {
  const [params, setParams] = useSearchParams();
  const withChange = (change: Record<string, string | null>, from = params) => {
    const next = new URLSearchParams(from);
    for (const [name, value] of Object.entries(change)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    return next;
  };
  // From the address as it is now: `params` may be a render behind, and a quick second change would undo the first.
  const set = (change: Record<string, string | null>) =>
    setParams(withChange(change, new URLSearchParams(window.location.search)), { replace: true });
  return { params, withChange, set };
}
type BoardParams = ReturnType<typeof useBoardParams>;

/** BRD-2. The title is a link that covers the card, so it opens on click and from the keyboard. */
function Card({ task, href }: { task: TaskCard; href: string }) {
  const { t } = useTranslation();
  const assignees = task.assignees.filter((p) => p.id !== task.owner.id);
  const people = [t('tasks.peopleOnCard', { owner: task.owner.name })];
  if (task.assignees.length) people.push(t('tasks.assigneesOnCard', { names: task.assignees.map((p) => p.name).join(', ') }));
  return (
    <article className="tcard">
      <div className="k"><span className="key" dir="ltr">{task.key}</span></div>
      <h3 className="ttl"><Link to={href}>{task.title}</Link></h3>
      <div className="meta">
        <DueChip task={task} />
        <div className="avs" title={people.join('\n')}>
          <span className="sr">{people.join('. ')}</span>
          <Avatar name={task.owner.name} size="s" crown />
          {assignees.slice(0, MAX_ASSIGNEES).map((p) => <Avatar key={p.id} name={p.name} size="s" />)}
          {assignees.length > MAX_ASSIGNEES ? <span className="more" aria-hidden="true">+{assignees.length - MAX_ASSIGNEES}</span> : null}
        </div>
      </div>
    </article>
  );
}

/** TSK-2: a title and a due date, both required. Enter creates in this column, Escape cancels. */
function QuickCreate({ projectId, status, onClose }: { projectId: string; status: NewTaskStatus; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const create = useCreateTask(projectId);
  const toast = useToast();
  const errorText = useErrorText();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [errors, setErrors] = useState<{ title?: string; due?: string }>({});
  const today = dayFromToday();
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (create.isPending) return;
    const due = !dueDate ? 'tasks.errors.dueRequired' : dueDate < today ? 'tasks.errors.DATES_ORDER' : null;
    setErrors({ ...(title.trim() ? {} : { title: t('tasks.errors.titleRequired') }), ...(due ? { due: t(due) } : {}) });
    if (!title.trim() || due) return;
    create.mutate({ title, status, dueDate }, {
      onSuccess: (task) => {
        toast(t('tasks.quickCreated', { key: task.key, date: formatShortDate(task.dueDate, i18n.language) }));
        onClose();
      },
      onError: (error) => toast(errorText(error), 'error'),
    });
  };
  return (
    <form className="qadd" noValidate onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') onClose(); }}>
      <input
        autoFocus
        autoComplete="off"
        value={title}
        maxLength={TASK_TITLE_MAX}
        readOnly={create.isPending}
        required
        placeholder={t('tasks.quickPlaceholder')}
        aria-label={t('tasks.quickTitle')}
        aria-invalid={!!errors.title}
        aria-describedby={errors.title ? 'quick-title-err quick-hint' : 'quick-hint'}
        onChange={(e) => setTitle(e.target.value)}
      />
      <FieldError id="quick-title-err">{errors.title}</FieldError>
      <label htmlFor="quick-due">{t('tasks.dueDate')}<span className="req" aria-hidden="true">*</span></label>
      <div className="qrow">
        <input
          id="quick-due"
          type="date"
          className={`inp sm ${errors.due ? 'bad' : ''}`}
          value={dueDate}
          min={today}
          readOnly={create.isPending}
          required
          aria-invalid={!!errors.due}
          aria-describedby={errors.due ? 'quick-due-err' : undefined}
          onChange={(e) => setDueDate(e.target.value)}
        />
        <button type="submit" className="btn sm primary" disabled={create.isPending}>{t('tasks.quickSubmit')}</button>
      </div>
      <FieldError id="quick-due-err">{errors.due}</FieldError>
      <small id="quick-hint">{t('tasks.quickHint')}</small>
    </form>
  );
}

function Filters({ project, board }: { project: Project; board: BoardParams }) {
  const { t } = useTranslation();
  const filter = readFilter(board.params);
  const quick = (mine: string | null, label: string, icon?: IconName) => (
    <button type="button" className={`fchip ${filter.mine === mine ? 'on' : ''}`} aria-pressed={filter.mine === mine} onClick={() => board.set({ mine })}>
      {icon ? <Icon name={icon} size="xs" /> : null}{label}
    </button>
  );
  const select = (param: 'person' | 'milestone', label: string, all: string, items: { id: string; name: string }[]) => (
    <select className="inp sm" style={{ width: 'auto', maxWidth: '100%' }} aria-label={label} value={filter[param] ?? ''} onChange={(e) => board.set({ [param]: e.target.value })}>
      <option value="">{all}</option>
      {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  );
  return (
    <div className="toolbar" role="group" aria-label={t('tasks.filters')}>
      {quick(null, t('tasks.filterAll'))}
      {quick('owner', t('tasks.filterOwner'), 'star')}
      {quick('assignee', t('tasks.filterAssignee'), 'user')}
      {select('person', t('tasks.byPerson'), t('tasks.allPeople'), project.members)}
      {select('milestone', t('tasks.byMilestone'), t('tasks.allMilestones'), project.milestones)}
      {filter.mine || filter.person || filter.milestone ? (
        <button type="button" className="btn sm ghost" onClick={() => board.set({ mine: null, person: null, milestone: null })}><Icon name="x" size="s" />{t('tasks.clearFilters')}</button>
      ) : null}
    </div>
  );
}

function Columns({ project, tasks, board }: { project: Project; tasks: TaskCard[]; board: BoardParams }) {
  const { t } = useTranslation();
  const [mobileColumn, setMobileColumn] = useState<TaskStatus>('todo');
  const [adding, setAdding] = useState<TaskStatus | null>(null);
  const [allDone, setAllDone] = useState(false);
  const canCreate = project.allowedActions.includes('project.createTask');
  const now = new Date();
  const columns = TASK_STATUSES.map((status) => ({ status, ...columnTasks(tasks, status, allDone, now) }));
  return (
    <>
      <div className="coltabs" role="group" aria-label={t('tasks.columnTabs')}>
        {columns.map(({ status, total }) => (
          <button key={status} type="button" className={`fchip ${mobileColumn === status ? 'on' : ''}`} aria-pressed={mobileColumn === status} onClick={() => setMobileColumn(status)}>
            {t(`tasks.statuses.${status}`)} <span className="count">{total}</span>
          </button>
        ))}
      </div>
      <div className="boardwrap">
        <div className="board">
          {columns.map(({ status, shown, hidden, total }) => {
            const name = t(`tasks.columns.${status}`);
            return (
              <section key={status} className={`col ${mobileColumn === status ? 'mon' : ''}`} style={{ '--c': `var(--st-${status})` } as CSSProperties} aria-label={name}>
                <div className="colh">
                  <span className="bar" />
                  <h2 className="nm">{name}</h2>
                  <span className="count">{total}</span>
                  {canCreate && canStartIn(status) ? (
                    <button type="button" className="btn sm icon ghost add" aria-label={t('tasks.quickCreate', { column: name })} title={t('tasks.quickCreate', { column: name })} onClick={() => setAdding(status)}><Icon name="plus" size="s" /></button>
                  ) : null}
                </div>
                {adding === status && canStartIn(status) ? <QuickCreate projectId={project.id} status={status} onClose={() => setAdding(null)} /> : null}
                {shown.map((task) => <Card key={task.id} task={task} href={`?${board.withChange({ task: task.id }).toString()}`} />)}
                {!shown.length && adding !== status ? <div className="colempty">{t(hidden ? 'tasks.noRecentDone' : 'tasks.noTasks')}</div> : null}
                {status === 'done' && (hidden || allDone) ? (
                  <button type="button" className="colmore" onClick={() => setAllDone(!allDone)}>{allDone ? t('tasks.showRecentDone') : t('tasks.showAllDone', { n: hidden })}</button>
                ) : null}
              </section>
            );
          })}
        </div>
      </div>
    </>
  );
}

/** Screen 7. Dragging between columns arrives in Milestone 6. */
export function BoardPage() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const project = useOpenProject();
  const me = useMe().data!;
  const board = useBoardParams();
  const { data, error } = useBoard(project.id);
  const canCreate = project.allowedActions.includes('project.createTask');
  const consultant = project.myRole === 'consultant';
  const openTask = board.params.get('task');

  const content = () => {
    if (error) return <div className="page" role="alert">{errorText(error)}</div>;
    if (!data) return <div className="page muted" role="status">{t('common.loading')}</div>;
    if (data.tasks.length) {
      return (
        <>
          <Filters project={project} board={board} />
          <Columns project={project} tasks={filterTasks(data.tasks, readFilter(board.params), me.id)} board={board} />
        </>
      );
    }
    return (
      <div className="page" style={{ paddingTop: 18 }}>
        <div className="card">
          <EmptyState
            icon="board"
            title={t(consultant ? 'projects.boardConsultant' : 'projects.boardEmpty')}
            sub={t(consultant ? 'projects.boardConsultantSub' : 'projects.boardEmptySub')}
            action={canCreate ? <button type="button" className="btn primary" onClick={() => board.set({ new: '1' })}><Icon name="plus" size="s" />{t('projects.firstTask')}</button> : null}
          />
        </div>
      </div>
    );
  };

  return (
    <>
      {content()}
      {openTask ? <TaskDrawer key={openTask} id={openTask} onClose={() => board.set({ task: null })} />
        : board.params.has('new') && canCreate ? <NewTaskDrawer project={project} onClose={() => board.set({ new: null })} onCreated={() => board.set({ new: null })} />
        : null}
    </>
  );
}
