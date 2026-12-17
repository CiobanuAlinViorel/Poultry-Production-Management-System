import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate, useLocation, useParams } from 'react-router-dom';
import type { ScopeType } from '../shared/api/types';
import { AreaPerms } from '../shared/auth/access';
import { useAuthStore } from '../shared/auth/store';
import { useAccess } from '../shared/auth/useAccess';
import { LoadingBlock } from '../shared/ui';
import { LoginPage } from '../modules/identity/LoginPage';
import { MfaPage } from '../modules/identity/MfaPage';
import { ProfilePage } from '../modules/identity/ProfilePage';
import { UsersPage } from '../modules/admin/UsersPage';
import { UserDetailPage } from '../modules/admin/UserDetailPage';
import { RolesPage } from '../modules/admin/RolesPage';
import { SettingsPage } from '../modules/admin/SettingsPage';
import { SitesPage } from '../modules/sites/SitesPage';
import { FarmDetailPage } from '../modules/farm/FarmDetailPage';
import { LotDetailPage } from '../modules/farm/LotDetailPage';
import { BreederSitePage } from '../modules/parent-flock/BreederSitePage';
import { FlockPage } from '../modules/parent-flock/FlockPage';
import { HatcheryPage } from '../modules/hatchery/HatcheryPage';
import { SlaughterhousePage } from '../modules/slaughterhouse/SlaughterhousePage';
import { SalesPage } from '../modules/slaughterhouse/SalesPage';
import { HomePage } from '../modules/shared/HomePage';
import { ForbiddenPage } from '../modules/shared/ForbiddenPage';
import { NotFoundPage } from '../modules/shared/NotFoundPage';
import { AppShell } from './AppShell';

function ProtectedRoute({ children }: { children: ReactNode }) {
  const token = useAuthStore((state) => state.accessToken);
  const location = useLocation();
  return token ? children : <Navigate to="/login" replace state={{ from: location.pathname }} />;
}

/** Area gate mirroring the backend: the permission must be held in at least one scope. */
function RequirePerm({ perm, children }: { perm: string; children: ReactNode }) {
  const { can, loading } = useAccess();
  if (loading) return <LoadingBlock />;
  return can(perm) ? children : <Navigate to="/forbidden" replace />;
}

/** Site gate: the permission must cover the site in the URL (a farm manager only enters his own farms). */
function RequireSite({ perm, scopeType, param, children }: { perm: string; scopeType: ScopeType; param: string; children: ReactNode }) {
  const { canAt } = useAccess();
  const id = useParams()[param] ?? '';
  return canAt(perm, scopeType, id) ? children : <ForbiddenPage />;
}

const guarded = (perm: string, element: ReactNode) => <RequirePerm perm={perm}>{element}</RequirePerm>;
const site = (perm: string, scopeType: ScopeType, param: string, element: ReactNode) =>
  <RequirePerm perm={perm}><RequireSite perm={perm} scopeType={scopeType} param={param}>{element}</RequireSite></RequirePerm>;

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/mfa', element: <MfaPage /> },
  {
    element: <ProtectedRoute><AppShell /></ProtectedRoute>,
    children: [
      { path: '/', element: <HomePage /> },
      { path: '/profile', element: <ProfilePage /> },
      { path: '/forbidden', element: <ForbiddenPage /> },
      { path: '/admin/users', element: guarded(AreaPerms.users, <UsersPage />) },
      { path: '/admin/users/:id', element: guarded(AreaPerms.users, <UserDetailPage />) },
      { path: '/admin/roles', element: guarded(AreaPerms.roles, <RolesPage />) },
      { path: '/admin/settings', element: guarded(AreaPerms.settings, <SettingsPage />) },
      { path: '/farm', element: guarded(AreaPerms.farm, <SitesPage module="farm" />) },
      { path: '/farm/:farmId', element: site(AreaPerms.farm, 'FARM', 'farmId', <FarmDetailPage />) },
      { path: '/farm/:farmId/lots/:lotId', element: site(AreaPerms.farm, 'FARM', 'farmId', <LotDetailPage />) },
      { path: '/parent-flock', element: guarded(AreaPerms.parentFlock, <SitesPage module="parent-flock" />) },
      { path: '/parent-flock/:siteId', element: site(AreaPerms.parentFlock, 'BREEDER_SITE', 'siteId', <BreederSitePage />) },
      { path: '/parent-flock/:siteId/flocks/:flockId', element: site(AreaPerms.parentFlock, 'BREEDER_SITE', 'siteId', <FlockPage />) },
      { path: '/hatchery', element: guarded(AreaPerms.hatchery, <SitesPage module="hatchery" />) },
      { path: '/hatchery/:siteId', element: site(AreaPerms.hatchery, 'HATCHERY', 'siteId', <HatcheryPage />) },
      { path: '/slaughterhouse', element: guarded(AreaPerms.slaughterhouse, <SitesPage module="slaughterhouse" />) },
      { path: '/slaughterhouse/:siteId', element: site(AreaPerms.slaughterhouse, 'SLAUGHTERHOUSE', 'siteId', <SlaughterhousePage />) },
      { path: '/sales', element: guarded(AreaPerms.sales, <SalesPage />) },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
