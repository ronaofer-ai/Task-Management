import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Locale } from '@taskflow/domain';
import { Icon, LogoMark } from '@taskflow/ui';
import { LangToggle } from './LangToggle';

const MOCK_COLUMNS = [
  ['var(--st-todo)', 'var(--warn)', 'var(--ok)'],
  ['var(--crit)', 'var(--ok)'],
  ['var(--ok)', 'var(--warn)'],
  ['var(--ok)', 'var(--ok)', 'var(--ok)'],
];

/** Frame of the screens before sign-in: brand panel, language switch and a form. */
export function AuthLayout({ locale, onLocale, children }: { locale: Locale; onLocale: (l: Locale) => void; children: ReactNode }) {
  const { t } = useTranslation();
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
          <LangToggle value={locale} onChange={onLocale} variant="light" />
        </div>
        <div className="auth-form">
          <div className="lmark" style={{ marginBottom: 26, color: 'var(--navy)' }}>
            <LogoMark />
            TASKFLOW
          </div>
          {children}
        </div>
        <div className="sm faint" style={{ textAlign: 'center' }}>
          © 2026 TASKFLOW
        </div>
      </main>
    </div>
  );
}
