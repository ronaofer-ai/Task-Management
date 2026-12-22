import type { Locale } from '@taskflow/domain';
import { useTranslation } from 'react-i18next';
import { applyLocale } from '../lib/i18n';
import { useUpdateMe } from '../lib/session';
import { useToast } from '../lib/toast';

/** Switches the interface language at once and saves it to the user (ORG-5). Reverts if saving fails. */
export function useChangeLocale(current: Locale) {
  const update = useUpdateMe();
  const toast = useToast();
  const { t } = useTranslation();
  return (next: Locale) => {
    if (next === current) return;
    applyLocale(next);
    update.mutate(
      { locale: next },
      {
        onError: () => {
          applyLocale(current);
          toast(t('common.genericError'), 'error');
        },
      },
    );
  };
}
