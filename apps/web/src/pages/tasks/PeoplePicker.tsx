import { useState, type ReactNode } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useTranslation } from 'react-i18next';
import type { TaskOptionPerson } from '@taskflow/contracts';
import type { TaskRole } from '@taskflow/domain';
import { Avatar, Icon } from '@taskflow/ui';

const FIELD = { owner: 'owner', assignee: 'assignees', watcher: 'watchers' } as const;
const SCOPE = { owner: 'exactlyOne', assignee: 'fromProject', watcher: 'anyoneInOrg' } as const;

/**
 * Picks people for one RACI field, with search. The owner and assignees come from the project, watchers from the
 * whole organization (RACI-2, RACI-3). Someone already in the other list is shown, locked, with the reason (RACI-4).
 */
export function PeoplePicker({ role, people, selected, conflicting = [], onPick, children }: {
  role: TaskRole;
  people: TaskOptionPerson[];
  selected: string[];
  conflicting?: string[];
  onPick: (person: TaskOptionPerson) => void;
  /** The button that opens the list. */
  children: ReactNode;
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wanted = query.trim().toLocaleLowerCase(i18n.language);
  const pool = people.filter((p) => (role === 'watcher' || p.assignable) && p.name.toLocaleLowerCase(i18n.language).includes(wanted));
  const conflictText = t(role === 'assignee' ? 'tasks.alreadyWatcher' : 'tasks.alreadyAssignee');
  return (
    <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); setQuery(''); }}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pop" align="start" sideOffset={6} collisionPadding={8} aria-label={t(`tasks.${FIELD[role]}`)}>
          <div className="ph">
            <div className="search">
              <Icon name="search" size="s" />
              <input className="inp sm" value={query} placeholder={t('tasks.searchPeople')} aria-label={t('tasks.searchPeople')} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          <div className="ptitle2">{t(`tasks.${FIELD[role]}`)} · {t(`tasks.${SCOPE[role]}`)}</div>
          <div className="pl">
            {pool.map((p) => {
              const on = selected.includes(p.id);
              const locked = conflicting.includes(p.id);
              const notes = [locked ? conflictText : p.title, p.inProject ? null : t('tasks.outsideProject')].filter(Boolean);
              return (
                <button
                  key={p.id}
                  type="button"
                  className={`po ${on ? 'sel' : ''} ${locked ? 'locked' : ''}`}
                  aria-pressed={on}
                  aria-disabled={locked}
                  onClick={() => {
                    if (locked) return;
                    if (role === 'owner') setOpen(false);
                    if (role !== 'owner' || !on) onPick(p);
                  }}
                >
                  <Avatar name={p.name} size="s" />
                  <span style={{ minWidth: 0 }}>{p.name}{notes.length ? <small>{notes.join(' · ')}</small> : null}</span>
                  {on ? <span className="ck"><Icon name="check" size="s" /></span> : null}
                </button>
              );
            })}
            {pool.length === 0 ? <div className="muted sm" style={{ padding: 10 }} role="status">{t('tasks.noPeople')}</div> : null}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]);
