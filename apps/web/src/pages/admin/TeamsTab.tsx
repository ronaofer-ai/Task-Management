import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { AdminUser, Team } from '@taskflow/contracts';
import { Avatar, EmptyState, Icon } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { Modal } from '../../components/Modal';
import { useCreateTeam, useRenameTeam, useSetTeamLead, useSetTeamMember, useTeams, useUsers } from '../../lib/admin';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';

function NewTeamDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const create = useCreateTeam();
  const toast = useToast();
  const errorText = useErrorText();
  const [name, setName] = useState('');
  const [missing, setMissing] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setMissing(true);
      return;
    }
    create.mutate(name.trim(), {
      onSuccess: () => {
        toast(t('admin.teamCreated'));
        onClose();
      },
      onError: (error) => toast(errorText(error), 'error'),
    });
  };
  return (
    <Modal
      icon="users"
      title={t('admin.newTeam')}
      onClose={onClose}
      footer={
        <button className="btn primary" type="submit" form="team-form" disabled={create.isPending}>
          {t('admin.create')}
        </button>
      }
    >
      <form id="team-form" onSubmit={submit} noValidate>
        <div className="field">
          <label className="lb" htmlFor="nt-name">
            {t('admin.teamName')} <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="nt-name"
            className={`inp ${missing ? 'bad' : ''}`}
            value={name}
            maxLength={80}
            required
            aria-invalid={missing}
            aria-describedby={missing ? 'nt-name-err' : undefined}
            onChange={(e) => {
              setName(e.target.value);
              setMissing(false);
            }}
          />
          <FieldError id="nt-name-err">{missing ? t('admin.errors.teamNameRequired') : null}</FieldError>
        </div>
      </form>
    </Modal>
  );
}

function RenameForm({ team, onDone }: { team: Team; onDone: () => void }) {
  const { t } = useTranslation();
  const rename = useRenameTeam();
  const toast = useToast();
  const errorText = useErrorText();
  const [name, setName] = useState(team.name);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast(t('admin.errors.teamNameRequired'), 'error');
      return;
    }
    rename.mutate(
      { id: team.id, name: name.trim() },
      {
        onSuccess: () => {
          toast(t('admin.teamRenamed'));
          onDone();
        },
        onError: (error) => toast(errorText(error), 'error'),
      },
    );
  };
  return (
    <form
      className="row-flex"
      style={{ flex: 1, flexWrap: 'nowrap' }}
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onDone();
      }}
    >
      <input
        className="inp sm"
        style={{ flex: 1, minWidth: 0 }}
        value={name}
        maxLength={80}
        autoFocus
        aria-label={t('admin.teamName')}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="btn sm icon primary" aria-label={t('common.save')} disabled={rename.isPending}>
        <Icon name="check" size="s" />
      </button>
      <button type="button" className="btn sm icon" aria-label={t('common.cancel')} onClick={onDone}>
        <Icon name="x" size="s" />
      </button>
    </form>
  );
}

