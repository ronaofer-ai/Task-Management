import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { ProjectSummary } from '@taskflow/contracts';
import { completionPercent } from '@taskflow/domain';
import { Avatar, EmptyState, Icon } from '@taskflow/ui';
import { formatDate } from '../../lib/dates';
import { useProjects } from '../../lib/projects';
import { useErrorText } from '../../lib/useErrorText';
import { NewProjectDialog } from './NewProjectDialog';
import { People, Progress, projectColor, ProjectKey, VisibilityChip } from './parts';

const FILTERS = {
  mine: (p: ProjectSummary) => !p.archived && p.myRole !== null,
  open: (p: ProjectSummary) => !p.archived,
  archived: (p: ProjectSummary) => p.archived,
};
type Filter = keyof typeof FILTERS;
const FILTER_LABELS = { mine: 'projects.filterMine', open: 'projects.filterOpen', archived: 'projects.filterArchived' } as const;

function ProjectCard({ project: p }: { project: ProjectSummary }) {
  const { t, i18n } = useTranslation();
  const next = p.nextMilestone;
  return (
    <article className="card pcard" style={projectColor(p)} aria-label={p.name}>
      <div className="strip" />
      <div className="in">
        <h2>
          <ProjectKey project={p} small />
          <Link to={`/projects/${p.id}`}>{p.name}</Link>
          {p.archived ? <span className="chip"><Icon name="archive" size="xs" />{t('projects.archivedChip')}</span> : null}
        </h2>
        <div className="desc">{p.description}</div>
        <div className="pmeta">
          <div>
            <small>{t('projects.manager')}</small>
            {p.managers.map((m) => <div key={m.id}><span className="uline"><Avatar name={m.name} size="s" />{m.name}</span></div>)}
          </div>
          <div>
            <small>{t('projects.openTasks')}</small>
            <b style={{ fontWeight: 600 }}>{p.tasksTotal - p.tasksDone}</b> <span className="muted sm">/ {p.tasksTotal}</span>
          </div>
          <div style={{ minWidth: 0 }}>
            <small>{t('projects.nextMilestone')}</small>
            {next ? (
              <>
                <div className="row-flex" style={{ gap: 5, flexWrap: 'nowrap' }}>
                  <Icon name="flag" size="xs" />
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{next.name}</span>
                </div>
                <span className="sm muted">{formatDate(next.dueDate, i18n.language)}</span>
              </>
            ) : <span className="muted">—</span>}
          </div>
          <div><small>{t('projects.visibility')}</small><VisibilityChip visibility={p.visibility} /></div>
        </div>
        <div className="row-flex" style={{ gap: 10 }}>
          <Progress done={p.tasksDone} total={p.tasksTotal} />
          <span className="sm muted">{t('projects.percentDone', { n: completionPercent(p.tasksDone, p.tasksTotal) })}</span>
        </div>
      </div>
      <div className="pfoot"><span className="spacer" /><People people={p.people} max={5} /></div>
    </article>
  );
}

/** Screen 6 – project list. */
export function ProjectsPage() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const { data, error, isPending } = useProjects();
  const [filter, setFilter] = useState<Filter>('mine');
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const q = query.trim().toLowerCase();
  const found = (data?.projects ?? [])
    .filter(FILTERS[filter])
    .filter((p) => [p.name, p.description, p.key].some((text) => text.toLowerCase().includes(q)));
  const noneMine = filter === 'mine' && !q;

  return (
    <div className="page">
      <div className="page-h">
        <div><h1>{t('projects.title')}</h1><p>{t('projects.subtitle')}</p></div>
        <span className="spacer" />
        {data?.allowedActions.includes('project.create') ? (
          <button type="button" className="btn primary" onClick={() => setCreating(true)}><Icon name="plus" size="s" />{t('projects.newProject')}</button>
        ) : null}
      </div>
      <div className="row-flex" style={{ marginBottom: 16, gap: 10 }}>
        <div className="search" style={{ width: 'min(300px, 100%)' }}>
          <Icon name="search" size="s" />
          <input className="inp" type="search" value={query} placeholder={t('projects.search')} aria-label={t('projects.search')} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="seg" role="group" aria-label={t('projects.filter')}>
          {(Object.keys(FILTERS) as Filter[]).map((f) => (
            <button key={f} type="button" className={f === filter ? 'on' : ''} aria-pressed={f === filter} onClick={() => setFilter(f)}>{t(FILTER_LABELS[f])}</button>
          ))}
        </div>
      </div>
      {isPending ? <div className="muted" role="status">{t('common.loading')}</div> : null}
      {error ? <div role="alert">{errorText(error)}</div> : null}
      {data && found.length === 0 ? (
        <div className="card">
          <EmptyState icon="folder" title={t(noneMine ? 'projects.noneMine' : 'projects.empty')} sub={t(noneMine ? 'projects.noneMineSub' : 'projects.emptySub')} />
        </div>
      ) : null}
      <div className="pgrid">{found.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
      {creating ? <NewProjectDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
