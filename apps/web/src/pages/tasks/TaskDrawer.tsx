import { useState } from 'react';
import { Link } from 'react-router';
import * as Dialog from '@radix-ui/react-dialog';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { TASK_DESCRIPTION_MAX, TASK_TITLE_MAX, type Task, type TaskOptions } from '@taskflow/contracts';
import { EmptyState, Icon, Phase } from '@taskflow/ui';
import { ApiError } from '../../lib/api';
import { formatDate } from '../../lib/dates';
import { useTask, useTaskOptions, useUpdateTask } from '../../lib/tasks';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { projectColor, ProjectKey } from '../projects/parts';
import { AlertField } from './AlertField';
import { Drawer } from './Drawer';
import { DueDateDialog } from './DueDateDialog';
import { HistoryTab } from './HistoryTab';
import { DueChip, PersonChip, Row, StatusBadge, useAlertLabel } from './parts';
import { PeoplePicker, toggled } from './PeoplePicker';
import { useDraft } from './useDraft';

const NO_OPTIONS: TaskOptions = { people: [], milestones: [] };

function CloseButton() {
  const { t } = useTranslation();
  return <Dialog.Close className="btn sm icon ghost" aria-label={t('common.close')}><Icon name="x" size="s" /></Dialog.Close>;
}

type Save = ReturnType<typeof useUpdateTask>['mutate'];