/** One team: members, and at most one lead chosen from them (ORG-3, ORG-7). */
function TeamCard({ team, users }: { team: Team; users: AdminUser[] }) {
  const { t } = useTranslation();
  const toast = useToast();
  const errorText = useErrorText();
  const setMember = useSetTeamMember();
  const setLead = useSetTeamLead();
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState('');
  const busy = setMember.isPending || setLead.isPending;
  const onError = (e: unknown) => toast(errorText(e), 'error');
  const memberIds = new Set(team.members.map((m) => m.id));
  const others = users.filter((u) => !memberIds.has(u.id) && u.status !== 'disabled');

  const add = (e: FormEvent) => {
    e.preventDefault();
    const user = others.find((u) => u.id === adding);
    if (!user) {
      toast(t('admin.errors.selectUser'), 'error');
      return;
    }
    setMember.mutate(
      { teamId: team.id, userId: user.id, member: true },
      {
        onSuccess: () => {
          setAdding('');
          toast(t('admin.memberAdded', { name: user.name }));
        },
        onError,
      },
    );
  };

  return (
    <section className="card" aria-label={team.name}>
      <div className="card-h">
        {editing ? (
          <RenameForm team={team} onDone={() => setEditing(false)} />
        ) : (
          <>
            <h2>
              <Icon name="users" size="s" />
              {team.name}
            </h2>
            <span className="count" title={t('admin.membersCount', { n: team.members.length })}>{team.members.length}</span>
            <span className="spacer" />
            <button
              type="button"
              className="btn sm icon ghost"
              aria-label={t('admin.rename', { name: team.name })}
              title={t('admin.rename', { name: team.name })}
              onClick={() => setEditing(true)}
            >
              <Icon name="edit" size="s" />
            </button>
          </>
        )}
      </div>
      <div className="card-b" style={{ paddingTop: 6 }}>
        {team.members.map((m) => (
          <div className="mem" key={m.id}>
            <Avatar name={m.name} size="s" />
            <span style={{ flex: 1, minWidth: 0 }}>
              {m.name}
              {m.title ? <span className="sm muted"> · {m.title}</span> : null}
              {m.isLead || m.status !== 'active' ? (
                <span className="row-flex" style={{ gap: 4 }}>
                  {m.isLead ? <span className="chip blue">{t('admin.lead')}</span> : null}
                  {m.status !== 'active' ? <span className="chip">{t(`admin.status.${m.status}`)}</span> : null}
                </span>
              ) : null}
            </span>
            <button
              type="button"
              className="btn sm"
              disabled={busy}
              aria-label={t(m.isLead ? 'admin.clearLeadOf' : 'admin.makeLeadOf', { name: m.name, team: team.name })}
              onClick={() =>
                setLead.mutate(
                  { teamId: team.id, userId: m.isLead ? null : m.id },
                  {
                    onSuccess: () => toast(m.isLead ? t('admin.leadCleared') : t('admin.leadChanged', { name: m.name })),
                    onError,
                  },
                )
              }
            >
              {t(m.isLead ? 'admin.clearLead' : 'admin.makeLead')}
            </button>
            <button
              type="button"
              className="btn sm icon ghost"
              disabled={busy}
              aria-label={t('admin.removeMember', { name: m.name, team: team.name })}
              title={t('admin.removeMember', { name: m.name, team: team.name })}
              onClick={() => setMember.mutate({ teamId: team.id, userId: m.id, member: false }, { onError })}
            >
              <Icon name="x" size="s" />
            </button>
          </div>
        ))}
        {team.members.length === 0 ? <div className="muted sm" style={{ padding: '8px 0' }}>{t('admin.noMembers')}</div> : null}
        <form className="row-flex" style={{ marginTop: 10, flexWrap: 'nowrap' }} onSubmit={add}>
          <select className="inp sm" value={adding} aria-label={t('admin.addMemberTo', { team: team.name })} onChange={(e) => setAdding(e.target.value)}>
            <option value="">{t('admin.addMember')}</option>
            {others.map((u) => (
              <option key={u.id} value={u.id}>{u.name}</option>
            ))}
          </select>
          <button type="submit" className="btn sm icon" aria-label={t('admin.addTo', { team: team.name })} disabled={busy}>
            <Icon name="plus" size="s" />
          </button>
        </form>
      </div>
    </section>
  );
}

export function TeamsTab() {
  const { t } = useTranslation();
  const errorText = useErrorText();
  const teams = useTeams();
  const users = useUsers();
  const [creating, setCreating] = useState(false);
  return (
    <>
      <div className="row-flex" style={{ marginBottom: 14 }}>
        <span className="muted">{t('admin.teamsIntro')}</span>
        <span className="spacer" />
        <button type="button" className="btn primary" onClick={() => setCreating(true)}>
          <Icon name="plus" size="s" />
          {t('admin.newTeam')}
        </button>
      </div>
      {teams.isPending ? <div className="muted" role="status">{t('common.loading')}</div> : null}
      {teams.error ? <div role="alert">{errorText(teams.error)}</div> : null}
      {teams.data?.length === 0 ? <div className="card"><EmptyState icon="users" title={t('admin.noTeams')} /></div> : null}
      <div className="team-grid">
        {teams.data?.map((team) => <TeamCard key={team.id} team={team} users={users.data ?? []} />)}
      </div>
      {creating ? <NewTeamDialog onClose={() => setCreating(false)} /> : null}
    </>
  );
}
