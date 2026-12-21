import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Me } from '@taskflow/contracts';
import { EmptyState } from '@taskflow/ui';
import { useMe } from '../lib/session';

/** Shows a management screen only when the server allows it. The API answers 403 regardless of this check. */
export function AdminOnly({ action, children }: { action: Me['allowedActions'][number]; children: ReactNode }) {
  const { t } = useTranslation();
  if (useMe().data?.allowedActions.includes(action)) return children;
  return (
    <div className="page">
      <h1 className="sr">{t('shell.administration')}</h1>
      <EmptyState icon="lock" title={t('admin.adminOnly')} sub={t('admin.adminOnlySub')} />
    </div>
  );
}
