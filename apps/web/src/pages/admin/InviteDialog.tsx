import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { inviteUserSchema, type AssignableRole } from '@taskflow/contracts';
import { Icon } from '@taskflow/ui';
import { FieldError } from '../../components/FieldError';
import { Modal } from '../../components/Modal';
import { useInviteUser, useTeams } from '../../lib/admin';
import { ApiError } from '../../lib/api';
import { useToast } from '../../lib/toast';
import { useErrorText } from '../../lib/useErrorText';

export function InviteDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const teams = useTeams();
  const invite = useInviteUser();
  const toast = useToast();
  const errorText = useErrorText();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [systemRole, setRole] = useState<AssignableRole>('user');
  const [teamId, setTeamId] = useState('');
  const [errors, setErrors] = useState<{ email?: string | undefined; name?: string | undefined }>({});

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = inviteUserSchema.safeParse({
      email,
      systemRole,
      ...(name.trim() ? { name } : {}),
      ...(teamId ? { teamId } : {}),
    });
    if (!parsed.success) {
      const bad = new Set(parsed.error.issues.map((i) => i.path[0]));
      setErrors({
        email: bad.has('email') ? t('auth.errors.invalidEmail') : undefined,
        name: bad.has('name') ? t('admin.errors.nameTooShort') : undefined,
      });
      return;
    }
    setErrors({});
    invite.mutate(parsed.data, {
      onSuccess: (user) => {
        toast(t('admin.inviteSent', { email: user.email }));
        onClose();
      },
      onError: (error) => {
        if (error instanceof ApiError && error.code === 'EMAIL_TAKEN') {
          setErrors({ email: errorText(error) });
          return;
        }
        toast(errorText(error), 'error');
        // The user was created; only the email failed. The list shows them with "send again".
        if (error instanceof ApiError && error.code === 'MAIL_FAILED') onClose();
      },
    });
  };

  return (
    <Modal
      icon="mail"
      title={t('admin.inviteUser')}
      sub={t('admin.inviteSub')}
      onClose={onClose}
      footer={
        <button className="btn primary" type="submit" form="invite-form" disabled={invite.isPending}>
          <Icon name="send" size="s" />
          {t('admin.sendInvite')}
        </button>
      }
    >
      <form id="invite-form" onSubmit={submit} noValidate>
        <div className="field">
          <label className="lb" htmlFor="in-email">
            {t('admin.colEmail')} <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="in-email"
            className={`inp ${errors.email ? 'bad' : ''}`}
            type="email"
            dir="ltr"
            required
            placeholder="name@company.com"
            value={email}
            aria-invalid={!!errors.email}
            aria-describedby={errors.email ? 'in-email-err' : undefined}
            onChange={(e) => setEmail(e.target.value)}
          />
          <FieldError id="in-email-err">{errors.email}</FieldError>
        </div>
        <div className="field">
          <label className="lb" htmlFor="in-name">{t('invite.fullName')}</label>
          <input
            id="in-name"
            className={`inp ${errors.name ? 'bad' : ''}`}
            value={name}
            maxLength={120}
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? 'in-name-err' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError id="in-name-err">{errors.name}</FieldError>
        </div>
        <div className="form-grid">
          <div className="field">
            <label className="lb" htmlFor="in-role">{t('admin.colRole')}</label>
            <select id="in-role" className="inp" value={systemRole} onChange={(e) => setRole(e.target.value as AssignableRole)}>
              <option value="user">{t('profile.roles.user')}</option>
              <option value="admin">{t('profile.roles.admin')}</option>
            </select>
          </div>
          <div className="field">
            <label className="lb" htmlFor="in-team">{t('admin.team')}</label>
            <select id="in-team" className="inp" value={teamId} onChange={(e) => setTeamId(e.target.value)}>
              <option value="">—</option>
              {teams.data?.map((team) => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>
          </div>
        </div>
      </form>
    </Modal>
  );
}
