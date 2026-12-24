import type { CSSProperties, ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Task, TaskEvent } from '@taskflow/contracts';
import { Icon } from '@taskflow/ui';
import { formatDate, formatDateTime } from '../../lib/dates';
import { useTaskHistory } from '../../lib/tasks';
import { useErrorText } from '../../lib/useErrorText';
import { useAlertLabel } from './parts';

const COLOR: Partial<Record<TaskEvent['field'], string>> = { created: 'var(--ok)', dueDate: 'var(--warn)' };

function Entry({ event, projectPct }: { event: TaskEvent; projectPct: number }) {
  const { t, i18n } = useTranslation();
  const alertLabel = useAlertLabel();
  const none = t('tasks.none');
  const names = (people: { name: string }[]) => people.map((p) => p.name).join(', ') || none;
  const values = (): [string, string] | null => {
    switch (event.field) {
      case 'created': return null;
      case 'title':
      case 'description': return [event.before || none, event.after || none];
      case 'startDate':
      case 'dueDate': return [formatDate(event.before, i18n.language), formatDate(event.after, i18n.language)];
      case 'milestone': return [event.before?.name ?? none, event.after?.name ?? none];
      case 'alert': return [alertLabel(event.before, projectPct), alertLabel(event.after, projectPct)];
      case 'owner': return [event.before.name, event.after.name];
      case 'assignees':
      case 'watchers': return [names(event.before), names(event.after)];
    }
  };
  const pair = values();
  let change: ReactNode = pair ? (
    <div className="diff">
      <span className="sr">{t('tasks.before')}</span><s>{pair[0]}</s><Icon name="arrow" size="xs" /><span className="sr">{t('tasks.after')}</span><b>{pair[1]}</b>
    </div>
  ) : null;
  if (event.field === 'description' && pair) {
    change = (
      <details className="sm">
        <summary>{t('tasks.showChange')}</summary>
        <div className="reason longtext"><b>{t('tasks.before')}</b> {pair[0]}</div>
        <div className="reason longtext"><b>{t('tasks.after')}</b> {pair[1]}</div>
      </details>
    );
  }
  return (
    <li className="hi" style={{ '--c': COLOR[event.field] ?? 'var(--blue)' } as CSSProperties}>
      <div className="w"><b>{event.actor.name}</b> {t(`tasks.events.${event.field}`)}</div>
      {change}
      {event.reason ? <div className="reason"><b style={{ fontWeight: 600 }}>{t('tasks.reason')}:</b> {event.reason}</div> : null}
      <div className="m">{formatDateTime(event.createdAt, i18n.language)} · {t('tasks.actingAs', { role: t(`tasks.actingRoles.${event.actingRole}`) })}</div>
    </li>
  );
}

/** TSK-7. Newest first; nothing here can be edited. */
export function HistoryTab({ task }: { task: Task }) {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const history = useTaskHistory(task.id);
  if (history.error) return <div role="alert">{errorText(history.error)}</div>;
  if (!history.data) return <div className="muted" role="status">{t('common.loading')}</div>;
  return (
    <>
      <ul className="hist" aria-label={t('tasks.history')}>
        {history.data.pages.flatMap((page) => page.events).map((event) => <Entry key={event.id} event={event} projectPct={task.project.alertPointPct} />)}
      </ul>
      {history.hasNextPage ? (
        <button type="button" className="btn sm" disabled={history.isFetchingNextPage} onClick={() => void history.fetchNextPage()}>{t('tasks.olderHistory')}</button>
      ) : null}
    </>
  );
}
