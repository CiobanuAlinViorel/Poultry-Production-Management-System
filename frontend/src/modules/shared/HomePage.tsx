import { AdminPanelSettings, Agriculture, ArrowForward, Egg, Factory, PointOfSale, Security, Warehouse } from '@mui/icons-material';
import { Button, Card, CardActionArea, CardContent, Grid2 as Grid, Skeleton, Stack, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useCustomers, useRoles, useSiteList, useUsers, type SiteModule } from '../../shared/api/hooks';
import { AreaPerms } from '../../shared/auth/access';
import { useAuthStore } from '../../shared/auth/store';
import { useAccess } from '../../shared/auth/useAccess';
import { PageHeader } from '../../shared/ui';
import { SITE_MODULES, type AnySite } from '../sites/siteModules';

interface Tile { key: string; path: string; icon: ReactNode; visible: boolean; count?: number; loading: boolean; manage: boolean }
type Access = ReturnType<typeof useAccess>;

/** Sites of one module the user may open (the API filters by scope; `visible` also applies a "View as" preview). */
function useSiteTile(module: SiteModule, key: string, icon: ReactNode, { can, visible, writesIn }: Access): Tile {
  const cfg = SITE_MODULES[module];
  const allowed = can(cfg.readPerm);
  const sites = useSiteList(module, allowed);
  return {
    key, icon, path: cfg.basePath, visible: allowed, loading: sites.isLoading, manage: writesIn(module),
    count: sites.data ? visible(sites.data as AnySite[], cfg.readPerm, cfg.scopeType).length : undefined,
  };
}

export function HomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const access = useAccess();
  const { can } = access;

  const parentFlock = useSiteTile('parent-flock', 'parentFlock', <Egg color="primary" />, access);
  const hatchery = useSiteTile('hatchery', 'hatchery', <Warehouse color="primary" />, access);
  const farm = useSiteTile('farm', 'farm', <Agriculture color="primary" />, access);
  const slaughterhouse = useSiteTile('slaughterhouse', 'slaughterhouse', <Factory color="primary" />, access);
  const customers = useCustomers(can(AreaPerms.sales));
  const users = useUsers({ page: 0, size: 1 }, can(AreaPerms.users));
  const roles = useRoles(can(AreaPerms.roles));

  const tiles: Tile[] = [
    parentFlock, hatchery, farm, slaughterhouse,
    { key: 'sales', path: '/sales', icon: <PointOfSale color="primary" />, visible: can(AreaPerms.sales), count: customers.data?.length, loading: customers.isLoading, manage: can('slaughterhouse:sales-order:write') },
    { key: 'users', path: '/admin/users', icon: <AdminPanelSettings color="primary" />, visible: can(AreaPerms.users), count: users.data?.totalElements, loading: users.isLoading, manage: can('admin:user:write') },
    { key: 'roles', path: '/admin/roles', icon: <Security color="primary" />, visible: can(AreaPerms.roles), count: roles.data?.length, loading: roles.isLoading, manage: can('admin:role:write') },
  ].filter((tile) => tile.visible);

  return (
    <>
      <PageHeader title={t('dashboard')} subtitle={t('home.welcome', { name: user?.displayName ?? user?.email ?? '' })} />
      {tiles.length === 0 && <Typography color="text.secondary">{t('home.noModules')}</Typography>}
      <Grid container spacing={2}>
        {tiles.map((tile) => (
          <Grid key={tile.key} size={{ xs: 12, sm: 6, lg: 4 }}>
            <Card sx={{ height: '100%' }}>
              <CardActionArea onClick={() => navigate(tile.path)} sx={{ height: '100%', alignItems: 'stretch' }}>
                <CardContent>
                  <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 1 }}>{tile.icon}<Typography variant="h6">{t(`home.tiles.${tile.key}.title`)}</Typography></Stack>
                  <Typography variant="body2" color="text.secondary" sx={{ minHeight: 40 }}>{t(`home.tiles.${tile.key}.description`)}</Typography>
                  <Stack direction="row" justifyContent="space-between" alignItems="flex-end" sx={{ mt: 2 }}>
                    <Stack>
                      {tile.loading ? <Skeleton width={60} height={40} /> : <Typography variant="h4">{tile.count ?? '—'}</Typography>}
                      <Typography variant="caption" color="text.secondary">{t(`home.tiles.${tile.key}.count`)}</Typography>
                    </Stack>
                    <Button size="small" endIcon={<ArrowForward />} component="span">{tile.manage ? t('home.manage') : t('home.view')}</Button>
                  </Stack>
                </CardContent>
              </CardActionArea>
            </Card>
          </Grid>
        ))}
      </Grid>
    </>
  );
}
