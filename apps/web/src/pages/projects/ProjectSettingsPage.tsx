import { useState, type FormEvent, type ReactNode } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import type { Project } from '@taskflow/contracts';
import { ALERT_POINT, PROJECT_VISIBILITIES, STUCK_THRESHOLD } from '@taskflow/domain';
import { EmptyState, Icon, Phase, type IconName } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { Modal } from '../../components/Modal';
import { useSetArchived, useUpdateProject } from '../../lib/projects';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { MembersTab } from './MembersTab';
import { MilestonesTab } from './MilestonesTab';
import { RestoreButton, useOpenProject } from './ProjectLayout';

function ArchiveDialog({ project, onClose }: { project: Project; onClose: () => void }) {
  const { t } = useTranslation();
  const setArchived = useSetArchived(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const archive = () =>
    setArchived.mutate(true, {
      onSuccess: () => {
        toast(t('projects.archivedToast'));
        onClose();
      },
      onError: (e) => toast(errorText(e), 'error'),
    });
  return (
    <Modal
      icon="archive"
      title={t('projects.archiveTitle')}
      sub={t('projects.archiveText')}
      onClose={onClose}
      footer={<button type="button" className="btn dangerf" disabled={setArchived.isPending} onClick={archive}>{t('projects.archive')}</button>}
    />
  );
}

const inRange = (value: string, { min, max }: { min: number; max: number }) => /^\d+$/.test(value) && +value >= min && +value <= max;

type Draft = Pick<Project, 'name' | 'description' | 'visibility'> & { stuck: string; alert: string };
const draftOf = (p: Project): Draft => ({
  name: p.name, description: p.description, visibility: p.visibility, stuck: String(p.stuckThresholdDays), alert: String(p.alertPointPct),
});

/** General and risk settings edit one draft and are saved together, as in the prototype. */
function useSettingsDraft(project: Project) {
  const { t } = useTranslation();
  const update = useUpdateProject(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const [base, setBase] = useState(project.updatedAt);
  const [draft, setDraft] = useState(() => draftOf(project));
  // A newer version arrived (saved here, or loaded after a conflict): edit that one.
  if (base !== project.updatedAt) {
    setBase(project.updatedAt);
    setDraft(draftOf(project));
  }
  const errors = {
    name: draft.name.trim().length < 3 ? t('projects.errors.nameTooShort') : null,
    stuck: inRange(draft.stuck, STUCK_THRESHOLD) ? null : t('projects.errors.stuckRange'),
    alert: inRange(draft.alert, ALERT_POINT) ? null : t('projects.errors.alertRange'),
  };
  const save = (e: FormEvent) => {
    e.preventDefault();
    const { stuck, alert, ...details } = draft;
    update.mutate(
      { ...details, name: draft.name.trim(), description: draft.description.trim(), stuckThresholdDays: +stuck, alertPointPct: +alert, updatedAt: project.updatedAt },
      { onSuccess: () => toast(t('projects.saved')), onError: (error) => toast(errorText(error), 'error') },
    );
  };
  return {
    draft,
    errors,
    save,
    set: (change: Partial<Draft>) => setDraft((d) => ({ ...d, ...change })),
    canSave: JSON.stringify(draft) !== JSON.stringify(draftOf(project)) && !Object.values(errors).some(Boolean) && !update.isPending,
  };
}
type Settings = ReturnType<typeof useSettingsDraft>;

function GeneralTab({ project, settings: { draft, errors, set, save, canSave } }: { project: Project; settings: Settings }) {
  const { t } = useTranslation();
  const [archiving, setArchiving] = useState(false);
  const canEdit = project.allowedActions.includes('project.edit');
  return (
    <div className="card">
      <form className="card-b" style={{ maxWidth: 720 }} onSubmit={save} noValidate>
        <div className="field">
          <label className="lb" htmlFor="ps-name">{t('projects.name')} <span className="req" aria-hidden="true">*</span></label>
          <input id="ps-name" className={`inp ${errors.name ? 'bad' : ''}`} value={draft.name} maxLength={120} required disabled={!canEdit} aria-invalid={!!errors.name} aria-describedby={errors.name ? 'ps-name-err' : undefined} onChange={(e) => set({ name: e.target.value })} />
          <FieldError id="ps-name-err">{errors.name}</FieldError>
        </div>
        <div className="field">
          <label className="lb" htmlFor="ps-desc">{t('projects.description')}</label>
          <textarea id="ps-desc" className="inp" value={draft.description} maxLength={1000} disabled={!canEdit} onChange={(e) => set({ description: e.target.value })} />
        </div>
        <div className="field">
          <span className="lb" id="ps-vis">{t('projects.visibility')}</span>
          <div className="radio-cards" style={{ gridTemplateColumns: '1fr 1fr' }} role="group" aria-labelledby="ps-vis">
            {PROJECT_VISIBILITIES.map((v) => (
              <button key={v} type="button" className={`rc ${draft.visibility === v ? 'on' : ''}`} aria-pressed={draft.visibility === v} disabled={!canEdit} onClick={() => set({ visibility: v })}>
                <Icon name={v === 'org' ? 'building' : 'lock'} />
                <span>{t(`projects.${v}`)}</span>
                <span className="sm" style={{ fontWeight: 400, color: 'var(--text-2)' }}>{t(`projects.${v}Hint`)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="row-flex" style={{ marginTop: 8 }}>
          {canEdit ? <button type="submit" className="btn primary" disabled={!canSave}><Icon name="check" size="s" />{t('projects.saveChanges')}</button> : null}
          <span className="spacer" />
          {project.allowedActions.includes('project.restore') ? <RestoreButton project={project} /> : null}
          {project.allowedActions.includes('project.archive') ? (
            <button type="button" className="btn danger" onClick={() => setArchiving(true)}><Icon name="archive" size="s" />{t('projects.archive')}</button>
          ) : null}
        </div>
      </form>
      {archiving ? <ArchiveDialog project={project} onClose={() => setArchiving(false)} /> : null}
    </div>
  );
}

function RiskTab({ project, settings: { draft, errors, set, save, canSave } }: { project: Project; settings: Settings }) {
  const { t } = useTranslation();
  const canEdit = project.allowedActions.includes('project.edit');
  const field = (key: 'stuck' | 'alert', label: string, hint: string, limits: { min: number; max: number }) => (
    <div className="field">
      <label className="lb" htmlFor={`ps-${key}`}>{label}</label>
      <input id={`ps-${key}`} className={`inp ${errors[key] ? 'bad' : ''}`} type="number" min={limits.min} max={limits.max} value={draft[key]} disabled={!canEdit} aria-invalid={!!errors[key]} aria-describedby={`ps-${key}-hint${errors[key] ? ` ps-${key}-err` : ''}`} onChange={(e) => set({ [key]: e.target.value })} />
      <FieldError id={`ps-${key}-err`}>{errors[key]}</FieldError>
      <span className="hint" id={`ps-${key}-hint`}>{hint}</span>
    </div>
  );
  return (
    <div className="card">
      <form className="card-b" style={{ maxWidth: 720 }} onSubmit={save} noValidate>
        <div className="banner info"><Icon name="zap" size="s" /><div className="grow">{t('projects.riskInfo')}</div></div>
        <div className="form-grid">
          {field('stuck', t('projects.stuck'), t('projects.stuckHint'), STUCK_THRESHOLD)}
          {field('alert', t('projects.alertPoint'), t('projects.alertPointHint'), ALERT_POINT)}
        </div>
        {canEdit ? <button type="submit" className="btn primary" disabled={!canSave}><Icon name="check" size="s" />{t('projects.saveRisk')}</button> : null}
      </form>
    </div>
  );
}

function SettingsTabs({ project }: { project: Project }) {
  const { t, i18n } = useTranslation();
  const [tab, setTab] = useState('general');
  const settings = useSettingsDraft(project);
  const trigger = (value: string, icon: IconName, label: string, extra?: ReactNode) => (
    <Tabs.Trigger value={value} className={`tab ${tab === value ? 'on' : ''}`}><Icon name={icon} size="s" />{label}{extra}</Tabs.Trigger>
  );
  return (
    <div className="page" style={{ paddingTop: 18 }}>
      <h2 className="sr">{t('projects.settings')}</h2>
      <Tabs.Root value={tab} onValueChange={setTab} dir={i18n.dir()}>
        <Tabs.List className="tabs" aria-label={t('projects.settings')}>
          {trigger('general', 'sliders', t('projects.tabGeneral'))}
          {trigger('members', 'users', t('projects.tabMembers'))}
          {trigger('milestones', 'flag', t('projects.tabMilestones'))}
          {trigger('risk', 'zap', t('projects.tabRisk'), <Phase label={t('common.phase', { n: 2 })} />)}
        </Tabs.List>
        <Tabs.Content value="general"><GeneralTab project={project} settings={settings} /></Tabs.Content>
        <Tabs.Content value="members"><MembersTab project={project} /></Tabs.Content>
        <Tabs.Content value="milestones"><MilestonesTab project={project} /></Tabs.Content>
        <Tabs.Content value="risk"><RiskTab project={project} settings={settings} /></Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

/** Screen 9 – project settings, for project managers only. */
export function ProjectSettingsPage() {
  const { t } = useTranslation();
  const project = useOpenProject();
  if (project.allowedActions.includes('project.viewSettings')) return <SettingsTabs key={project.id} project={project} />;
  return <div className="page"><EmptyState icon="lock" title={t('projects.settingsLocked')} sub={t('projects.settingsLockedSub')} /></div>;
}
