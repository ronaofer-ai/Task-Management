import { useCallback, useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { signInSchema, type SignInInput } from '@taskflow/contracts';
import { Icon, LogoMark } from '@taskflow/ui';
import { ApiError } from '../lib/api';
import { formatCountdown } from '../lib/countdown';
import { applyLocale, storedLocale } from '../lib/i18n';
import { useSignIn } from '../lib/session';
import { useToast } from '../lib/toast';
import { LangToggle } from '../layout/LangToggle';

const MOCK_COLUMNS = [
  ['var(--st-todo)', 'var(--warn)', 'var(--ok)'],
  ['var(--crit)', 'var(--ok)'],
  ['var(--ok)', 'var(--warn)'],
  ['var(--ok)', 'var(--ok)', 'var(--ok)'],
];

/**
 * Lock message with a countdown until the lock is released (CHG-1 in prd.md).
 * Screen readers get the message once, in whole minutes: only the aria-hidden copy ticks.
 * At zero it calls onDone, which removes the message so the user can try again.
 */
function LockCountdown({ until, onDone }: { until: number; onDone: () => void }) {
  const { t } = useTranslation();
  const [now, setNow] = useState(() => Date.now());
  const [minutes] = useState(() => Math.max(1, Math.ceil((until - Date.now()) / 60000)));
  useEffect(() => {
    const id = window.setInterval(() => {
      const current = Date.now();
      if (current >= until) {
        window.clearInterval(id);
        onDone();
      } else {
        setNow(current);
      }
    }, 250);
    return () => window.clearInterval(id);
  }, [until, onDone]);
  const left = Math.max(0, Math.ceil((until - now) / 1000));
  return (
    <span className="err" id="lpass-err" role="alert">
      <Icon name="alert" size="xs" />
      <span className="sr">{t('auth.errors.ACCOUNT_LOCKED', { minutes })}</span>
      <span aria-hidden="true" data-testid="lock-countdown">
        {t('auth.lockedCountdown', { time: formatCountdown(left) })}
      </span>
    </span>
  );
}

/** Screen 1 – sign in. Milestone 1: email and password only. */
export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const signIn = useSignIn();
  const [show, setShow] = useState(false);
  const [locale, setLocale] = useState(storedLocale);
  const [lockedUntil, setLockedUntil] = useState<number | null>(null);
  const { register, handleSubmit, formState } = useForm<SignInInput>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: '', password: '' },
  });

  const changeLocale = (l: typeof locale) => {
    setLocale(l);
    applyLocale(l);
  };

  const onSubmit = handleSubmit((values) =>
    signIn.mutate(values, {
      onSuccess: (me) => {
        applyLocale(me.locale);
        const from = (location.state as { from?: string } | null)?.from;
        navigate(from && from !== '/login' ? from : '/', { replace: true });
        toast(i18n.t('auth.welcome', { name: me.name, lng: me.locale }));
      },
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'ACCOUNT_LOCKED') {
          const details = e.body.details ?? {};
          const seconds =
            typeof details.secondsLeft === 'number'
              ? details.secondsLeft
              : (typeof details.minutes === 'number' ? details.minutes : 15) * 60;
          setLockedUntil(Date.now() + seconds * 1000);
        } else {
          setLockedUntil(null);
        }
      },
    }),
  );

  const serverError = (() => {
    const e = signIn.error;
    if (!e) return null;
    if (e instanceof ApiError && i18n.exists(`auth.errors.${e.code}`)) {
      return t(`auth.errors.${e.code}`, { minutes: e.body.details?.minutes ?? 15 });
    }
    return t('common.genericError');
  })();
  const emailError = formState.errors.email ? t('auth.errors.invalidEmail') : null;
  const locked = lockedUntil !== null && !formState.errors.password;
  const passError = formState.errors.password ? t('auth.errors.passwordRequired') : locked ? null : serverError;
  const resetSignIn = signIn.reset;
  const endLock = useCallback(() => {
    setLockedUntil(null);
    resetSignIn();
  }, [resetSignIn]);

  return (
    <div className="auth">
      <aside className="auth-side">
        <div className="lmark">
          <LogoMark />
          TASKFLOW
        </div>
        <h2>{t('auth.sideTitle')}</h2>
        <p>{t('auth.sideText')}</p>
        <div className="feat">
          <div>
            <span className="fi"><Icon name="users" size="s" /></span>
            {t('auth.featOwners')}
          </div>
          <div>
            <span className="fi"><Icon name="zap" size="s" /></span>
            {t('auth.featRisk')}
          </div>
          <div>
            <span className="fi"><Icon name="shield" size="s" /></span>
            {t('auth.featNoSilent')}
          </div>
        </div>
        <div className="mock" aria-hidden="true">
          {MOCK_COLUMNS.map((col, i) => (
            <div className="mcol" key={i}>
              <div className="mh2" />
              {col.map((c, j) => (
                <div className="mc" key={j} style={{ ['--c' as string]: c }}>
                  <i />
                  <i />
                </div>
              ))}
            </div>
          ))}
        </div>
      </aside>
      <main className="auth-main">
        <div className="auth-top">
          <span />
          <LangToggle value={locale} onChange={changeLocale} variant="light" />
        </div>
        <div className="auth-form">
          <div className="lmark" style={{ marginBottom: 26, color: 'var(--navy)' }}>
            <LogoMark />
            TASKFLOW
          </div>
          <h1>{t('auth.signInTitle')}</h1>
          <p className="sub">{t('app.orgWorkspace')}</p>
          <form onSubmit={onSubmit} noValidate>
            <div className="field">
              <label className="lb" htmlFor="lemail">{t('auth.email')}</label>
              <input
                id="lemail"
                className={`inp ${emailError ? 'bad' : ''}`}
                type="email"
                dir="ltr"
                autoComplete="username"
                aria-invalid={!!emailError}
                aria-describedby={emailError ? 'lemail-err' : undefined}
                {...register('email')}
              />
              {emailError ? (
                <span className="err" id="lemail-err" role="alert">
                  <Icon name="alert" size="xs" />
                  {emailError}
                </span>
              ) : null}
            </div>
            <div className="field">
              <label className="lb" htmlFor="lpass">{t('auth.password')}</label>
              <div className="pw">
                <input
                  id="lpass"
                  className={`inp ${passError || locked ? 'bad' : ''}`}
                  type={show ? 'text' : 'password'}
                  dir="ltr"
                  autoComplete="current-password"
                  placeholder="••••••••"
                  aria-invalid={!!passError || locked}
                  aria-describedby={passError || locked ? 'lpass-err' : undefined}
                  {...register('password')}
                />
                <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')} aria-pressed={show}>
                  <Icon name={show ? 'eyeoff' : 'eye'} size="s" />
                </button>
              </div>
              {locked && lockedUntil !== null ? (
                <LockCountdown key={lockedUntil} until={lockedUntil} onDone={endLock} />
              ) : passError ? (
                <span className="err" id="lpass-err" role="alert">
                  <Icon name="alert" size="xs" />
                  {passError}
                </span>
              ) : null}
            </div>
            <button className="btn primary lg block" type="submit" disabled={signIn.isPending}>
              {signIn.isPending ? t('auth.signingIn') : t('auth.signIn')}
            </button>
          </form>
        </div>
        <div className="sm faint" style={{ textAlign: 'center' }}>
          © 2026 TASKFLOW
        </div>
      </main>
    </div>
  );
}
