import { Add, GridView, PointOfSale, TableRows } from '@mui/icons-material';
import { Box, Button, Card, CardActionArea, CardContent, Grid2 as Grid, Stack, ToggleButton, ToggleButtonGroup, Typography } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { useSiteList, type SiteModule } from '../../shared/api/hooks';
import { AreaPerms } from '../../shared/auth/access';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, FilterBar, PageHeader, QueryState, StatusChip, formatNumber, optionsFrom, useListFilters, type Column, type FilterDef } from '../../shared/ui';
import { SiteFormDialog } from './SiteFormDialog';
import { SITE_MODULES, siteTitle, type AnySite } from './siteModules';

const VIEW_KEY = 'ppms.sites.view';

/** List of the sites of one module (farms, breeder sites, hatcheries, slaughterhouses) with county / capacity / status filters. */
export function SitesPage({ module }: { module: SiteModule }) {
  const { t } = useTranslation('sites');
  const navigate = useNavigate();
  const { can, canGlobally, visible } = useAccess();
  const cfg = SITE_MODULES[module];
  const sites = useSiteList(module);
  const list = visible((sites.data ?? []) as AnySite[], cfg.readPerm, cfg.scopeType);
  const [view, setView] = useState<'cards' | 'table'>(() => (localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'cards'));
  const [createOpen, setCreateOpen] = useState(false);
  const defs: FilterDef<AnySite>[] = [
    { key: 'q', type: 'search', fields: (s) => [s.code, s.name, s.address, s.county] },
    { key: 'county', type: 'select', label: t('county'), options: optionsFrom(list, (s) => s.county), value: (s) => s.county },
    { key: 'active', type: 'select', label: t('status'), options: [{ value: 'true', label: t('active') }, { value: 'false', label: t('inactive') }], value: (s) => String(s.active) },
    { key: 'capacity', type: 'range', label: t(`capacity.${module}`), value: cfg.capacity },
  ];
  const filters = useListFilters(list, defs);
  const changeView = (v: 'cards' | 'table' | null) => { if (v) { setView(v); localStorage.setItem(VIEW_KEY, v); } };
  const open = (s: AnySite) => navigate(`${cfg.basePath}/${s.id}`);
  const createButton = canGlobally(cfg.writePerm) && <Button variant="contained" startIcon={<Add />} onClick={() => setCreateOpen(true)}>{t(`${module}.new`)}</Button>;
  const columns: Column<AnySite>[] = [
    { key: 'code', label: t('code'), render: (s) => s.code },
    { key: 'name', label: t('name'), render: (s) => s.name ?? '—' },
    { key: 'county', label: t('county'), render: (s) => s.county ?? '—' },
    { key: 'capacity', label: t(`capacity.${module}`), align: 'right', render: (s) => formatNumber(cfg.capacity(s)) },
    ...(list[0] ? cfg.stats(list[0], t).map((stat, i) => ({ key: `stat-${i}`, label: stat.label, align: 'right' as const, render: (s: AnySite) => cfg.stats(s, t)[i]?.value ?? '—' })) : []),
    { key: 'status', label: t('status'), render: (s) => <StatusChip value={s.active} label={s.active ? t('active') : t('inactive')} /> },
  ];

  return (
    <>
      <PageHeader title={t(`${module}.title`)} subtitle={t(`${module}.subtitle`)} actions={<>
        {module === 'slaughterhouse' && can(AreaPerms.sales) && <Button startIcon={<PointOfSale />} onClick={() => navigate('/sales')}>{t('salesLink')}</Button>}
        <ToggleButtonGroup size="small" exclusive value={view} onChange={(_, v) => changeView(v)}>
          <ToggleButton value="cards" aria-label={t('viewCards')}><GridView fontSize="small" /></ToggleButton>
          <ToggleButton value="table" aria-label={t('viewTable')}><TableRows fontSize="small" /></ToggleButton>
        </ToggleButtonGroup>
        {createButton}
      </>} />
      <FilterBar filters={filters} />
      <QueryState isLoading={sites.isLoading} isError={sites.isError} isEmpty={filters.items.length === 0}
        emptyMessage={list.length ? t('noMatches') : t('noSites')} emptyAction={list.length ? undefined : createButton}>
        {view === 'table' ? (
          <DataTable rows={filters.items} columns={columns} rowKey={(s) => s.id} onRowClick={open} empty={t('noMatches')} />
        ) : (
          <Grid container spacing={2}>
            {filters.items.map((s) => (
              <Grid key={s.id} size={{ xs: 12, sm: 6, md: 4, lg: 3 }}>
                <Card sx={{ height: '100%', opacity: s.active ? 1 : 0.7 }}>
                  <CardActionArea onClick={() => open(s)} sx={{ height: '100%', alignItems: 'stretch' }}>
                    <CardContent>
                      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                        <Typography variant="h6" noWrap>{siteTitle(s)}</Typography>
                        <StatusChip value={s.active} label={s.active ? t('active') : t('inactive')} />
                      </Stack>
                      <Typography variant="body2" color="text.secondary">{[s.code, s.county].filter(Boolean).join(' · ')}</Typography>
                      <Typography variant="body2" color="text.secondary" noWrap>{s.address || '—'}</Typography>
                      <Box sx={{ mt: 1.5, display: 'grid', gridTemplateColumns: '1fr auto', rowGap: 0.25, columnGap: 1 }}>
                        <Typography variant="body2">{t(`capacity.${module}`)}</Typography>
                        <Typography variant="body2" fontWeight={600} textAlign="right">{formatNumber(cfg.capacity(s))}</Typography>
                        {cfg.stats(s, t).map((stat) => [
                          <Typography key={`${stat.label}-l`} variant="body2" color="text.secondary">{stat.label}</Typography>,
                          <Typography key={`${stat.label}-v`} variant="body2" textAlign="right">{stat.value}</Typography>,
                        ])}
                      </Box>
                    </CardContent>
                  </CardActionArea>
                </Card>
              </Grid>
            ))}
          </Grid>
        )}
      </QueryState>
      {createOpen && <SiteFormDialog module={module} onClose={() => setCreateOpen(false)} />}
    </>
  );
}
