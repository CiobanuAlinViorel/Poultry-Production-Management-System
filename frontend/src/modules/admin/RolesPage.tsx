import { Add, Edit, ExpandMore } from '@mui/icons-material';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Autocomplete, Box, Button, ButtonGroup, Card, CardContent, CardHeader, Checkbox, Chip,
  FormControlLabel, FormGroup, IconButton, MenuItem, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiMessage } from '../../shared/api/errors';
import { useCreatePermission, usePermissions, useRoles, useSaveRole } from '../../shared/api/hooks';
import { SCOPE_TYPES, type Role, type RoleRequest, type ScopeType } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, FilterBar, FormDialog, PageHeader, QueryState, StatusChip, useListFilters, type Column, type FilterDef } from '../../shared/ui';
import {
  actionLabel, buildCatalog, moduleAccess, moduleLabel, parseKey, PERMISSION_MODULES, resourceHelp, resourceLabel, ROLE_MODULES, roleName, slug,
  STANDARD_ACTIONS, type CatalogModule, type CatalogResource,
} from './permissionCatalog';

export function RolesPage() {
  const { t } = useTranslation('admin');
  const { canGlobally } = useAccess();
  const writable = canGlobally('admin:role:write');
  const roles = useRoles();
  const permissions = usePermissions();
  const catalog = useMemo(() => buildCatalog(permissions.data ?? []), [permissions.data]);
  const [tab, setTab] = useState<'roles' | 'catalog'>('roles');
  const [editing, setEditing] = useState<Role | null | 'new'>(null);
  const [permOpen, setPermOpen] = useState(false);

  return (
    <>
      <PageHeader title={t('rolesTitle')} subtitle={t('rolesPageSubtitle')}
        actions={writable && <>
          <Button variant="outlined" startIcon={<Add />} onClick={() => setPermOpen(true)}>{t('addPermission')}</Button>
          <Button variant="contained" startIcon={<Add />} onClick={() => setEditing('new')}>{t('addRole')}</Button>
        </>} />
      <Tabs value={tab} onChange={(_, v: 'roles' | 'catalog') => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="roles" label={`${t('roles')} (${roles.data?.length ?? 0})`} />
        <Tab value="catalog" label={`${t('permissionCatalog')} (${permissions.data?.length ?? 0})`} />
      </Tabs>
      <QueryState isLoading={roles.isLoading || permissions.isLoading} isError={roles.isError || permissions.isError}>
        {tab === 'roles'
          ? <RolesTable roles={roles.data ?? []} catalog={catalog} onEdit={writable ? setEditing : undefined} />
          : <CatalogView catalog={catalog} roles={roles.data ?? []} />}
      </QueryState>
      {editing && <RoleDialog role={editing === 'new' ? null : editing} catalog={catalog} onClose={() => setEditing(null)} />}
      {permOpen && <PermissionDialog catalog={catalog} onClose={() => setPermOpen(false)} />}
    </>
  );
}

function RolesTable({ roles, catalog, onEdit }: { roles: Role[]; catalog: CatalogModule[]; onEdit?: (role: Role) => void }) {
  const { t, i18n } = useTranslation('admin');
  const ro = i18n.language.startsWith('ro');
  const defs: FilterDef<Role>[] = [
    { key: 'q', type: 'search', fields: (r) => [r.code, r.nameRo, r.nameEn, r.description] },
    { key: 'module', type: 'select', label: t('module'), options: ROLE_MODULES.map((m) => ({ value: m, label: t(`roleModule.${m}`) })), value: (r) => r.module ?? 'CUSTOM' },
    { key: 'scope', type: 'select', label: t('allowedScopes'), options: SCOPE_TYPES.map((s) => ({ value: s, label: t(`scopeType.${s}`) })), value: (r) => r.allowedScopeTypes },
    { key: 'active', type: 'select', label: t('status'), options: [{ value: 'true', label: t('active') }, { value: 'false', label: t('inactive') }], value: (r) => String(r.active) },
  ];
  const filters = useListFilters(roles, defs);
  const columns: Column<Role>[] = [
    {
      key: 'role', label: t('role'), render: (r) => (
        <Stack>
          <Typography variant="body2" fontWeight={600}>{roleName(r, ro)}</Typography>
          <Typography variant="caption" color="text.secondary">{r.code}{r.systemDefined ? ` · ${t('systemDefined')}` : ''}</Typography>
        </Stack>
      ),
    },
    { key: 'module', label: t('module'), render: (r) => t(`roleModule.${r.module ?? 'CUSTOM'}`, { defaultValue: r.module ?? '—' }) },
    { key: 'scopes', label: t('allowedScopes'), render: (r) => <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">{r.allowedScopeTypes.map((s) => <Chip key={s} size="small" label={t(`scopeType.${s}`)} />)}</Stack> },
    { key: 'access', label: t('access.title'), render: (r) => <AccessSummary role={r} catalog={catalog} /> },
    { key: 'users', label: t('assignedUsers'), align: 'right', render: (r) => r.activeAssignments },
    { key: 'status', label: t('status'), render: (r) => <StatusChip value={r.active} label={r.active ? t('active') : t('inactive')} /> },
    ...(onEdit ? [{ key: 'edit', label: '', align: 'right' as const, render: (r: Role) => <Tooltip title={t('editRole')}><IconButton size="small" onClick={() => onEdit(r)}><Edit fontSize="small" /></IconButton></Tooltip> }] : []),
  ];
  return (
    <>
      <FilterBar filters={filters} />
      <DataTable rows={filters.items} columns={columns} rowKey={(r) => r.id} empty={t('noRolesFound')} />
    </>
  );
}

function AccessSummary({ role, catalog }: { role: Role; catalog: CatalogModule[] }) {
  const { t } = useTranslation('admin');
  if (role.permissionMode === 'ALL') return <Chip size="small" color="success" label={t('allPermissions')} />;
  if (role.permissionMode === 'ALL_READ') return <Chip size="small" color="info" label={t('allReadPermissions')} />;
  const parts = catalog.map((m) => ({ m, a: moduleAccess(m, role.permissions) })).filter((x) => x.a.level !== 'none');
  if (parts.length === 0) return <Typography variant="caption" color="text.secondary">{t('noPermissions')}</Typography>;
  return (
    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
      {parts.map(({ m, a }) => (
        <Chip key={m.module} size="small" variant="outlined" color={a.level === 'full' ? 'success' : a.level === 'read' ? 'info' : 'default'}
          label={`${moduleLabel(t, m.module)} · ${a.level === 'partial' ? `${a.count}/${m.keys.length}` : t(`access.${a.level}`)}`} />
      ))}
    </Stack>
  );
}

function CatalogView({ catalog, roles }: { catalog: CatalogModule[]; roles: Role[] }) {
  const { t } = useTranslation('admin');
  const resources = catalog.flatMap((m) => m.resources);
  const defs: FilterDef<CatalogResource>[] = [
    { key: 'q', type: 'search', fields: (r) => [resourceLabel(t, r.module, r.resource), resourceHelp(t, r.module, r.resource), r.resource, ...r.perms.map((p) => p.key), ...r.perms.map((p) => p.description)] },
    { key: 'module', type: 'select', label: t('module'), options: catalog.map((m) => ({ value: m.module, label: moduleLabel(t, m.module) })), value: (r) => r.module },
  ];
  const filters = useListFilters(resources, defs);
  const usedBy = (r: CatalogResource) => roles.filter((role) => role.permissionMode === 'CUSTOM' && r.perms.some((p) => role.permissions.includes(p.key))).length;
  const visibleModules = catalog.filter((m) => filters.items.some((r) => r.module === m.module));
  return (
    <>
      <Alert severity="info" sx={{ mb: 2 }}>{t('catalogIntro')}</Alert>
      <FilterBar filters={filters} />
      <Stack spacing={2}>
        {visibleModules.map((m) => (
          <Card key={m.module}>
            <CardHeader title={moduleLabel(t, m.module)} subheader={t('catalogModuleSubtitle', { resources: m.resources.length, permissions: m.keys.length })} />
            <CardContent sx={{ pt: 0, overflowX: 'auto' }}>
              <Table size="small">
                <TableHead><TableRow><TableCell>{t('resource')}</TableCell><TableCell>{t('actions.title')}</TableCell><TableCell align="right">{t('usedByRoles')}</TableCell></TableRow></TableHead>
                <TableBody>
                  {filters.items.filter((r) => r.module === m.module).map((r) => (
                    <TableRow key={r.resource} hover>
                      <TableCell>
                        <Typography variant="body2" fontWeight={600}>{resourceLabel(t, r.module, r.resource)}</Typography>
                        <Typography variant="caption" color="text.secondary">{resourceHelp(t, r.module, r.resource) || `${r.module}:${r.resource}`}</Typography>
                      </TableCell>
                      <TableCell>
                        <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                          {r.perms.map((p) => (
                            <Tooltip key={p.id} title={`${p.key}${p.description ? ` — ${p.description}` : ''}`}>
                              <Chip size="small" color={p.systemDefined ? 'primary' : 'default'} variant={p.systemDefined ? 'filled' : 'outlined'}
                                label={`${actionLabel(t, parseKey(p.key).action)}${p.systemDefined ? '' : ` · ${t('custom')}`}`} />
                            </Tooltip>
                          ))}
                        </Stack>
                      </TableCell>
                      <TableCell align="right">{usedBy(r)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}
      </Stack>
    </>
  );
}

function RoleDialog({ role, catalog, onClose }: { role: Role | null; catalog: CatalogModule[]; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const save = useSaveRole();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<RoleRequest>(() => (role
    ? { code: role.code, nameRo: role.nameRo, nameEn: role.nameEn ?? '', description: role.description ?? '', module: role.module ?? 'CUSTOM', allowedScopeTypes: role.allowedScopeTypes, permissions: role.permissions, active: role.active }
    : { code: '', nameRo: '', nameEn: '', description: '', module: 'CUSTOM', allowedScopeTypes: ['GLOBAL'], permissions: [], active: true }));
  const automatic = role !== null && role.permissionMode !== 'CUSTOM';
  const perms = form.permissions ?? [];
  const setPerms = (next: string[]) => setForm({ ...form, permissions: next });
  const togglePerm = (key: string) => setPerms(perms.includes(key) ? perms.filter((k) => k !== key) : [...perms, key]);
  const toggleScope = (s: ScopeType) => setForm({ ...form, allowedScopeTypes: form.allowedScopeTypes.includes(s) ? form.allowedScopeTypes.filter((x) => x !== s) : [...form.allowedScopeTypes, s] });
  const setModuleAccess = (mod: CatalogModule, level: 'none' | 'read' | 'full') => {
    const rest = perms.filter((k) => !mod.keys.includes(k));
    const add = level === 'none' ? [] : level === 'read' ? mod.keys.filter((k) => parseKey(k).action === 'read') : mod.keys;
    setPerms([...rest, ...add]);
  };
  const adminWithoutGlobal = perms.some((k) => k.startsWith('admin:')) && !form.allowedScopeTypes.includes('GLOBAL');
  const submit = () => {
    setError(null);
    if (form.allowedScopeTypes.length === 0) { setError(t('scopeRequired')); return; }
    const body: RoleRequest = { ...form, nameEn: form.nameEn || undefined, description: form.description || undefined, permissions: automatic ? undefined : perms };
    save.mutate({ id: role?.id, body }, { onSuccess: onClose, onError: (e) => setError(apiMessage(e) ?? t('createFailed')) });
  };
  return (
    <FormDialog open title={role ? t('editRole') : t('addRole')} onClose={onClose} onSubmit={submit} submitting={save.isPending} error={error} maxWidth="md">
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField required label={t('roleCode')} value={form.code} disabled={role?.systemDefined} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} helperText={t('roleCodeHelp')} sx={{ flex: 1 }} />
        <TextField select label={t('module')} value={form.module ?? 'CUSTOM'} onChange={(e) => setForm({ ...form, module: e.target.value })} sx={{ flex: 1 }}>
          {[...new Set([...ROLE_MODULES, form.module ?? 'CUSTOM'])].map((m) => <MenuItem key={m} value={m}>{t(`roleModule.${m}`, { defaultValue: m })}</MenuItem>)}
        </TextField>
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
        <TextField required label={t('nameRo')} value={form.nameRo} onChange={(e) => setForm({ ...form, nameRo: e.target.value })} sx={{ flex: 1 }} />
        <TextField label={t('nameEn')} value={form.nameEn} onChange={(e) => setForm({ ...form, nameEn: e.target.value })} sx={{ flex: 1 }} />
      </Stack>
      <TextField label={t('description')} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} multiline minRows={2} />
      <TextField select label={t('status')} value={form.active ? 'true' : 'false'} onChange={(e) => setForm({ ...form, active: e.target.value === 'true' })} sx={{ maxWidth: 240 }}
        disabled={role?.code === 'SYSTEM_ADMIN'}>
        <MenuItem value="true">{t('active')}</MenuItem>
        <MenuItem value="false">{t('inactive')}</MenuItem>
      </TextField>
      <Box>
        <Typography variant="subtitle2">{t('allowedScopes')}</Typography>
        <Typography variant="caption" color="text.secondary">{t('allowedScopesHelp')}</Typography>
        <FormGroup row>
          {SCOPE_TYPES.map((s) => <FormControlLabel key={s} control={<Checkbox checked={form.allowedScopeTypes.includes(s)} onChange={() => toggleScope(s)} />} label={s === 'GLOBAL' ? t('scopeGlobal') : t(`scopeType.${s}`)} />)}
        </FormGroup>
      </Box>
      <Box>
        <Typography variant="subtitle2">{t('permissions')}</Typography>
        {automatic ? (
          <Alert severity="info" sx={{ mt: 1 }}>{t(role?.permissionMode === 'ALL' ? 'systemAdminAllPermissions' : 'managerAllRead')}</Alert>
        ) : (
          <>
            <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 1 }}>{t('permissionsMatrixHelp')}</Typography>
            {adminWithoutGlobal && <Alert severity="warning" sx={{ mb: 1 }}>{t('adminPermsNeedGlobal')}</Alert>}
            {catalog.map((mod) => {
              const access = moduleAccess(mod, perms);
              return (
                <Accordion key={mod.module} disableGutters defaultExpanded={access.level !== 'none'}>
                  <AccordionSummary expandIcon={<ExpandMore />}>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography fontWeight={600}>{moduleLabel(t, mod.module)}</Typography>
                      <Chip size="small" color={access.level === 'full' ? 'success' : access.level === 'none' ? 'default' : 'info'} label={`${access.count}/${mod.keys.length}`} />
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails sx={{ overflowX: 'auto' }}>
                    <ButtonGroup size="small" sx={{ mb: 1 }}>
                      <Button onClick={() => setModuleAccess(mod, 'none')}>{t('access.none')}</Button>
                      <Button onClick={() => setModuleAccess(mod, 'read')}>{t('access.read')}</Button>
                      <Button onClick={() => setModuleAccess(mod, 'full')}>{t('access.full')}</Button>
                    </ButtonGroup>
                    <Table size="small">
                      <TableHead><TableRow><TableCell>{t('resource')}</TableCell>{mod.actions.map((a) => <TableCell key={a} align="center">{actionLabel(t, a)}</TableCell>)}</TableRow></TableHead>
                      <TableBody>
                        {mod.resources.map((r) => (
                          <TableRow key={r.resource}>
                            <TableCell>
                              <Typography variant="body2">{resourceLabel(t, r.module, r.resource)}</Typography>
                              <Typography variant="caption" color="text.secondary">{resourceHelp(t, r.module, r.resource)}</Typography>
                            </TableCell>
                            {mod.actions.map((a) => {
                              const p = r.perms.find((x) => parseKey(x.key).action === a);
                              return (
                                <TableCell key={a} align="center">
                                  {p ? <Tooltip title={p.key}><Checkbox size="small" checked={perms.includes(p.key)} onChange={() => togglePerm(p.key)} /></Tooltip> : '—'}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </AccordionDetails>
                </Accordion>
              );
            })}
          </>
        )}
      </Box>
    </FormDialog>
  );
}

function PermissionDialog({ catalog, onClose }: { catalog: CatalogModule[]; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const create = useCreatePermission();
  const [module, setModule] = useState<string>('farm');
  const [resource, setResource] = useState('');
  const [action, setAction] = useState<string>('read');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | null>(null);
  const known = catalog.find((m) => m.module === module)?.resources.map((r) => r.resource) ?? [];
  const key = `${module}:${slug(resource) || '…'}:${action}`;
  const exists = catalog.some((m) => m.keys.includes(key));
  const submit = () => {
    setError(null);
    if (!slug(resource)) { setError(t('resourceRequired')); return; }
    if (exists) { setError(t('permissionExists')); return; }
    create.mutate({ key, description: description || undefined }, { onSuccess: onClose, onError: (e) => setError(apiMessage(e) ?? t('createFailed')) });
  };
  return (
    <FormDialog open title={t('addPermission')} onClose={onClose} onSubmit={submit} submitting={create.isPending} error={error}>
      <Alert severity="info">{t('permissionIntro')}</Alert>
      <TextField select required label={t('perm.step.module')} value={module} onChange={(e) => { setModule(e.target.value); setResource(''); }}>
        {PERMISSION_MODULES.map((m) => <MenuItem key={m} value={m}>{moduleLabel(t, m)}</MenuItem>)}
      </TextField>
      <Autocomplete freeSolo options={known} inputValue={resource} onInputChange={(_, v) => setResource(v)}
        renderOption={(props, option) => <li {...props} key={option}><Stack><Typography variant="body2">{resourceLabel(t, module, option)}</Typography><Typography variant="caption" color="text.secondary">{option}</Typography></Stack></li>}
        renderInput={(params) => <TextField {...params} required label={t('perm.step.resource')} helperText={t('perm.step.resourceHelp')} />} />
      <TextField select required label={t('perm.step.action')} value={action} onChange={(e) => setAction(e.target.value)} helperText={t(`perm.actionHelp.${action}`, { defaultValue: '' })}>
        {STANDARD_ACTIONS.map((a) => <MenuItem key={a} value={a}>{actionLabel(t, a)}</MenuItem>)}
      </TextField>
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography variant="body2" color="text.secondary">{t('permissionKey')}:</Typography>
        <Chip label={key} color={exists ? 'warning' : 'primary'} sx={{ fontFamily: 'monospace' }} />
      </Stack>
      {exists && <Alert severity="warning">{t('permissionExists')}</Alert>}
      <TextField label={t('description')} value={description} onChange={(e) => setDescription(e.target.value)} />
      <Typography variant="caption" color="text.secondary">{t('customPermissionNote')}</Typography>
    </FormDialog>
  );
}
