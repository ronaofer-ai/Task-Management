import { useState, type FormEvent } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { useTranslation } from 'react-i18next';
import { createTaskSchema, TASK_DESCRIPTION_MAX, TASK_TITLE_MAX, type AlertPoint, type Project, type Task } from '@taskflow/contracts';
import { Icon, Phase } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { dayFromToday } from '../../lib/dates';
import { useMe } from '../../lib/session';
import { useCreateTask, useNewTaskOptions } from '../../lib/tasks';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { AlertField } from './AlertField';
import { Drawer } from './Drawer';
import { PersonChip, Row } from './parts';
import { PeoplePicker, toggled } from './PeoplePicker';

/** Screen 8 in create mode: three required fields on top, the rest folded (TSK-1). */
export function NewTaskDrawer({ project, onClose, onCreated }: { project: Project; onClose: () => void; onCreated: (task: Task) => void }) {
  const { t } = useTranslation();
  const me = useMe().data!;
  const options = useNewTaskOptions(project.id).data;
  const create = useCreateTask(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const [title, setTitle] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [startDate, setStartDate] = useState(() => dayFromToday());
  const [ownerId, setOwnerId] = useState(me.id);
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);
  const [watcherIds, setWatcherIds] = useState<string[]>([]);
  const [milestoneId, setMilestoneId] = useState('');
  const [alert, setAlert] = useState<AlertPoint | null>(null);
  const [description, setDescription] = useState('');
  const [more, setMore] = useState(false);
  const [errors, setErrors] = useState<{ title?: string; due?: string }>({});

  const people = options?.people ?? [];
  const nameOf = (id: string) => people.find((p) => p.id === id) ?? { id, name: id === me.id ? me.name : '' };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = createTaskSchema.safeParse({
      title, dueDate, ownerId, assigneeIds, watcherIds, alert, description, milestoneId: milestoneId || null, ...(startDate ? { startDate } : {}),
    });
    const bad = new Set(parsed.error?.issues.map((i) => i.path[0]));
    const due = bad.has('dueDate') ? 'tasks.errors.dueRequired' : dueDate < startDate ? 'tasks.errors.DATES_ORDER' : null;
    setErrors({ ...(bad.has('title') ? { title: t('tasks.errors.titleRequired') } : {}), ...(due ? { due: t(due) } : {}) });
    if (!parsed.success || due) return;
    create.mutate(parsed.data, {
      onSuccess: (task) => {
        toast(t('tasks.created', { key: task.key }));
        onCreated(task);
      },
      onError: (error) => toast(errorText(error), 'error'),
    });
  };

  const list = (field: 'assignees' | 'watchers') => {
    const assignees = field === 'assignees';
    const ids = assignees ? assigneeIds : watcherIds;
    const toggle = (id: string) => (assignees ? setAssigneeIds : setWatcherIds)((current) => toggled(current, id));
    return (
      <>
        <span className="kv-l"><Icon name={assignees ? 'checklist' : 'eye'} size="xs" />{t(`tasks.${field}`)}</span>
        <div className="people" role="group" aria-label={t(`tasks.${field}`)}>
          {ids.map((id) => <PersonChip key={id} person={nameOf(id)} onRemove={() => toggle(id)} />)}
          <PeoplePicker role={assignees ? 'assignee' : 'watcher'} people={people} selected={ids} conflicting={assignees ? watcherIds : assigneeIds} onPick={(p) => toggle(p.id)}>
            <button type="button" className="addp" aria-label={t(assignees ? 'tasks.addAssignees' : 'tasks.addWatchers')}><Icon name="plus" size="s" /></button>
          </PeoplePicker>
        </div>
      </>
    );
  };

  return (
    <Drawer onClose={onClose} keepOpenOnOutsideClick>
      <form onSubmit={submit} noValidate style={{ display: 'contents' }}>
        <div className="dr-h">
          <div className="dr-top">
            <Dialog.Title className="chip blue"><Icon name="plus" size="xs" />{t('tasks.newTask')}</Dialog.Title>
            <span className="spacer" />
            <Dialog.Close className="btn sm icon ghost" aria-label={t('common.close')}><Icon name="x" size="s" /></Dialog.Close>
          </div>
          <input className="ttl-in" autoFocus value={title} maxLength={TASK_TITLE_MAX} required placeholder={t('tasks.titlePlaceholder')} aria-label={t('tasks.titleLabel')} aria-invalid={!!errors.title} aria-describedby={errors.title ? 'nt-title-err' : undefined} onChange={(e) => setTitle(e.target.value)} />
          <FieldError id="nt-title-err">{errors.title}</FieldError>
        </div>
        <div className="dr-b">
          <section className="sect" aria-label={t('tasks.required')}>
            <h3>{t('tasks.required')}</h3>
            <div className="kv">
              <span className="kv-l"><Icon name="star" size="xs" />{t('tasks.owner')}<span className="req" aria-hidden="true">*</span></span>
              <div className="people" role="group" aria-label={t('tasks.owner')}>
                <PersonChip person={nameOf(ownerId)} owner />
                <PeoplePicker role="owner" people={people} selected={[ownerId]} onPick={(p) => setOwnerId(p.id)}>
                  <button type="button" className="btn sm ghost" aria-label={t('tasks.changeOwner')}>{t('tasks.change')}</button>
                </PeoplePicker>
              </div>
              <Row label={<><Icon name="cal" size="xs" />{t('tasks.dueDate')}</>} htmlFor="nt-due" required>
                <div>
                  <input id="nt-due" type="date" className={`inp sm ${errors.due ? 'bad' : ''}`} style={{ width: 170 }} value={dueDate} min={startDate} required aria-invalid={!!errors.due} aria-describedby={errors.due ? 'nt-due-err' : undefined} onChange={(e) => setDueDate(e.target.value)} />
                  <FieldError id="nt-due-err">{errors.due}</FieldError>
                </div>
              </Row>
            </div>
          </section>
          <button type="button" className="more-toggle" aria-expanded={more} onClick={() => setMore(!more)}>
            <Icon name={more ? 'chev' : 'plus'} size="s" />{t(more ? 'tasks.lessFields' : 'tasks.moreFields')}
          </button>
          {more ? (
            <div className="sect">
              <div className="kv">
                {list('assignees')}
                {list('watchers')}
                <Row label={t('tasks.startDate')} htmlFor="nt-start">
                  <div><input id="nt-start" type="date" className="inp sm" style={{ width: 170 }} value={startDate} onChange={(e) => setStartDate(e.target.value)} /></div>
                </Row>
                <Row label={<>{t('tasks.alertPoint')}<Phase label={t('common.phase', { n: 2 })} /></>} htmlFor="nt-alert">
                  <AlertField id="nt-alert" value={alert} projectPct={project.alertPointPct} onChange={setAlert} />
                </Row>
                <Row label={t('tasks.milestone')} htmlFor="nt-milestone">
                  <div>
                    <select id="nt-milestone" className="inp sm" style={{ width: 'auto', maxWidth: '100%' }} value={milestoneId} onChange={(e) => setMilestoneId(e.target.value)}>
                      <option value="">{t('tasks.none')}</option>
                      {options?.milestones.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </div>
                </Row>
              </div>
              <div className="field" style={{ marginTop: 14 }}>
                <label className="lb" htmlFor="nt-desc">{t('tasks.description')}</label>
                <textarea id="nt-desc" className="inp" value={description} maxLength={TASK_DESCRIPTION_MAX} onChange={(e) => setDescription(e.target.value)} />
              </div>
            </div>
          ) : null}
          <div className="banner neutral"><Icon name="info" size="s" /><div className="grow">{t('tasks.ownerBanner')}</div></div>
        </div>
        <div className="dr-f">
          <Dialog.Close className="btn" type="button">{t('common.cancel')}</Dialog.Close>
          <button type="submit" className="btn primary" disabled={create.isPending}><Icon name="check" size="s" />{t('tasks.create')}</button>
        </div>
      </form>
    </Drawer>
  );
}
