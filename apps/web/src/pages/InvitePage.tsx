import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { AcceptInvitationInput, InvitationInfo, Me } from '@taskflow/contracts';
import { passwordRuleFailures } from '@taskflow/domain';
import { Icon } from '@taskflow/ui';
import { FieldError } from '../components/FieldError';
import { AuthLayout } from '../layout/AuthLayout';
import { api, ApiError } from '../lib/api';
import { applyLocale, storedLocale } from '../lib/i18n';
import { ME_KEY } from '../lib/session';
import { useToast } from '../lib/toast';
import { useErrorText } from '../lib/useErrorText';

const PROBLEMS: Record<string, 'used' | 'expired' | 'invalid'> = {
  INVITATION_USED: 'used',
  INVITATION_EXPIRED: 'expired',
  INVITATION_INVALID: 'invalid',
  VALIDATION_FAILED: 'invalid',
};

/** The link no longer works: say why, and who can help. */
function InviteProblem({ error }: { error: unknown }) {
  const { t } = useTranslation();
  const kind = error instanceof ApiError ? PROBLEMS[error.code] : undefined;
  return (
    <>
      <div className="sentbox">
        <div className="si2" style={kind === 'used' ? undefined : { background: 'var(--surface-2)', color: 'var(--muted)' }}>
          <Icon name={kind === 'used' ? 'check' : 'info'} size="l" />
        </div>
        <h1 style={{ fontSize: 22 }}>{t(kind ? `invite.${kind}Title` : 'invite.errorTitle')}</h1>
        <p className="sub">{t(kind ? `invite.${kind}Text` : 'common.genericError')}</p>
      </div>
      <Link className="btn primary lg block" to="/login">{t('invite.goToSignIn')}</Link>
    </>
  );
}

function JoinForm({ info, token }: { info: InvitationInfo; token: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const errorText = useErrorText();
  const [name, setName] = useState(info.name);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const accept = useMutation({
    mutationFn: (body: AcceptInvitationInput) => api<Me>('/invitations/accept', { method: 'POST', body }),
    onSuccess: (me) => {
      qc.clear();
      qc.setQueryData(ME_KEY, me);
      applyLocale(me.locale);
      navigate('/', { replace: true });
      toast(i18n.t('auth.welcome', { name: me.name, lng: me.locale }));
    },
  });

  const failures = passwordRuleFailures(password);
  const rules = [
    { ok: !failures.includes('minLength'), text: t('invite.ruleLength') },
    { ok: !failures.includes('lettersAndDigits'), text: t('invite.ruleMix') },
    { ok: password.length > 0 && password === confirm, text: t('invite.ruleMatch') },
  ];
  const rulesMet = rules.every((r) => r.ok);
  const nameError = submitted && name.trim().length < 2 ? t('invite.errors.nameRequired') : null;
  const passwordError =
    submitted && !rulesMet ? t('invite.errors.WEAK_PASSWORD') : accept.error ? errorText(accept.error) : null;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (name.trim().length < 2 || !rulesMet) return;
    accept.mutate({ token, name: name.trim(), password, locale: storedLocale() });
  };

  if (accept.error instanceof ApiError && accept.error.code.startsWith('INVITATION_')) {
    return <InviteProblem error={accept.error} />;
  }

  return (
    <>
      <h1>{t('invite.title')}</h1>
      <p className="sub">{t('invite.subtitle')}</p>
      <div className="invite-org">
        <div className="org-mark" aria-hidden="true">{info.orgName.trim()[0]?.toUpperCase()}</div>
        <div style={{ flex: 1 }}>
          <b style={{ fontWeight: 600 }}>{info.orgName}</b>
          <div className="sm muted">
            {t('invite.invitedBy', { name: info.inviterName })}
            {info.teamName ? ` · ${info.teamName}` : ''}
          </div>
        </div>
      </div>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label className="lb" htmlFor="iv-mail">{t('invite.email')}</label>
          <input id="iv-mail" className="inp" type="email" value={info.email} readOnly dir="ltr" autoComplete="username" />
        </div>
        <div className="field">
          <label className="lb" htmlFor="iv-fullname">
            {t('invite.fullName')} <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="iv-fullname"
            className={`inp ${nameError ? 'bad' : ''}`}
            value={name}
            autoComplete="name"
            maxLength={120}
            required
            aria-invalid={!!nameError}
            aria-describedby={nameError ? 'iv-fullname-err' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          <FieldError id="iv-fullname-err">{nameError}</FieldError>
        </div>
        <div className="field">
          <label className="lb" htmlFor="iv-pass">
            {t('invite.password')} <span className="req" aria-hidden="true">*</span>
          </label>
          <div className="pw">
            <input
              id="iv-pass"
              className={`inp ${passwordError ? 'bad' : ''}`}
              type={show ? 'text' : 'password'}
              dir="ltr"
              value={password}
              maxLength={128}
              required
              autoComplete="new-password"
              aria-invalid={!!passwordError}
              aria-describedby={`iv-rules${passwordError ? ' iv-pass-err' : ''}`}
              onChange={(e) => {
                setPassword(e.target.value);
                if (accept.error) accept.reset();
              }}
            />
            <button
              type="button"
              onClick={() => setShow((v) => !v)}
              aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
              aria-pressed={show}
            >
              <Icon name={show ? 'eyeoff' : 'eye'} size="s" />
            </button>
          </div>
          <FieldError id="iv-pass-err">{passwordError}</FieldError>
        </div>
        <div className="field">
          <label className="lb" htmlFor="iv-confirm">
            {t('invite.confirm')} <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="iv-confirm"
            className="inp"
            type={show ? 'text' : 'password'}
            dir="ltr"
            value={confirm}
            maxLength={128}
            required
            autoComplete="new-password"
            onChange={(e) => setConfirm(e.target.value)}
          />
        </div>
        <ul className="reqs" id="iv-rules" aria-label={t('invite.rules')}>
          {rules.map((r) => (
            <li key={r.text} className={r.ok ? 'ok' : ''}>
              <Icon name={r.ok ? 'checkc' : 'info'} size="s" />
              {r.text}
            </li>
          ))}
          <li>
            <Icon name="shield" size="s" />
            {t('invite.ruleBreached')}
          </li>
        </ul>
        <button className="btn primary lg block" type="submit" disabled={accept.isPending}>
          <Icon name="check" size="s" />
          {accept.isPending ? t('invite.submitting') : t('invite.submit')}
        </button>
      </form>
      <Link className="btn ghost block" style={{ marginTop: 8 }} to="/login">
        <Icon name="back" size="s" />
        {t('invite.backToSignIn')}
      </Link>
    </>
  );
}

/** Screen 2 – joining from an invitation, with email and password (other methods arrive in Milestone 3). */
export function InvitePage() {
  const { t } = useTranslation();
  const [locale, setLocale] = useState(storedLocale);
  const token = useLocation().hash.slice(1);
  const info = useQuery({
    queryKey: ['invitation', token],
    queryFn: () => api<InvitationInfo>('/invitations/lookup', { method: 'POST', body: { token } }),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  return (
    <AuthLayout
      locale={locale}
      onLocale={(next) => {
        setLocale(next);
        applyLocale(next);
      }}
    >
      {info.isPending ? <div role="status" className="muted">{t('common.loading')}</div> : null}
      {info.error ? <InviteProblem error={info.error} /> : null}
      {info.data ? <JoinForm key={token} info={info.data} token={token} /> : null}
    </AuthLayout>
  );
}
