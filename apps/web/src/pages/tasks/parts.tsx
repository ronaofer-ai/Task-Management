import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { AlertPoint, TaskCard } from '@taskflow/contracts';
import type { TaskStatus } from '@taskflow/domain';
import { Avatar, Icon } from '@taskflow/ui';
import { formatShortDate } from '../../lib/dates';

export interface Person { id: string; name: string }

export function StatusBadge({ status }: { status: TaskStatus }) {
  const { t } = useTranslation();
  return <span className={`badge st-${status}`}><span className="dot" />{t(`tasks.statuses.${status}`)}</span>;
}

/** A late date is red, and says so in words as well. */
export function DueChip({ task }: { task: Pick<TaskCard, 'status' | 'dueDate' | 'overdue' | 'completedAt'> }) {
  const { t, i18n } = useTranslation();
  const [cls, icon, label, date] =
    task.status === 'done' ? (['ok', 'check', 'tasks.completedOn', task.completedAt ?? task.dueDate] as const)
    : task.overdue ? (['crit', 'alert', 'tasks.overdue', task.dueDate] as const)
    : (['', 'cal', 'tasks.due', task.dueDate] as const);
  return (
    <span className={`chip ${cls}`} title={t(label)}>
      <Icon name={icon} size="xs" />
      <span className="sr">{t(label)}: </span>
      {formatShortDate(date, i18n.language)}
    </span>
  );
}

export function PersonChip({ person, owner, onRemove }: { person: Person; owner?: boolean; onRemove?: (() => void) | undefined }) {
  const { t } = useTranslation();
  return (
    <span className={`pchip ${owner ? 'own' : ''}`}>
      <Avatar name={person.name} size="s" crown={!!owner} />
      {person.name}
      {onRemove ? (
        <button type="button" className="x" aria-label={t('tasks.removePerson', { name: person.name })} onClick={onRemove}><Icon name="x" size="xs" /></button>
      ) : null}
    </span>
  );
}

export function useAlertLabel() {
  const { t } = useTranslation();
  return (alert: AlertPoint | null, projectPct: number) =>
    alert ? t(`tasks.alertValues.${alert.type}`, { n: alert.value }) : t('tasks.alertDefault', { n: projectPct });
}

/** One labelled row of the drawer (`.kv`). A control that needs the label gets it with `htmlFor` or `labelId`. */
export function Row({ label, htmlFor, labelId, required, children }: {
  label: ReactNode;
  htmlFor?: string;
  labelId?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <>
      <label htmlFor={htmlFor} id={labelId}>
        {label}
        {required ? <span className="req" aria-hidden="true">*</span> : null}
      </label>
      {children}
    </>
  );
}
