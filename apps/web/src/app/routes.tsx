import { useEffect } from 'react';
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { applyLocale } from '../lib/i18n';
import { useMe } from '../lib/session';
import { AppShell } from '../layout/AppShell';
import { AdminPage } from '../pages/admin/AdminPage';
import { InvitePage } from '../pages/InvitePage';
import { LoginPage } from '../pages/LoginPage';
import { MyWorkPage } from '../pages/MyWorkPage';
import { OrgSettingsPage } from '../pages/OrgSettingsPage';
import { ProfilePage } from '../pages/ProfilePage';
import { BoardPage } from '../pages/projects/BoardPage';
import { ProjectLayout } from '../pages/projects/ProjectLayout';
import { ProjectSettingsPage } from '../pages/projects/ProjectSettingsPage';
import { ProjectsPage } from '../pages/projects/ProjectsPage';
import { TaskPage } from '../pages/tasks/TaskPage';

function Loading() {
  const { t } = useTranslation();
  return (
    <div role="status" className="sr">
      {t('common.loading')}
    </div>
  );
}

/** Signed-in area. The user's saved language applies to the whole interface (ORG-5). */
function RequireSession() {
  const me = useMe();
  const location = useLocation();
  useEffect(() => {
    if (me.data) applyLocale(me.data.locale);
  }, [me.data]);
  if (me.isPending) return <Loading />;
  if (!me.data) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return (
    <AppShell me={me.data}>
      <Outlet />
    </AppShell>
  );
}

function GuestOnly() {
  const me = useMe();
  const { state } = useLocation() as { state: { from?: string } | null };
  if (me.isPending) return <Loading />;
  // Back to the link that asked for a sign-in, its filter included.
  if (me.data) return <Navigate to={state?.from ?? '/'} replace />;
  return <Outlet />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<GuestOnly />}>
        <Route path="/login" element={<LoginPage />} />
      </Route>
      <Route path="/invite" element={<InvitePage />} />
      <Route element={<RequireSession />}>
        <Route index element={<MyWorkPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/projects" element={<ProjectsPage />} />
        <Route path="/projects/:projectId" element={<ProjectLayout />}>
          <Route index element={<BoardPage />} />
          <Route path="settings" element={<ProjectSettingsPage />} />
        </Route>
        <Route path="/tasks/:taskId" element={<TaskPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/admin/organization" element={<OrgSettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
