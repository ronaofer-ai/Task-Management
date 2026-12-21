import { useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import type { Me } from '@taskflow/contracts';
import type { Locale } from '@taskflow/domain';
import { Avatar, Icon } from '@taskflow/ui';
import { applyLocale } from '../lib/i18n';
import { useMe, useSignOut, useUpdateMe } from '../lib/session';
import { useToast } from '../lib/toast';

/** Screen 12 – profile. Milestone 1: name and interface language only. */
export function ProfilePage() {
  const { t } = useTranslation();
  const me = useMe().data as Me;
  const update = useUpdateMe();
  const signOut = useSignOut();
  const toast = useToast();
  const navigate = useNavigate();
  const [name, setName] = useState(me.name);
  const [locale, setLocale] = useState<Locale>(me.locale);
  const [nameError, setNameError] = useState(false);
  const canName = me.allowedActions.includes('profile.updateName');
  const canLocale = me.allowedActions.includes('profile.updateLocale');

  const save = () => {
    const trimmed = name.trim();
    if (trimmed.length < 2) {
      setNameError(true);
      return;
    }
    setNameError(false);
    const input = {
      ...(canName && trimmed !== me.name ? { name: trimmed } : {}),
      ...(canLocale && locale !== me.locale ? { locale } : {}),
    };
    if (Object.keys(input).length === 0) {
      toast(t('profile.saved'));
      return;
    }
    update.mutate(input, {
      onSuccess: (next) => {
        applyLocale(next.locale);
        toast(t('profile.saved', { lng: next.locale }));
      },
      onError: () => toast(t('common.genericError'), 'error'),
    });
  };

  const doSignOut = () =>
    signOut.mutate(undefined, {
      onSuccess: () => {
        navigate('/login', { replace: true });
        toast(t('auth.signedOut', { name: me.name }), 'info');
      },
    });

  return (
    <div className="page" style={{ maxWidth: 960 }}>
      <div className="page-h">
        <div>
          <h1>{t('profile.title')}</h1>
          <p>{t('profile.subtitle')}</p>
        </div>
        <span className="spacer" />
        <button type="button" className="btn" onClick={doSignOut}>
          <Icon name="logout" size="s" />
          {t('shell.signOut')}
        </button>
        <button type="button" className="btn primary" onClick={save} disabled={update.isPending}>
          <Icon name="check" size="s" />
          {t('profile.save')}
        </button>
      </div>
      <div className="stack">
        <section className="card">
          <div className="prof-head">
            <Avatar name={me.name} size="xl" />
            <div style={{ flex: 1 }}>
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>{me.name}</h2>
              <div className="muted">
                {me.title ? `${me.title} · ` : ''}
                {t(`profile.roles.${me.systemRole}`)}
              </div>
            </div>
          </div>
          <div className="card-b" style={{ borderTop: '1px solid var(--border-2)' }}>
            <div className="form-grid">
              <div className="field">
                <label className="lb" htmlFor="pf-name">{t('profile.fullName')}</label>
                <input
                  id="pf-name"
                  className={`inp ${nameError ? 'bad' : ''}`}
                  value={name}
                  disabled={!canName}
                  aria-invalid={nameError}
                  aria-describedby={nameError ? 'pf-name-err' : undefined}
                  onChange={(e) => setName(e.target.value)}
                />
                {nameError ? (
                  <span className="err" id="pf-name-err" role="alert">
                    <Icon name="alert" size="xs" />
                    {t('profile.nameRequired')}
                  </span>
                ) : null}
              </div>
              <div className="field">
                <label className="lb" htmlFor="pf-email">{t('profile.email')}</label>
                <input id="pf-email" className="inp" value={me.email} readOnly dir="ltr" />
              </div>
              <div className="field">
                <label className="lb" htmlFor="pf-lang">{t('profile.language')}</label>
                <select id="pf-lang" className="inp" value={locale} disabled={!canLocale} onChange={(e) => setLocale(e.target.value as Locale)}>
                  <option value="he" lang="he">עברית</option>
                  <option value="en" lang="en">English</option>
                </select>
              </div>
              <div className="field">
                <label className="lb" htmlFor="pf-org">{t('profile.organization')}</label>
                <input id="pf-org" className="inp" value={me.org.name} readOnly />
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
