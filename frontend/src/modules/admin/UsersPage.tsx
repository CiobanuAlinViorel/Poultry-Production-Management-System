import { Add } from '@mui/icons-material';
import { Button, Card, Chip, FormControlLabel, ListSubheader, MenuItem, Stack, Switch, Table, TableBody, TableCell, TableHead, TablePagination, TableRow, TextField } from '@mui/material';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import { useAssignmentsByUsers, useCreateUser, useRoles, useSites, useUsers, type UserListParams } from '../../shared/api/hooks';
import { SCOPE_TYPES, type CreateUserRequest, type ScopeType, type UserStatus } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import { FormDialog, PageHeader, QueryState, StatusChip, formatDate, optionsFrom } from '../../shared/ui';
import { roleName } from './permissionCatalog';

const STATUSES: UserStatus[] = ['ACTIVE', 'PENDING_ACTIVATION', 'LOCKED', 'DISABLED'];
const NO_ROLE = '__none__';
const EMPTY_FILTERS = { q: '', status: '' as UserStatus | '', role: '', scopeType: '' as ScopeType | '', scopeId: '', county: '' };

export function UsersPage() {
  const { t, i18n } = useTranslation('admin');
  const { t: tc } = useTranslation();
  const navigate = useNavigate();
  const { canGlobally } = useAccess();
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(20);
  const [f, setF] = useState(EMPTY_FILTERS);
  const [createOpen, setCreateOpen] = useState(false);
  const roles = useRoles();
  const allSites = useSites('');
  const scopeSites = useSites(f.scopeType, f.scopeType !== '' && f.scopeType !== 'GLOBAL');
  const ro = i18n.language.startsWith('ro');

  const params: UserListParams = {
    page, size, q: f.q, status: f.status,
    roleCode: f.role && f.role !== NO_ROLE ? f.role : undefined, withoutRoles: f.role === NO_ROLE,
    scopeType: f.scopeType, scopeId: f.scopeId || undefined, county: f.county || undefined,
  };
  const users = useUsers(params);
  const ids = useMemo(() => users.data?.content.map((u) => u.id) ?? [], [users.data]);
  const assignments = useAssignmentsByUsers(ids);
  const counties = optionsFrom(allSites.data ?? [], (s) => s.county);
  const update = (patch: Partial<typeof EMPTY_FILTERS>) => { setF({ ...f, ...patch }); setPage(0); };
  const activeFilters = Object.entries(f).filter(([, v]) => v !== '').length;
  const groupedRoles = [...new Set((roles.data ?? []).map((r) => r.module ?? 'CUSTOM'))];

  return (
    <>
      <PageHeader title={t('usersTitle')} subtitle={t('usersSubtitle')}
        actions={canGlobally('admin:user:write') && <Button variant="contained" startIcon={<Add />} onClick={() => setCreateOpen(true)}>{t('addUser')}</Button>} />
      <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mb: 2 }}>
        <TextField size="small" label={tc('search')} value={f.q} onChange={(e) => update({ q: e.target.value })} sx={{ minWidth: 240 }} />
        <TextField size="small" select label={t('status')} value={f.status} onChange={(e) => update({ status: e.target.value as UserStatus | '' })} sx={{ minWidth: 170 }}>
          <MenuItem value="">{t('allStatuses')}</MenuItem>
          {STATUSES.map((s) => <MenuItem key={s} value={s}>{t(`userStatus.${s}`)}</MenuItem>)}
        </TextField>
        <TextField size="small" select label={t('role')} value={f.role} onChange={(e) => update({ role: e.target.value })} sx={{ minWidth: 220 }}>
          <MenuItem value="">{t('filters.anyRole')}</MenuItem>
          <MenuItem value={NO_ROLE}>{t('filters.noRole')}</MenuItem>
          {groupedRoles.flatMap((m) => [
            <ListSubheader key={`h-${m}`}>{t(`roleModule.${m}`, { defaultValue: m })}</ListSubheader>,
            ...(roles.data ?? []).filter((r) => (r.module ?? 'CUSTOM') === m).map((r) => <MenuItem key={r.code} value={r.code}>{roleName(r, ro)}</MenuItem>),
          ])}
        </TextField>
        <TextField size="small" select label={t('scope')} value={f.scopeType} disabled={f.role === NO_ROLE}
          onChange={(e) => update({ scopeType: e.target.value as ScopeType | '', scopeId: '' })} sx={{ minWidth: 180 }}>
          <MenuItem value="">{t('filters.anyScope')}</MenuItem>
          {SCOPE_TYPES.map((s) => <MenuItem key={s} value={s}>{t(`scopeType.${s}`)}</MenuItem>)}
        </TextField>
        <TextField size="small" select label={t('site')} value={f.scopeId} disabled={f.role === NO_ROLE || f.scopeType === '' || f.scopeType === 'GLOBAL'}
          onChange={(e) => update({ scopeId: e.target.value })} sx={{ minWidth: 220 }} helperText={f.scopeType === '' ? t('filters.pickScopeFirst') : undefined}>
          <MenuItem value="">{t('filters.anySite')}</MenuItem>
          {scopeSites.data?.map((s) => <MenuItem key={s.siteId} value={s.siteId}>{s.name ?? s.code} · {s.code}</MenuItem>)}
        </TextField>
        <TextField size="small" select label={t('filters.county')} value={f.county} disabled={f.role === NO_ROLE} onChange={(e) => update({ county: e.target.value })} sx={{ minWidth: 170 }}>
          <MenuItem value="">{t('filters.anyCounty')}</MenuItem>
          {counties.map((c) => <MenuItem key={c.value} value={c.value}>{c.label}</MenuItem>)}
        </TextField>
        {activeFilters > 0 && <Button size="small" onClick={() => update(EMPTY_FILTERS)}>{tc('filters.clear')}</Button>}
      </Stack>
      <Card sx={{ overflowX: 'auto' }}>
        <QueryState isLoading={users.isLoading} isError={users.isError} isEmpty={users.data?.content.length === 0} emptyMessage={t('noUsers')}>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>{t('name')}</TableCell>
                <TableCell>{t('email')}</TableCell>
                <TableCell>{t('username')}</TableCell>
                <TableCell>{t('status')}</TableCell>
                <TableCell>{t('roles')}</TableCell>
                <TableCell>{t('lastLogin')}</TableCell>
                <TableCell>{t('createdAt')}</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {users.data?.content.map((user) => (
                <TableRow key={user.id} hover sx={{ cursor: 'pointer' }} onClick={() => navigate(`/admin/users/${user.id}`)}>
                  <TableCell><Link to={`/admin/users/${user.id}`} onClick={(e) => e.stopPropagation()}>{user.displayName ?? user.email}</Link></TableCell>
                  <TableCell>{user.email}</TableCell>
                  <TableCell>{user.username ?? '—'}</TableCell>
                  <TableCell><StatusChip value={user.status} label={t(`userStatus.${user.status}`)} /></TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={0.5} useFlexGap flexWrap="wrap">
                      {(assignments.data?.[user.id] ?? []).map((a) => (
                        <Chip key={a.id} size="small" variant="outlined" label={a.scopeType === 'GLOBAL' ? a.roleCode : `${a.roleCode} @ ${a.scopeName ?? a.scopeType}`} />
                      ))}
                      {assignments.isSuccess && !(assignments.data?.[user.id]?.length) && <Chip size="small" color="warning" label={t('noRoles')} />}
                    </Stack>
                  </TableCell>
                  <TableCell>{formatDate(user.lastLoginAt, true)}</TableCell>
                  <TableCell>{formatDate(user.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <TablePagination component="div" count={users.data?.totalElements ?? 0} page={page} rowsPerPage={size}
            onPageChange={(_, p) => setPage(p)} onRowsPerPageChange={(e) => { setSize(Number(e.target.value)); setPage(0); }} rowsPerPageOptions={[10, 20, 50]} />
        </QueryState>
      </Card>
      <CreateUserDialog open={createOpen} onClose={() => setCreateOpen(false)} />
    </>
  );
}

function CreateUserDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation('admin');
  const create = useCreateUser();
  const [form, setForm] = useState<CreateUserRequest>({ email: '', username: '', displayName: '', locale: 'ro', sendActivationEmail: false, initialPassword: '' });
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof CreateUserRequest) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((prev) => ({ ...prev, [k]: e.target.value }));
  const submit = () => {
    setError(null);
    const body: CreateUserRequest = { ...form, username: form.username || undefined, displayName: form.displayName || undefined, initialPassword: form.initialPassword || undefined };
    create.mutate(body, {
      onSuccess: () => { onClose(); setForm({ email: '', username: '', displayName: '', locale: 'ro', sendActivationEmail: false, initialPassword: '' }); },
      onError: (e: unknown) => setError(apiMessage(e) ?? t('createFailed')),
    });
  };
  return (
    <FormDialog open={open} title={t('addUser')} onClose={onClose} onSubmit={submit} submitting={create.isPending} error={error}>
      <TextField label={t('email')} type="email" required value={form.email} onChange={set('email')} autoFocus />
      <TextField label={t('displayName')} value={form.displayName} onChange={set('displayName')} />
      <TextField label={t('username')} value={form.username} onChange={set('username')} />
      <TextField select label={t('locale')} value={form.locale} onChange={set('locale')}>
        <MenuItem value="ro">Română</MenuItem>
        <MenuItem value="en">English</MenuItem>
      </TextField>
      <TextField label={t('initialPassword')} type="password" value={form.initialPassword} onChange={set('initialPassword')} helperText={t('initialPasswordHelp')} />
      <FormControlLabel control={<Switch checked={form.sendActivationEmail} onChange={(e) => setForm((prev) => ({ ...prev, sendActivationEmail: e.target.checked }))} />} label={t('sendActivationEmail')} />
    </FormDialog>
  );
}