function Top({ task }: { task: Task }) {
  const { t } = useTranslation();
  const toast = useToast();
  const { project } = task;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/tasks/${task.id}`);
      toast(t('tasks.linkCopied'));
    } catch {
      toast(t('tasks.linkNotCopied'), 'error');
    }
  };
  return (
    <div className="dr-top" style={projectColor(project)}>
      <ProjectKey project={{ color: project.color, key: task.key.split('-')[0]! }} small />
      {project.canOpen ? <Link to={`/projects/${project.id}`} style={{ color: 'var(--muted)' }}>{project.name}</Link> : <span>{project.name}</span>}
      <span aria-hidden="true">/</span>
      <span className="key" dir="ltr" style={{ fontSize: 12.5 }}>{task.key}</span>
      <span className="spacer" />
      <button type="button" className="btn sm icon ghost" aria-label={t('tasks.copyLink')} title={t('tasks.copyLink')} onClick={() => void copy()}><Icon name="copy" size="s" /></button>
      <CloseButton />
    </div>
  );
}

function TitleField({ task, save }: { task: Task; save: Save }) {
  const { t } = useTranslation();
  const toast = useToast();
  const draft = useDraft(task.title, (next) => {
    const title = next.trim();
    if (!title) toast(t('tasks.errors.titleRequired'), 'error');
    else if (title !== task.title) save({ change: { title }, message: t('tasks.saved') });
  });
  return <input className="ttl-in" maxLength={TASK_TITLE_MAX} aria-label={t('tasks.titleLabel')} {...draft} />;
}

function People({ task, options, canEdit, save }: { task: Task; options: TaskOptions; canEdit: boolean; save: Save }) {
  const { t } = useTranslation();
  const ids = { assignees: task.assignees.map((p) => p.id), watchers: task.watchers.map((p) => p.id) };
  const toggle = (field: 'assignees' | 'watchers', id: string) =>
    save({
      change: (latest) => {
        const next = toggled(latest[field].map((p) => p.id), id);
        return field === 'assignees' ? { assigneeIds: next } : { watcherIds: next };
      },
      message: t('tasks.saved'),
    });
  return (
    <section className="sect" aria-label={t('tasks.assignment')}>
      <h3><Icon name="users" size="xs" />{t('tasks.assignment')}</h3>
      <div className="kv">
        <span className="kv-l"><Icon name="star" size="xs" />{t('tasks.owner')}</span>
        <div className="people" role="group" aria-label={t('tasks.owner')}>
          <PersonChip person={task.owner} owner />
          {canEdit ? (
            <PeoplePicker role="owner" people={options.people} selected={[task.owner.id]} onPick={(p) => save({ change: { ownerId: p.id }, message: t('tasks.handedOver', { name: p.name }) })}>
              <button type="button" className="btn sm ghost" aria-label={t('tasks.changeOwner')}>{t('tasks.change')}</button>
            </PeoplePicker>
          ) : null}
        </div>
        {(['assignees', 'watchers'] as const).map((field) => (
          <PeopleRow key={field} task={task} field={field} options={options} canEdit={canEdit} ids={ids} onToggle={(id) => toggle(field, id)} />
        ))}
      </div>
    </section>
  );
}

function PeopleRow({ task, field, options, canEdit, ids, onToggle }: {
  task: Task;
  field: 'assignees' | 'watchers';
  options: TaskOptions;
  canEdit: boolean;
  ids: { assignees: string[]; watchers: string[] };
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();
  const assignees = field === 'assignees';
  return (
    <>
      <span className="kv-l"><Icon name={assignees ? 'checklist' : 'eye'} size="xs" />{t(`tasks.${field}`)}</span>
      <div className="people" role="group" aria-label={t(`tasks.${field}`)}>
        {task[field].map((p) => <PersonChip key={p.id} person={p} onRemove={canEdit ? () => onToggle(p.id) : undefined} />)}
        {!task[field].length ? <span className="muted sm">{t('tasks.none')}</span> : null}
        {canEdit ? (
          <PeoplePicker role={assignees ? 'assignee' : 'watcher'} people={options.people} selected={ids[field]} conflicting={assignees ? ids.watchers : ids.assignees} onPick={(p) => onToggle(p.id)}>
            <button type="button" className="addp" aria-label={t(assignees ? 'tasks.addAssignees' : 'tasks.addWatchers')}><Icon name="plus" size="s" /></button>
          </PeoplePicker>
        ) : null}
      </div>
    </>
  );
}

function StartDate({ task, save }: { task: Task; save: Save }) {
  const { t } = useTranslation();
  const toast = useToast();
  const draft = useDraft(task.startDate, (startDate) => {
    if (!startDate) return;
    if (startDate > task.dueDate) toast(t('tasks.errors.DATES_ORDER'), 'error');
    else save({ change: { startDate }, message: t('tasks.saved') });
  });
  return <input id="task-start" type="date" className="inp sm" style={{ width: 170 }} max={task.dueDate} {...draft} />;
}

function Schedule({ task, options, save }: { task: Task; options: TaskOptions; save: Save }) {
  const { t, i18n } = useTranslation();
  const alertLabel = useAlertLabel();
  const [changingDue, setChangingDue] = useState(false);
  const can = (action: Task['allowedActions'][number]) => task.allowedActions.includes(action);
  const { alertPointPct } = task.project;
  // The current one is offered even before the list arrives.
  const milestones = task.milestone && !options.milestones.some((m) => m.id === task.milestone!.id) ? [task.milestone, ...options.milestones] : options.milestones;
  return (
    <section className="sect" aria-label={t('tasks.schedule')}>
      <h3><Icon name="cal" size="xs" />{t('tasks.schedule')}</h3>
      <div className="kv">
        {can('task.editDetails') ? (
          <Row label={t('tasks.startDate')} htmlFor="task-start"><div><StartDate task={task} save={save} /></div></Row>
        ) : (
          <><span className="kv-l">{t('tasks.startDate')}</span><div>{formatDate(task.startDate, i18n.language)}</div></>
        )}
        <span className="kv-l">{t('tasks.dueDate')}</span>
        <div className="row-flex">
          <DueChip task={task} />
          {can('task.changeDueDate') ? (
            <>
              <button type="button" className="btn sm" onClick={() => setChangingDue(true)}><Icon name="edit" size="s" />{t('tasks.changeDue')}</button>
              <span className="hint">{t('tasks.dueHint')}</span>
            </>
          ) : task.project.archived ? null : (
            <span className="chip"><Icon name="lock" size="xs" />{t('tasks.dueLocked')}</span>
          )}
        </div>
        {can('task.changeAlertPoint') ? (
          <Row label={<>{t('tasks.alertPoint')}<Phase label={t('common.phase', { n: 2 })} /></>} htmlFor="task-alert">
            <AlertField id="task-alert" value={task.alert} projectPct={alertPointPct} onChange={(alert) => save({ change: { alert }, message: t('tasks.saved') })} />
          </Row>
        ) : (
          <><span className="kv-l">{t('tasks.alertPoint')}<Phase label={t('common.phase', { n: 2 })} /></span><div><span className="chip">{alertLabel(task.alert, alertPointPct)}</span></div></>
        )}
        <span className="kv-l">{t('tasks.deferCount')}</span>
        <div className="row-flex"><span className={`chip ${task.deferCount ? 'warn' : ''}`}>{task.deferCount}</span><span className="hint">{t('tasks.deferHint')}</span></div>
        {can('task.editDetails') ? (
          <Row label={t('tasks.milestone')} htmlFor="task-milestone">
            <div>
              <select id="task-milestone" className="inp sm" style={{ width: 'auto', maxWidth: '100%' }} value={task.milestone?.id ?? ''} onChange={(e) => save({ change: { milestoneId: e.target.value || null }, message: t('tasks.saved') })}>
                <option value="">{t('tasks.none')}</option>
                {milestones.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
            </div>
          </Row>
        ) : (
          <><span className="kv-l">{t('tasks.milestone')}</span><div>{task.milestone ? <span className="chip"><Icon name="flag" size="xs" />{task.milestone.name}</span> : t('tasks.none')}</div></>
        )}
      </div>
      {changingDue ? (
        <DueDateDialog task={task} onClose={() => setChangingDue(false)} onSave={(dueDate, reason) => save({ change: { dueDate, reason }, message: t('tasks.saved') })} />
      ) : null}
    </section>
  );
}

function Description({ task, save }: { task: Task; save: Save }) {
  const { t } = useTranslation();
  const toast = useToast();
  const draft = useDraft(task.description, (next, startedFrom) => {
    const description = next.trim();
    // Somebody else saved another text while this one was being written: do not overwrite it silently.
    if (startedFrom !== task.description) toast(t('tasks.errors.CONFLICT'), 'error');
    else if (description !== task.description) save({ change: { description }, message: t('tasks.saved') });
  });
  if (!task.allowedActions.includes('task.editDetails')) {
    return task.description ? <div className="longtext">{task.description}</div> : <div className="muted sm">{t('tasks.noDescription')}</div>;
  }
  return (
    <div className="field">
      <textarea className="inp" rows={5} maxLength={TASK_DESCRIPTION_MAX} placeholder={t('tasks.descriptionPlaceholder')} aria-label={t('tasks.description')} aria-describedby="task-desc-hint" {...draft} />
      <span className="hint" id="task-desc-hint">{t('tasks.descriptionHint')}</span>
    </div>
  );
}

function Banner({ task }: { task: Task }) {
  const { t } = useTranslation();
  const text =
    task.project.archived ? 'archivedBanner'
    : task.allowedActions.includes('task.editDetails') || task.myRoles.includes('assignee') ? null
    : task.myRoles.includes('watcher') ? 'watcherBanner'
    : 'viewerBanner';
  if (!text) return null;
  return (
    <div className="banner neutral">
      <Icon name={task.project.archived ? 'archive' : 'eye'} size="s" />
      <div className="grow">{t(`tasks.${text}`)}</div>
    </div>
  );
}

function Content({ task }: { task: Task }) {
  const { t, i18n } = useTranslation();
  const { mutate: save } = useUpdateTask(task.id);
  const [tab, setTab] = useState('description');
  const tabClass = (name: string) => `tab ${tab === name ? 'on' : ''}`;
  const canEdit = task.allowedActions.includes('task.editDetails');
  const options = useTaskOptions(task.id, task.allowedActions.includes('task.changePeople')).data ?? NO_OPTIONS;
  return (
    <>
      <div className="dr-h">
        <Top task={task} />
        <Dialog.Title className={canEdit ? 'sr' : 'ttl-in'}>{task.title}</Dialog.Title>
        {canEdit ? <TitleField task={task} save={save} /> : null}
        <div className="dr-acts"><StatusBadge status={task.status} /></div>
      </div>
      <div className="dr-b">
        <Banner task={task} />
        <People task={task} options={options} canEdit={task.allowedActions.includes('task.changePeople')} save={save} />
        <Schedule task={task} options={options} save={save} />
        <Tabs.Root value={tab} onValueChange={setTab} dir={i18n.dir()}>
          <Tabs.List className="tabs" aria-label={t('tasks.tabs')}>
            <Tabs.Trigger value="description" className={tabClass('description')}><Icon name="checklist" size="s" />{t('tasks.description')}</Tabs.Trigger>
            <Tabs.Trigger value="history" className={tabClass('history')}><Icon name="clock" size="s" />{t('tasks.history')}</Tabs.Trigger>
          </Tabs.List>
          <Tabs.Content value="description"><Description task={task} save={save} /></Tabs.Content>
          <Tabs.Content value="history"><HistoryTab task={task} /></Tabs.Content>
        </Tabs.Root>
      </div>
    </>
  );
}

/** Screen 8. Status changes arrive in Milestone 6, subtasks and comments in Milestone 7. */
export function TaskDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const { data, error } = useTask(id);
  const status = error instanceof ApiError ? error.status : null;
  // After handing a task over, a team lead may no longer see it.
  const hidden = status === 403 || (data && !data.allowedActions.includes('task.view'));
  return (
    <Drawer onClose={onClose}>
      {data && !error && !hidden ? <Content key={data.id} task={data} /> : (
        <>
          <div className="dr-h"><div className="dr-top"><Dialog.Title className="sr">{t('tasks.titleLabel')}</Dialog.Title><span className="spacer" /><CloseButton /></div></div>
          <div className="dr-b">
            {hidden ? <EmptyState icon="lock" title={t('tasks.noAccess')} sub={t('tasks.noAccessSub')} />
              : status === 404 ? <EmptyState icon="checklist" title={t('tasks.notFound')} />
              : error ? <div role="alert">{errorText(error)}</div>
              : <div className="muted" role="status">{t('common.loading')}</div>}
          </div>
        </>
      )}
    </Drawer>
  );
}
