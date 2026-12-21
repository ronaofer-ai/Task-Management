import { useState } from 'react';
import * as Tabs from '@radix-ui/react-tabs';
import { useTranslation } from 'react-i18next';
import { Icon } from '@taskflow/ui';
import { AdminOnly } from '../../components/AdminOnly';
import { useUsers } from '../../lib/admin';
import { useMe } from '../../lib/session';
import { TeamsTab } from './TeamsTab';
import { UsersTab } from './UsersTab';

function Admin() {
  const { t, i18n } = useTranslation();
  const orgName = useMe().data?.org.name;
  const users = useUsers();
  const [tab, setTab] = useState('users');
  const active = users.data?.filter((u) => u.status === 'active').length;
  return (
    <div className="page">
      <div className="page-h">
        <div>
          <div className="crumbs">{t('shell.administration')}</div>
          <h1>{t('admin.title')}</h1>
          <p>
            {orgName}
            {active === undefined ? '' : ` · ${t('admin.activeUsers', { n: active })}`}
          </p>
        </div>
      </div>
      <Tabs.Root value={tab} onValueChange={setTab} dir={i18n.dir()}>
        <Tabs.List className="tabs" aria-label={t('admin.title')}>
          <Tabs.Trigger value="users" className={`tab ${tab === 'users' ? 'on' : ''}`}>
            <Icon name="user" size="s" />
            {t('admin.tabUsers')}
          </Tabs.Trigger>
          <Tabs.Trigger value="teams" className={`tab ${tab === 'teams' ? 'on' : ''}`}>
            <Icon name="users" size="s" />
            {t('admin.tabTeams')}
          </Tabs.Trigger>
        </Tabs.List>
        <Tabs.Content value="users"><UsersTab /></Tabs.Content>
        <Tabs.Content value="teams"><TeamsTab /></Tabs.Content>
      </Tabs.Root>
    </div>
  );
}

/** Screen 13 – users and teams. The guests tab arrives with guests, in Milestone 13. */
export function AdminPage() {
  return <AdminOnly action="org.manageUsers"><Admin /></AdminOnly>;
}
