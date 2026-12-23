import { Link, NavLink, Outlet, useOutletContext, useParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Project } from '@taskflow/contracts';
import { completionPercent } from '@taskflow/domain';
import { EmptyState, Icon } from '@taskflow/ui';
import { ApiError } from '../../lib/api';
import { useProject, useSetArchived } from '../../lib/projects';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { People, Progress, projectColor, ProjectKey, VisibilityChip } from './parts';

/** The project of the open screen, for the pages inside the layout. */
export const useOpenProject = () => useOutletContext<Project>();

export function RestoreButton({ project, small }: { project: Project; small?: boolean }) {
  const { t } = useTranslation();
  const setArchived = useSetArchived(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const restore = () =>
    setArchived.mutate(false, { onSuccess: () => toast(t('projects.restored')), onError: (e) => toast(errorText(e), 'error') });
  return (
    <button type="button" className={`btn ${small ? 'sm' : ''}`} disabled={setArchived.isPending} onClick={restore}>
      <Icon name="undo" size="s" />
      {t('projects.restore')}
    </button>
  );
}

function Header({ project: p }: { project: Project }) {
  const { t } = useTranslation();
  const tab = ({ isActive }: { isActive: boolean }) => `tab ${isActive ? 'on' : ''}`;
  return (
    <div className="bhead" style={projectColor(p)}>
      <div className="crumbs"><Link to="/projects">{t('projects.title')}</Link><span aria-hidden="true">/</span><span>{p.name}</span></div>
      <div className="bh-top">
        <div className="ptitle">
          <ProjectKey project={p} />
          <div style={{ minWidth: 0 }}><h1>{p.name}</h1>{p.description ? <p>{p.description}</p> : null}</div>
        </div>
        <div className="bh-stats">
          <div className="st">
            <small>{t('projects.progress')}</small>
            <div className="row-flex" style={{ flexWrap: 'nowrap' }}>
              <Progress done={p.tasksDone} total={p.tasksTotal} width={110} />
              <b style={{ fontWeight: 600, fontSize: 13 }}>{completionPercent(p.tasksDone, p.tasksTotal)}%</b>
            </div>
          </div>
          <div className="st"><small>{t('projects.openShort')}</small><b style={{ fontWeight: 600 }}>{p.tasksTotal - p.tasksDone}</b></div>
          <div className="st"><small>{t('projects.team')}</small><People people={p.members} max={6} /></div>
          <div className="st"><small>{t('projects.visibility')}</small><VisibilityChip visibility={p.visibility} /></div>
          {p.allowedActions.includes('project.createTask') ? (
            <Link className="btn primary" to={`/projects/${p.id}?new=1`}><Icon name="plus" size="s" />{t('tasks.newTask')}</Link>
          ) : null}
        </div>
      </div>
      {p.archived ? (
        <div className="banner neutral" style={{ marginBottom: 12 }}>
          <Icon name="archive" size="s" />
          <div className="grow">{t('projects.archivedBanner')}</div>
          {p.allowedActions.includes('project.restore') ? <RestoreButton project={p} small /> : null}
        </div>
      ) : null}
      <nav className="tabs" aria-label={t('projects.tabs')}>
        <NavLink to={`/projects/${p.id}`} end className={tab}><Icon name="board" size="s" />{t('projects.board')}</NavLink>
        {p.allowedActions.includes('project.viewSettings') ? (
          <NavLink to={`/projects/${p.id}/settings`} className={tab}><Icon name="sliders" size="s" />{t('projects.settings')}</NavLink>
        ) : null}
      </nav>
    </div>
  );
}

/** Header and tabs of one project. The timeline tab arrives in Milestone 15. */
export function ProjectLayout() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const { projectId = '' } = useParams();
  const { data, error } = useProject(projectId);
  const status = error instanceof ApiError ? error.status : null;
  if (data && !error && data.allowedActions.includes('project.view')) {
    return (
      <>
        <Header project={data} />
        <Outlet context={data} />
      </>
    );
  }
  const link = <Link className="btn" to="/projects"><Icon name="folder" size="s" />{t('projects.all')}</Link>;
  return (
    <div className="page">
      <h1 className="sr">{t('projects.title')}</h1>
      {status === 403 || (data && !error) ? <EmptyState icon="lock" title={t('projects.noAccess')} sub={t('projects.noAccessSub')} action={link} />
        : status === 404 ? <EmptyState icon="folder" title={t('projects.notFound')} action={link} />
        : error ? <div role="alert">{errorText(error)}</div>
        : <div className="muted" role="status">{t('common.loading')}</div>}
    </div>
  );
}
