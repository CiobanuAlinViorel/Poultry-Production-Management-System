import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, ListSubheader, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useRoles, useSites } from '../shared/api/hooks';
import type { Role, ScopeType } from '../shared/api/types';
import { Roles } from '../shared/auth/access';
import { useAuthStore } from '../shared/auth/store';

const MODULE_ORDER = ['SYSTEM', 'PARENT_FLOCK', 'HATCHERY', 'FARM', 'SLAUGHTERHOUSE'];
const defaultScope = (role?: Role): ScopeType => role?.allowedScopeTypes.find((s) => s !== 'GLOBAL') ?? 'GLOBAL';

/** SYSTEM_ADMIN tool: preview the interface as a role, optionally restricted to one site (UI only). */
export function ViewAsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const viewAs = useAuthStore((s) => s.viewAs);
  const setViewAs = useAuthStore((s) => s.setViewAs);
  const roles = useRoles(open);
  const [roleCode, setRoleCode] = useState(viewAs?.role ?? '');
  const role = roles.data?.find((r) => r.code === roleCode);
  const [scopeType, setScopeType] = useState<ScopeType>(viewAs?.scopeType ?? 'GLOBAL');
  const [siteId, setSiteId] = useState(viewAs?.scopeId ?? '');
  const sites = useSites(scopeType, open && scopeType !== 'GLOBAL');
  const ro = i18n.language.startsWith('ro');
  const roleName = (r: Role) => (ro ? r.nameRo : (r.nameEn ?? r.nameRo));

  const selectable = (roles.data ?? []).filter((r) => r.active && r.code !== Roles.SYSTEM_ADMIN);
  const modules = [...new Set(selectable.map((r) => r.module ?? 'CUSTOM'))]
    .sort((a, b) => (MODULE_ORDER.indexOf(a) + 1 || 99) - (MODULE_ORDER.indexOf(b) + 1 || 99));

  const pickRole = (code: string) => {
    setRoleCode(code);
    setScopeType(defaultScope(roles.data?.find((r) => r.code === code)));
    setSiteId('');
  };
  const apply = () => {
    const site = sites.data?.find((s) => s.siteId === siteId);
    setViewAs({ role: roleCode, scopeType, scopeId: siteId || undefined, scopeName: site ? (site.name ?? site.code) : undefined });
    onClose();
  };
  const exit = () => { setViewAs(null); onClose(); };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{t('viewAs.title')}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ pt: 1 }}>
          <Alert severity="info">{t('viewAs.intro')}</Alert>
          <TextField select label={t('viewAs.role')} value={roleCode} onChange={(e) => pickRole(e.target.value)} disabled={roles.isLoading}>
            {modules.flatMap((m) => [
              <ListSubheader key={`h-${m}`}>{t(`modules.${m}`, m)}</ListSubheader>,
              ...selectable.filter((r) => (r.module ?? 'CUSTOM') === m).map((r) => (
                <MenuItem key={r.code} value={r.code}>
                  <Stack>
                    <Typography variant="body2">{roleName(r)}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.code}</Typography>
                  </Stack>
                </MenuItem>
              )),
            ])}
          </TextField>
          {role && role.allowedScopeTypes.length > 1 && (
            <TextField select label={t('viewAs.scopeType')} value={scopeType} onChange={(e) => { setScopeType(e.target.value as ScopeType); setSiteId(''); }}>
              {role.allowedScopeTypes.map((s) => <MenuItem key={s} value={s}>{t(`scopeTypes.${s}`)}</MenuItem>)}
            </TextField>
          )}
          {role && scopeType !== 'GLOBAL' && (
            <TextField select label={t('viewAs.site')} value={siteId} onChange={(e) => setSiteId(e.target.value)}
              helperText={siteId ? t('viewAs.siteHelp') : t('viewAs.allSitesHelp')}>
              <MenuItem value="">{t('viewAs.allSites')}</MenuItem>
              {sites.data?.map((s) => <MenuItem key={s.siteId} value={s.siteId}>{s.name ?? s.code} · {s.code}{s.county ? ` · ${s.county}` : ''}</MenuItem>)}
            </TextField>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        {viewAs && <Button color="warning" onClick={exit} sx={{ mr: 'auto' }}>{t('viewAs.exit')}</Button>}
        <Button onClick={onClose}>{t('cancel')}</Button>
        <Button variant="contained" onClick={apply} disabled={!roleCode}>{t('viewAs.apply')}</Button>
      </DialogActions>
    </Dialog>
  );
}
