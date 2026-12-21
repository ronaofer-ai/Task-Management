import { useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { useTranslation } from 'react-i18next';
import type { AdminUser, AssignableRole } from '@taskflow/contracts';
import { Avatar, EmptyState, Icon } from '@taskflow/ui';
import { Modal } from '../../components/Modal';
import { useChangeRole, useResendInvitation, useSetTeamMember, useSetUserEnabled, useTeams, useUsers } from '../../lib/admin';
import { formatDate } from '../../lib/dates';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';
import { InviteDialog } from './InviteDialog';

const PAGE_SIZE = 6; // as in the prototype
const BADGES = { active: 'rk-green', invited: 'st-review', disabled: 'rk-none' } as const;

function TeamsPicker({ user }: { user: AdminUser }) {
  const { t } = useTranslation();
  const teams = useTeams();
  const setMember = useSetTeamMember();
  const toast = useToast();
  const errorText = useErrorText();
  const mine = new Set(user.teams.map((team) => team.id));
  const label = t('admin.assignTeams', { name: user.name });
  return (
    <Popover.Root>
      <Popover.Trigger className="btn sm icon ghost" aria-label={label} title={label}>
        <Icon name="edit" size="s" />
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="pop" sideOffset={6} align="start" aria-label={label}>
          <div className="pl">
            {teams.data?.length === 0 ? <div className="muted sm" style={{ padding: 10 }}>{t('admin.noTeams')}</div> : null}
            {teams.data?.map((team) => {
              const member = mine.has(team.id);
              return (
                <button
                  key={team.id}
                  type="button"
                  className={`po ${member ? 'sel' : ''}`}
                  aria-pressed={member}
                  onClick={() => {
                    if (setMember.isPending) return;
                    setMember.mutate(
                      { teamId: team.id, userId: user.id, member: !member },
                      { onError: (e) => toast(errorText(e), 'error') },
                    );
                  }}
                >
                  <Icon name="users" size="s" />
                  <span>
                    {team.name}
                    <small>{t('admin.membersCount', { n: team.members.length })}</small>
                  </span>
                  {member ? <span className="ck"><Icon name="check" size="s" /></span> : null}
                </button>
              );
            })}
          </div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

function UserRow({ user, onDisable }: { user: AdminUser; onDisable: () => void }) {
  const { t, i18n } = useTranslation();
  const toast = useToast();
  const errorText = useErrorText();
  const changeRole = useChangeRole();
  const resend = useResendInvitation();
  const setEnabled = useSetUserEnabled();
  const can = (action: AdminUser['allowedActions'][number]) => user.allowedActions.includes(action);
  const onError = (e: unknown) => toast(errorText(e), 'error');
  return (
    <tr className={user.status === 'disabled' ? 'dim' : ''}>
      <td>
        <span className="uline">
          <Avatar name={user.name} size="l" />
          <span>
            <b style={{ whiteSpace: 'nowrap' }}>{user.name}</b>
            {user.title ? <small>{user.title}</small> : null}
          </span>
        </span>
      </td>
      <td><bdi dir="ltr">{user.email}</bdi></td>
      <td>
        <select
          className="inp sm"
          style={{ width: 'auto' }}
          aria-label={t('admin.roleOf', { name: user.name })}
          value={changeRole.isPending ? changeRole.variables.systemRole : user.systemRole}
          disabled={!can('user.changeRole') || changeRole.isPending}
          onChange={(e) =>
            changeRole.mutate(
              { id: user.id, systemRole: e.target.value as AssignableRole },
              {
                onSuccess: (u) => toast(t('admin.roleChanged', { name: u.name, role: t(`profile.roles.${u.systemRole}`) })),
                onError,
              },
            )
          }
        >
          <option value="user">{t('profile.roles.user')}</option>
          <option value="admin">{t('profile.roles.admin')}</option>
        </select>
      </td>
      <td>
        <div className="row-flex" style={{ gap: 4 }}>
          {user.teams.map((team) => (
            <span className="chip" key={team.id}>
              {team.name}
              {team.isLead ? ` · ${t('admin.lead')}` : ''}
            </span>
          ))}
          {can('user.assignTeams') ? <TeamsPicker user={user} /> : null}
        </div>
      </td>
      <td>
        <span className={`badge ${BADGES[user.status]}`}>
          <span className="dot" />
          {t(`admin.status.${user.status}`)}
        </span>
      </td>
      <td className="sm muted" style={{ whiteSpace: 'nowrap' }}>{formatDate(user.invitedAt, i18n.language)}</td>
      <td style={{ textAlign: 'end', whiteSpace: 'nowrap' }}>
        <span className="row-flex" style={{ flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
          {can('user.resendInvitation') ? (
            <button
              type="button"
              className="btn sm"
              disabled={resend.isPending}
              aria-label={`${t('admin.resend')}: ${user.name}`}
              onClick={() =>
                resend.mutate(user.id, { onSuccess: () => toast(t('admin.inviteResent', { email: user.email })), onError })
              }
            >
              <Icon name="send" size="s" />
              {t('admin.resend')}
            </button>
          ) : null}
          {can('user.disable') ? (
            <button type="button" className="btn sm danger" aria-label={`${t('admin.disable')}: ${user.name}`} onClick={onDisable}>
              {t('admin.disable')}
            </button>
          ) : null}
          {can('user.enable') ? (
            <button
              type="button"
              className="btn sm"
              disabled={setEnabled.isPending}
              aria-label={`${t('admin.enable')}: ${user.name}`}
              onClick={() =>
                setEnabled.mutate(
                  { id: user.id, enabled: true },
                  { onSuccess: () => toast(t('admin.enabledToast', { name: user.name })), onError },
                )
              }
            >
              {t('admin.enable')}
            </button>
          ) : null}
        </span>
      </td>
    </tr>
  );
}

function DisableDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useErrorText();
  const setEnabled = useSetUserEnabled();
  const confirm = () =>
    setEnabled.mutate(
      { id: user.id, enabled: false },
      {
        onSuccess: () => {
          toast(t('admin.disabledToast', { name: user.name }));
          onClose();
        },
        onError: (e) => toast(errorText(e), 'error'),
      },
    );
  return (
    <Modal
      icon="user"
      title={t('admin.disableTitle', { name: user.name })}
      sub={t('admin.disableText')}
      onClose={onClose}
      footer={
        <button type="button" className="btn dangerf" onClick={confirm} disabled={setEnabled.isPending}>
          {t('admin.disable')}
        </button>
      }
    />
  );
}

function Pager({ page, pages, total, onPage }: { page: number; pages: number; total: number; onPage: (n: number) => void }) {
  const { t } = useTranslation();
  const from = total ? (page - 1) * PAGE_SIZE + 1 : 0;
  const numbers = Array.from({ length: pages }, (_, i) => i + 1).filter((n) => Math.abs(n - page) <= 3);
  return (
    <nav className="pager" aria-label={t('admin.pagination')}>
      <span>{t('admin.showing', { from, to: Math.min(total, page * PAGE_SIZE), total })}</span>
      <span className="spacer" />
      <button type="button" className="pg" disabled={page <= 1} aria-label={t('admin.prevPage')} onClick={() => onPage(page - 1)}>‹</button>
      {numbers.map((n) => (
        <button
          key={n}
          type="button"
          className={`pg ${n === page ? 'on' : ''}`}
          aria-label={t('admin.page', { n })}
          aria-current={n === page ? 'page' : undefined}
          onClick={() => onPage(n)}
        >
          {n}
        </button>
      ))}
      <button type="button" className="pg" disabled={page >= pages} aria-label={t('admin.nextPage')} onClick={() => onPage(page + 1)}>›</button>
    </nav>
  );
}

export function UsersTab() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const users = useUsers();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [inviting, setInviting] = useState(false);
  const [disabling, setDisabling] = useState<AdminUser | null>(null);

  const q = query.trim().toLowerCase();
  const found = (users.data ?? []).filter((u) => !q || u.name.toLowerCase().includes(q) || u.email.includes(q));
  const pages = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const rows = found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);

  return (
    <>
      <div className="row-flex" style={{ marginBottom: 14 }}>
        <div className="search" style={{ width: 'min(300px, 100%)' }}>
          <Icon name="search" size="s" />
          <input
            className="inp"
            type="search"
            value={query}
            placeholder={t('admin.search')}
            aria-label={t('admin.search')}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <span className="spacer" />
        <button type="button" className="btn primary" onClick={() => setInviting(true)}>
          <Icon name="mail" size="s" />
          {t('admin.inviteUser')}
        </button>
      </div>
      <div className="card">
        {users.isPending ? <div className="card-b muted" role="status">{t('common.loading')}</div> : null}
        {users.error ? <div className="card-b" role="alert">{errorText(users.error)}</div> : null}
        {users.data ? (
          <>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th scope="col">{t('admin.colName')}</th>
                    <th scope="col">{t('admin.colEmail')}</th>
                    <th scope="col">{t('admin.colRole')}</th>
                    <th scope="col">{t('admin.colTeams')}</th>
                    <th scope="col">{t('admin.colStatus')}</th>
                    <th scope="col">{t('admin.colInvited')}</th>
                    <th scope="col"><span className="sr">{t('admin.colActions')}</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((u) => <UserRow key={u.id} user={u} onDisable={() => setDisabling(u)} />)}
                  {rows.length === 0 ? (
                    <tr><td colSpan={7}><EmptyState icon="users" title={t('admin.noUsers')} /></td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
            <Pager page={current} pages={pages} total={found.length} onPage={setPage} />
          </>
        ) : null}
      </div>
      {inviting ? <InviteDialog onClose={() => setInviting(false)} /> : null}
      {disabling ? <DisableDialog user={disabling} onClose={() => setDisabling(null)} /> : null}
    </>
  );
}
