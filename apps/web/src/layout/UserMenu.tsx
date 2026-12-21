import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as Menu from '@radix-ui/react-dropdown-menu';
import type { Me } from '@taskflow/contracts';
import type { Locale } from '@taskflow/domain';
import { Avatar, Icon } from '@taskflow/ui';
import { useSignOut } from '../lib/session';
import { useToast } from '../lib/toast';
import { applyLocale } from '../lib/i18n';

/** User menu (prototype popover "user"): profile, language, sign out. */
export function UserMenu({ me, onChangeLocale }: { me: Me; onChangeLocale: (l: Locale) => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const toast = useToast();
  const other: Locale = me.locale === 'he' ? 'en' : 'he';

  const doSignOut = () =>
    signOut.mutate(undefined, {
      onSuccess: () => {
        applyLocale(me.locale);
        navigate('/login', { replace: true });
        toast(t('auth.signedOut', { name: me.name }), 'info');
      },
      onError: () => toast(t('common.genericError'), 'error'),
    });

  return (
    <Menu.Root>
      <Menu.Trigger className="tav">
        <Avatar name={me.name} />
        <span className="sr">{t('shell.userMenu')}</span>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content className="pop" style={{ width: 260 }} sideOffset={6} align="end">
          <div style={{ padding: 12, display: 'flex', gap: 10, alignItems: 'center', borderBottom: '1px solid var(--border-2)' }}>
            <Avatar name={me.name} size="l" />
            <div style={{ minWidth: 0 }}>
              <b style={{ fontWeight: 600 }}>{me.name}</b>
              <div className="sm muted ltr" style={{ textAlign: 'start' }}>
                {me.email}
              </div>
            </div>
          </div>
          <div className="pl">
            <Menu.Item className="po" onSelect={() => navigate('/profile')}>
              <Icon name="user" size="s" />
              {t('shell.profile')}
            </Menu.Item>
            <Menu.Item className="po" onSelect={() => onChangeLocale(other)} lang={other}>
              <Icon name="globe" size="s" />
              {other === 'en' ? t('common.english') : t('common.hebrew')}
            </Menu.Item>
            <Menu.Separator className="sep" />
            <Menu.Item className="po danger" onSelect={doSignOut}>
              <Icon name="logout" size="s" />
              {t('shell.signOut')}
            </Menu.Item>
          </div>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
