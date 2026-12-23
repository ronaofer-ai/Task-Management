import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import { memberTasksSchema, type Project, type ProjectMember } from '@taskflow/contracts';
import { PROJECT_ROLES, type ProjectRole } from '@taskflow/domain';
import { Avatar, Icon } from '@taskflow/ui';
import { Modal } from '../../components/Modal';
import { ApiError } from '../../lib/api';
import { useAddProjectTeam, useProjectCandidates, useRemoveProjectMember, useSetProjectMember } from '../../lib/projects';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';

function AddPeople({ project }: { project: Project }) {
  const { t } = useTranslation();
  const candidates = useProjectCandidates(project.id).data;
  const setMember = useSetProjectMember(project.id);
  const addTeam = useAddProjectTeam(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const [userId, setUserId] = useState('');
  const [teamId, setTeamId] = useState('');
  const busy = setMember.isPending || addTeam.isPending;
  const onError = (e: unknown) => toast(errorText(e), 'error');

  const submitUser = () => {
    const user = candidates?.users.find((u) => u.id === userId);
    if (!user) return toast(t('projects.errors.selectUser'), 'error');
    setMember.mutate(
      { userId, role: 'member' },
      {
        onSuccess: () => {
          setUserId('');
          toast(t('projects.memberAdded', { name: user.name }));
        },
        onError,
      },
    );
  };
  const submitTeam = () => {
    if (!teamId) return toast(t('projects.errors.selectTeam'), 'error');
    addTeam.mutate(teamId, {
      onSuccess: (saved) => {
        const added = saved.members.length - project.members.length;
        setTeamId('');
        toast(added > 0 ? t('projects.teamAdded', { n: added }) : t('projects.teamAlreadyIn'), added > 0 ? 'success' : 'info');
      },
      onError,
    });
  };
  return (
    <>
      <span className="row-flex">
        <select className="inp sm" style={{ width: 'auto' }} value={userId} aria-label={t('projects.selectUser')} onChange={(e) => setUserId(e.target.value)}>
          <option value="">{t('projects.selectUser')}</option>
          {candidates?.users.map((u) => <option key={u.id} value={u.id}>{u.name}{u.title ? ` · ${u.title}` : ''}</option>)}
        </select>
        <button type="button" className="btn sm" disabled={busy} onClick={submitUser}><Icon name="plus" size="s" />{t('projects.addUser')}</button>
      </span>
      <span className="row-flex">
        <select className="inp sm" style={{ width: 'auto' }} value={teamId} aria-label={t('projects.selectTeam')} onChange={(e) => setTeamId(e.target.value)}>
          <option value="">{t('projects.selectTeam')}</option>
          {candidates?.teams.map((team) => <option key={team.id} value={team.id}>{team.name} ({team.membersCount})</option>)}
        </select>
        <button type="button" className="btn sm" disabled={busy} onClick={submitTeam}><Icon name="users" size="s" />{t('projects.addTeam')}</button>
      </span>
    </>
  );
}

function RemoveDialog({ project, member, onClose }: { project: Project; member: ProjectMember; onClose: () => void }) {
  const { t } = useTranslation();
  const remove = useRemoveProjectMember(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const confirm = () =>
    remove.mutate(member.id, {
      onSuccess: () => {
        toast(t('projects.removed', { name: member.name }));
        onClose();
      },
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'MEMBER_HAS_TASKS') return;
        toast(errorText(e), 'error');
        onClose();
      },
    });
  const blocking = remove.error instanceof ApiError ? memberTasksSchema.safeParse(remove.error.body.details).data?.tasks : undefined;
  if (blocking) {
    return (
      <Modal icon="users" title={t('projects.removeBlockedTitle', { name: member.name })} sub={t('projects.errors.MEMBER_HAS_TASKS')} onClose={onClose} footer={null}>
        <ul className="tasklist">
          {blocking.map((task) => (
            <li key={task.id}><Link to={`/projects/${project.id}?task=${task.id}`}><bdi className="key">{task.key}</bdi> {task.title}</Link></li>
          ))}
        </ul>
      </Modal>
    );
  }
  return (
    <Modal
      icon="users"
      title={t('projects.removeTitle', { name: member.name })}
      sub={t('projects.removeText')}
      onClose={onClose}
      footer={<button type="button" className="btn dangerf" disabled={remove.isPending} onClick={confirm}>{t('projects.remove')}</button>}
    />
  );
}

/** PRJ-2, PRJ-7: people and whole teams, each person with one role. */
export function MembersTab({ project }: { project: Project }) {
  const { t } = useTranslation();
  const setMember = useSetProjectMember(project.id);
  const toast = useToast();
  const errorText = useErrorText();
  const [removing, setRemoving] = useState<ProjectMember | null>(null);
  const canEdit = project.allowedActions.includes('project.edit');
  const changeRole = (member: ProjectMember, role: ProjectRole) =>
    setMember.mutate(
      { userId: member.id, role },
      {
        onSuccess: () => toast(t('projects.roleChanged', { name: member.name, role: t(`projects.roles.${role}`) })),
        onError: (e) => toast(errorText(e), 'error'),
      },
    );
  return (
    <section className="card" aria-label={t('projects.membersTitle')}>
      <div className="card-h wrap">
        <h2>{t('projects.membersTitle')}</h2>
        <span className="count">{project.members.length}</span>
        <span className="spacer" />
        {canEdit ? <AddPeople project={project} /> : null}
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th scope="col">{t('projects.colName')}</th>
              <th scope="col">{t('projects.colRole')}</th>
              <th scope="col"><span className="sr">{t('admin.colActions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {project.members.map((m) => (
              <tr key={m.id}>
                <td>
                  <span className="uline">
                    <Avatar name={m.name} size="l" />
                    <span><b>{m.name}</b>{m.title ? <small>{m.title}</small> : null}</span>
                    {m.status !== 'active' ? <span className="chip">{t(`admin.status.${m.status}`)}</span> : null}
                  </span>
                </td>
                <td>
                  <select
                    className="inp sm"
                    style={{ width: 'auto' }}
                    aria-label={t('projects.roleOf', { name: m.name })}
                    value={setMember.isPending && setMember.variables.userId === m.id ? setMember.variables.role : m.role}
                    disabled={!canEdit || setMember.isPending}
                    onChange={(e) => changeRole(m, e.target.value as ProjectRole)}
                  >
                    {PROJECT_ROLES.map((role) => <option key={role} value={role}>{t(`projects.roles.${role}`)}</option>)}
                  </select>
                </td>
                <td style={{ textAlign: 'end' }}>
                  {canEdit ? (
                    <button type="button" className="btn sm danger" aria-label={`${t('projects.remove')}: ${m.name}`} onClick={() => setRemoving(m)}>
                      <Icon name="x" size="s" />
                      {t('projects.remove')}
                    </button>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card-b hint" style={{ borderTop: '1px solid var(--border-2)' }}>{t('projects.consultantHint')}</div>
      {removing ? <RemoveDialog project={project} member={removing} onClose={() => setRemoving(null)} /> : null}
    </section>
  );
}
