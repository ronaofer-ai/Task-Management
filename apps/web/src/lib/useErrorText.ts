import { useTranslation } from 'react-i18next';
import { ApiError } from './api';

/** The message of an API error in the interface language, by its `messageKey`. */
export function useErrorText() {
  const { t, i18n } = useTranslation();
  return (error: unknown): string => {
    if (error instanceof ApiError) {
      if (error.code === 'FORBIDDEN') return t('admin.errors.FORBIDDEN');
      if (i18n.exists(error.body.messageKey)) return t(error.body.messageKey);
    }
    return t('common.genericError');
  };
}
