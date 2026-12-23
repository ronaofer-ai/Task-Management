import type { CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import type { ProjectSummary } from '@taskflow/contracts';
import { completionPercent } from '@taskflow/domain';
import { Avatar, Icon } from '@taskflow/ui';

export const projectColor = (project: Pick<ProjectSummary, 'color'>) => ({ '--pc': `var(--${project.color})` }) as CSSProperties;

export function ProjectKey({ project, small }: { project: Pick<ProjectSummary, 'color' | 'key'>; small?: boolean }) {
  return <span className={`pkey ${small ? 's' : ''}`} dir="ltr" style={projectColor(project)}>{project.key}</span>;
}

export function VisibilityChip({ visibility }: { visibility: ProjectSummary['visibility'] }) {
  const { t } = useTranslation();
  return (
    <span className={`chip ${visibility === 'org' ? 'blue' : ''}`}>
      <Icon name={visibility === 'org' ? 'building' : 'lock'} size="xs" />
      {t(`projects.${visibility}`)}
    </span>
  );
}

/** The bar repeats the number written next to it, so screen readers get the text only. */
export function Progress({ done, total, width }: { done: number; total: number; width?: number }) {
  return (
    <div className="prog" style={width ? { width } : { flex: 1 }} aria-hidden="true">
      <i style={{ width: `${completionPercent(done, total)}%` }} />
    </div>
  );
}

export function People({ people, max }: { people: { id: string; name: string }[]; max: number }) {
  const { t } = useTranslation();
  return (
    <div className="avs" title={people.map((p) => p.name).join(', ')}>
      <span className="sr">{t('projects.peopleCount', { n: people.length })}</span>
      {people.slice(0, max).map((p) => <Avatar key={p.id} name={p.name} size="s" />)}
      {people.length > max ? <span className="more" aria-hidden="true">+{people.length - max}</span> : null}
    </div>
  );
}
