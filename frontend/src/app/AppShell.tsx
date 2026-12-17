import { AdminPanelSettings, Agriculture, Egg, Factory, Home, Logout, Person, PointOfSale, Security, Settings, Visibility, Warehouse } from '@mui/icons-material';
import { Alert, AppBar, BottomNavigation, BottomNavigationAction, Box, Button, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Toolbar, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiClient } from '../shared/api/client';
import { useRoles } from '../shared/api/hooks';
import { AreaPerms } from '../shared/auth/access';
import { useAuthStore } from '../shared/auth/store';
import { useAccess } from '../shared/auth/useAccess';
import { ViewAsDialog } from './ViewAsDialog';

const drawerWidth = 260;

export function AppShell() {
  const theme = useTheme();
  const mobile = useMediaQuery(theme.breakpoints.down('md'));
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const clearSession = useAuthStore((state) => state.clearSession);
  const setViewAs = useAuthStore((state) => state.setViewAs);
  const user = useAuthStore((state) => state.user);
  const { can, realIsSystemAdmin, viewAs } = useAccess();
  const [viewAsOpen, setViewAsOpen] = useState(false);
  const rolesQuery = useRoles(realIsSystemAdmin);
  const previewRole = rolesQuery.data?.find((r) => r.code === viewAs?.role);
  const previewRoleName = previewRole ? (i18n.language.startsWith('ro') ? previewRole.nameRo : (previewRole.nameEn ?? previewRole.nameRo)) : viewAs?.role;

  interface NavItem { path: string; label: string; icon: ReactNode; perm?: string }
  interface NavSection { header?: string; items: NavItem[] }
  const allSections: NavSection[] = [
    { items: [{ path: '/', label: t('dashboard'), icon: <Home /> }] },
    {
      header: t('nav.operations'),
      items: [
        { path: '/parent-flock', label: t('nav.parentFlock'), icon: <Egg />, perm: AreaPerms.parentFlock },
        { path: '/hatchery', label: t('nav.hatchery'), icon: <Warehouse />, perm: AreaPerms.hatchery },
        { path: '/farm', label: t('farm.dashboard.title'), icon: <Agriculture />, perm: AreaPerms.farm },
        { path: '/slaughterhouse', label: t('nav.slaughterhouse'), icon: <Factory />, perm: AreaPerms.slaughterhouse },
        { path: '/sales', label: t('nav.sales'), icon: <PointOfSale />, perm: AreaPerms.sales },
      ],
    },
    {
      header: t('nav.administration'),
      items: [
        { path: '/admin/users', label: t('users'), icon: <AdminPanelSettings />, perm: AreaPerms.users },
        { path: '/admin/roles', label: t('nav.roles'), icon: <Security />, perm: AreaPerms.roles },
        { path: '/admin/settings', label: t('settings'), icon: <Settings />, perm: AreaPerms.settings },
      ],
    },
    { items: [{ path: '/profile', label: t('profile'), icon: <Person /> }] },
  ];
  const sections = allSections.map((s) => ({ ...s, items: s.items.filter((item) => !item.perm || can(item.perm)) })).filter((s) => s.items.length > 0);
  const flatItems = sections.flatMap((s) => s.items);
  const isSelected = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname.startsWith(path));

  const logout = async () => {
    try { await apiClient.post('/api/identity/auth/logout'); } finally { clearSession(); navigate('/login', { replace: true }); }
  };

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" sx={{ zIndex: theme.zIndex.drawer + 1 }}>
        <Toolbar sx={{ gap: 1 }}>
          <Typography variant="h6" sx={{ flexGrow: 1 }}>{t('appName')}</Typography>
          {realIsSystemAdmin && (
            <Button color="inherit" variant="outlined" startIcon={<Visibility />} onClick={() => setViewAsOpen(true)}
              aria-label={t('viewAs.title')} sx={{ borderColor: 'rgba(255,255,255,0.5)', maxWidth: { xs: 140, sm: 280 } }}>
              <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {viewAs ? previewRoleName : t('viewAs.button')}
              </Box>
            </Button>
          )}
          {!mobile && <Typography variant="body2" sx={{ opacity: 0.85 }}>{user?.displayName ?? user?.email}</Typography>}
          <Button color="inherit" onClick={() => void i18n.changeLanguage(i18n.language.startsWith('ro') ? 'en' : 'ro')}>{i18n.language.startsWith('ro') ? 'EN' : 'RO'}</Button>
          <IconButton color="inherit" aria-label={t('logout')} onClick={() => void logout()}><Logout /></IconButton>
        </Toolbar>
      </AppBar>
      {!mobile && (
        <Drawer variant="permanent" sx={{ width: drawerWidth, flexShrink: 0, '& .MuiDrawer-paper': { width: drawerWidth, boxSizing: 'border-box' } }}>
          <Toolbar />
          <Box sx={{ overflow: 'auto' }}>
            {sections.map((section, i) => (
              <Box key={i}>
                {i > 0 && <Divider />}
                <List dense subheader={section.header ? <ListSubheader disableSticky>{section.header}</ListSubheader> : undefined}>
                  {section.items.map((item) => (
                    <ListItemButton key={item.path} selected={isSelected(item.path)} onClick={() => navigate(item.path)}>
                      <ListItemIcon>{item.icon}</ListItemIcon>
                      <ListItemText primary={item.label} />
                    </ListItemButton>
                  ))}
                </List>
              </Box>
            ))}
          </Box>
        </Drawer>
      )}
      <Box component="main" sx={{ flexGrow: 1, p: { xs: 2, sm: 3 }, mt: 8, mb: mobile ? 7 : 0, minWidth: 0 }}>
        {viewAs && (
          <Alert severity="info" sx={{ mb: 2 }} action={<>
            <Button color="inherit" size="small" onClick={() => setViewAsOpen(true)}>{t('viewAs.change')}</Button>
            <Button color="inherit" size="small" onClick={() => setViewAs(null)}>{t('viewAs.exit')}</Button>
          </>}>
            {t(viewAs.scopeId ? 'viewAs.bannerSite' : 'viewAs.banner', { role: previewRoleName, site: viewAs.scopeName ?? viewAs.scopeId })}
          </Alert>
        )}
        <Outlet />
      </Box>
      {mobile && (
        <BottomNavigation showLabels value={flatItems.findIndex((item) => isSelected(item.path))} onChange={(_, value: number) => navigate(flatItems[value]?.path ?? '/')}
          sx={{ position: 'fixed', bottom: 0, left: 0, right: 0, zIndex: theme.zIndex.appBar, overflowX: 'auto' }}>
          {flatItems.map((item) => <BottomNavigationAction key={item.path} label={item.label} icon={item.icon} />)}
        </BottomNavigation>
      )}
      {viewAsOpen && <ViewAsDialog open onClose={() => setViewAsOpen(false)} />}
    </Box>
  );
}
