import { useEffect, useState, type ReactNode } from 'react';
import { NavLink, useLocation, useMatch } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as Popover from '@radix-ui/react-popover';
import type { Me } from '@taskflow/contracts';
import { EmptyState, Icon, LogoMark, type IconName } from '@taskflow/ui';
import { useProjects } from '../lib/projects';
import { LangToggle } from './LangToggle';
import { ProjectPicker } from './ProjectPicker';
import { UserMenu } from './UserMenu';
import { useChangeLocale } from './useChangeLocale';

const COLLAPSE_KEY = 'taskflow.sidebarCollapsed';

/** App shell (prototype `shell()`): navy top bar, sidebar on the inline-start side, scrolling main area. */
export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const { t } = useTranslation();
  const location = useLocation();
  const changeLocale = useChangeLocale(me.locale);
  // The mobile menu stays open only on the page where it was opened, so navigating closes it.
  const [navOpenAt, setNavOpenAt] = useState<string | null>(null);
  const mobileNav = navOpenAt === location.pathname;
  const setMobileNav = (open: boolean) => setNavOpenAt(open ? location.pathname : null);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const isCollapsed = collapsed && !mobileNav;

  useEffect(() => {
    if (!mobileNav) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpenAt(null);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileNav]);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem(COLLAPSE_KEY, c ? '0' : '1');
      return !c;
    });
  };

  const projectId = useMatch('/projects/:projectId/*')?.params.projectId;
  const projects = useProjects().data?.projects;
  const project = projects?.find((p) => p.id === projectId);
  const canUsers = me.allowedActions.includes('org.manageUsers');
  const canSettings = me.allowedActions.includes('org.manageSettings');
  const navItem = (to: string, icon: IconName, label: string) => (
    <NavLink
      to={to}
      end
      className={({ isActive }) => `snav ${isActive ? 'on' : ''}`}
      title={isCollapsed ? label : undefined}
      aria-label={isCollapsed ? label : undefined}
    >
      <Icon name={icon} />
      <span className="lbl">{label}</span>
    </NavLink>
  );

  return (
    <div className={`app ${mobileNav ? 'mnav' : ''}`}>
      <header className="topbar">
        <button
          type="button"
          className="tbtn hamb"
          aria-label={t('shell.menu')}
          aria-expanded={mobileNav}
          aria-controls="sidebar"
          onClick={() => setMobileNav(!mobileNav)}
        >
          <Icon name={mobileNav ? 'x' : 'menu'} />
        </button>
        <NavLink
          to="/"
          className="logo"
          aria-label={`TASKFLOW – ${t('shell.myWork')}`}
          title={t('shell.myWork')}
          onClick={() => document.getElementById('main')?.scrollTo({ top: 0 })}
        >
          <LogoMark />
          <span>TASKFLOW</span>
        </NavLink>
        <nav className="tnav" aria-label={t('shell.mainNav')}>
          <NavLink to="/" end className={({ isActive }) => `tlink ${isActive ? 'on' : ''}`}>
            <Icon name="home" size="s" />
            <span className="tl-txt">{t('shell.myWork')}</span>
          </NavLink>
          <ProjectPicker projects={projects ?? []} current={project} />
        </nav>
        <span className="spacer" />
        <LangToggle value={me.locale} onChange={changeLocale} variant="top" />
        <Popover.Root>
          <Popover.Trigger className="tbtn" aria-label={t('shell.notifications')}>
            <Icon name="bell" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content className="npanel" style={{ position: 'static' }} sideOffset={6} align="end" aria-label={t('shell.notifications')}>
              <div className="np-h">
                <h3>{t('shell.notifications')}</h3>
              </div>
              <div className="np-l">
                <EmptyState icon="bell" title={t('shell.noNotifications')} />
              </div>
              <div className="np-f">
                {t('shell.notifFooter')} · <NavLink to="/profile">{t('shell.profile')}</NavLink>
              </div>
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <UserMenu me={me} onChangeLocale={changeLocale} />
      </header>
      <div className="body">
        <aside id="sidebar" className={`sidebar ${isCollapsed ? 'collapsed' : ''}`} aria-label={t('shell.mainNav')}>
          {navItem('/', 'home', t('shell.myWork'))}
          {navItem('/projects', 'folder', t('projects.title'))}
          {project ? (
            <>
              <div className="sh">{project.name}</div>
              {navItem(`/projects/${project.id}`, 'board', t('projects.board'))}
              {project.allowedActions.includes('project.viewSettings')
                ? navItem(`/projects/${project.id}/settings`, 'sliders', t('projects.settings'))
                : null}
            </>
          ) : null}
          {canUsers || canSettings ? <div className="sh">{t('shell.administration')}</div> : null}
          {canUsers ? navItem('/admin', 'users', t('shell.usersTeams')) : null}
          {canSettings ? navItem('/admin/organization', 'building', t('shell.orgSettings')) : null}
          <div className="sfoot">
            <button
              type="button"
              className="snav"
              onClick={toggleCollapsed}
              aria-expanded={!isCollapsed}
              aria-controls="sidebar"
              aria-label={isCollapsed ? t('shell.expandMenu') : undefined}
              title={isCollapsed ? t('shell.expandMenu') : undefined}
            >
              <Icon name="panel" />
              <span className="lbl">{isCollapsed ? t('shell.expandMenu') : t('shell.collapseMenu')}</span>
            </button>
          </div>
        </aside>
        <main className="main" id="main" tabIndex={0}>
          {children}
        </main>
      </div>
    </div>
  );
}
