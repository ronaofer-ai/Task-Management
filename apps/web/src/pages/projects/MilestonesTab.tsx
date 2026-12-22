import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { createMilestoneSchema, type Milestone, type Project } from '@taskflow/contracts';
import { completionPercent } from '@taskflow/domain';
import { EmptyState, Icon } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { Modal } from '../../components/Modal';
import { formatDate } from '../../lib/dates';
import { useAddMilestone, useDeleteMilestone } from '../../lib/projects';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { Progress } from './parts';

function NewMilestone({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const add = useAddMilestone(projectId);
  const toast = useToast();
  const errorText = useErrorText();
  const [name, setName] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [invalid, setInvalid] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = createMilestoneSchema.safeParse({ name, dueDate });
    setInvalid(!parsed.success);
    if (!parsed.success) return;
    add.mutate(parsed.data, {
      onSuccess: () => {
        setName('');
        setDueDate('');
        toast(t('projects.milestoneAdded'));
      },
      onError: (error) => toast(errorText(error), 'error'),
    });
  };
  const described = { 'aria-invalid': invalid, 'aria-describedby': invalid ? 'ms-err' : undefined };
  return (
    <form className="card-b" style={{ borderTop: '1px solid var(--border-2)' }} onSubmit={submit} noValidate>
      <div className="lb" style={{ marginBottom: 8 }}>{t('projects.newMilestone')}</div>
      <div className="row-flex">
        <input className="inp" style={{ flex: 1, minWidth: 160 }} value={name} maxLength={120} placeholder={t('projects.milestoneName')} aria-label={t('projects.milestoneName')} {...described} onChange={(e) => setName(e.target.value)} />
        <input className="inp" type="date" style={{ width: 170 }} value={dueDate} aria-label={t('projects.dueDate')} {...described} onChange={(e) => setDueDate(e.target.value)} />
        <button type="submit" className="btn primary" disabled={add.isPending}><Icon name="plus" size="s" />{t('projects.add')}</button>
      </div>
      <FieldError id="ms-err">{invalid ? t('projects.errors.milestoneRequired') : null}</FieldError>
    </form>
  );
}

function DeleteDialog({ projectId, milestone, onClose }: { projectId: string; milestone: Milestone; onClose: () => void }) {
  const { t } = useTranslation();
  const remove = useDeleteMilestone(projectId);
  const toast = useToast();
  const errorText = useErrorText();
  const confirm = () =>
    remove.mutate(milestone.id, {
      onSuccess: () => toast(t('projects.milestoneDeleted')),
      onError: (e) => toast(errorText(e), 'error'),
      onSettled: onClose,
    });
  return (
    <Modal
      icon="flag"
      title={t('projects.deleteMilestoneTitle', { name: milestone.name })}
      sub={t('projects.deleteMilestoneText')}
      onClose={onClose}
      footer={<button type="button" className="btn dangerf" disabled={remove.isPending} onClick={confirm}>{t('projects.delete')}</button>}
    />
  );
}

/** PRJ-4. */
export function MilestonesTab({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();
  const [deleting, setDeleting] = useState<Milestone | null>(null);
  const canEdit = project.allowedActions.includes('project.edit');
  const today = new Date().toLocaleDateString('en-CA');
  return (
    <section className="card" aria-label={t('projects.tabMilestones')}>
      <div className="card-h"><h2>{t('projects.tabMilestones')}</h2><span className="count">{project.milestones.length}</span></div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">{t('projects.colName')}</th>
              <th scope="col">{t('projects.dueDate')}</th>
              <th scope="col">{t('projects.tasks')}</th>
              <th scope="col">{t('projects.completion')}</th>
              <th scope="col"><span className="sr">{t('admin.colActions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {project.milestones.map((m) => (
              <tr key={m.id}>
                <td><span className="row-flex" style={{ flexWrap: 'nowrap' }}><Icon name="flag" size="s" /><b style={{ fontWeight: 500 }}>{m.name}</b></span></td>
                <td>
                  {formatDate(m.dueDate, i18n.language)}
                  {m.dueDate < today ? <> <span className="chip crit">{t('projects.passed')}</span></> : null}
                </td>
                <td><bdi dir="ltr">{m.tasksDone}/{m.tasksTotal}</bdi></td>
                <td>
                  <div className="row-flex" style={{ flexWrap: 'nowrap' }}>
                    <Progress done={m.tasksDone} total={m.tasksTotal} width={120} />
                    <span className="sm muted">{completionPercent(m.tasksDone, m.tasksTotal)}%</span>
                  </div>
                </td>
                <td style={{ textAlign: 'end' }}>
                  {canEdit ? (
                    <button type="button" className="btn sm icon danger" aria-label={t('projects.deleteMilestone', { name: m.name })} title={t('projects.deleteMilestone', { name: m.name })} onClick={() => setDeleting(m)}>
                      <Icon name="trash" size="s" />
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
            {project.milestones.length === 0 ? (
              <tr><td colSpan={5}><EmptyState icon="flag" title={t('projects.noMilestones')} {...(canEdit ? { sub: t('projects.noMilestonesSub') } : {})} /></td></tr>
            ) : null}
          </tbody>
        </table>
      </div>
      {canEdit ? <NewMilestone projectId={project.id} /> : null}
      {deleting ? <DeleteDialog projectId={project.id} milestone={deleting} onClose={() => setDeleting(null)} /> : null}
    </section>
  );
}
