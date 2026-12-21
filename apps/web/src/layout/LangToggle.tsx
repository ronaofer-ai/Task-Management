import { useTranslation } from 'react-i18next';
import type { Locale } from '@taskflow/domain';

/** Hebrew / English switch (prototype `langToggle`). `variant` is "top" on the navy bar, "light" on the sign-in screen. */
export function LangToggle({ value, onChange, variant }: { value: Locale; onChange: (l: Locale) => void; variant: 'top' | 'light' }) {
  const { t } = useTranslation();
  return (
    <div className={`langt ${variant}`} role="group" aria-label={t('common.language')}>
      <button type="button" lang="he" className={value === 'he' ? 'on' : ''} aria-pressed={value === 'he'} title={t('common.hebrew')} onClick={() => onChange('he')}>
        עב
      </button>
      <button type="button" lang="en" className={value === 'en' ? 'on' : ''} aria-pressed={value === 'en'} title={t('common.english')} onClick={() => onChange('en')}>
        EN
      </button>
    </div>
  );
}
