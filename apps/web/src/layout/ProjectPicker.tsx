import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { ProjectSummary } from '@taskflow/contracts';
import { Icon } from '@taskflow/ui';
import { ProjectKey } from '../pages/projects/parts';

/** Project picker in the top bar: active projects the user can see. */
export function ProjectPicker({ projects, current }: { projects: ProjectSummary[]; current: ProjectSummary | undefined }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const active = projects.filter((p) => !p.archived);
  const close = () => setOpen(false);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger className="psel" aria-haspopup="dialog">
        <span className="pd" style={{ background: `var(--${current?.color ?? 'st-todo'})` }} />
        <span className="t">{current?.name ?? t('shell.selectProject')}</span>
        <Icon name="chev" size="xs" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pop" sideOffset={6} align="start" aria-label={t('shell.switchProject')}>
          <div className="ptitle2">{t('shell.switchProject')}</div>
          <div className="pl">
            {active.map((p) => (
              <Link key={p.id} to={`/projects/${p.id}`} className={`po ${p.id === current?.id ? 'sel' : ''}`} aria-current={p.id === current?.id ? 'page' : undefined} onClick={close}>
                <ProjectKey project={p} small />
                <span style={{ minWidth: 0 }}>
                  {p.name}
                  <small>{p.managers.map((m) => m.name).join(', ')}</small>
                </span>
              </Link>
            ))}
            {active.length === 0 ? <div className="muted sm" style={{ padding: 10 }}>{t('shell.noProjects')}</div> : null}
            <div className="sep" />
            <Link to="/projects" className="po" onClick={close}>
              <Icon name="folder" size="s" />
              {t('projects.all')}
            </Link>
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
