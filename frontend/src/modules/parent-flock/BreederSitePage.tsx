import { Add } from '@mui/icons-material';
import { Button, Stack, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import { useBreeds, useCloseFlock, useCreateFlock, useCreatePfEggBatch, useCreatePfHouse, useFlocks, usePfEggBatches, usePfHouses, useSite } from '../../shared/api/hooks';
import type { Flock, PfEggBatch, PfHouse } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, EntityFormDialog, FilterBar, QueryState, StatTiles, StatusChip, UsageBar, formatDate, formatNumber, num, opt, today, useListFilters, type Column } from '../../shared/ui';
import { SiteHeader } from '../sites/SiteHeader';
import { useSiteTabs } from '../sites/useSiteTabs';

type TabKey = 'houses' | 'flocks' | 'eggs';
const READ: Record<TabKey, string> = { houses: 'parent-flock:house:read', flocks: 'parent-flock:flock:read', eggs: 'parent-flock:egg-batch:read' };
const WRITE: Record<TabKey, string> = { houses: 'parent-flock:house:write', flocks: 'parent-flock:flock:write', eggs: 'parent-flock:egg-batch:write' };
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Breeder site workspace: situation (houses, birds, eggs) plus houses, flocks and hatching egg batches. */
export function BreederSitePage() {
  const { t } = useTranslation('parentFlock');
  const { siteId = '' } = useParams();
  const { current: tab, readable, select } = useSiteTabs(READ, 'BREEDER_SITE', siteId);
  const { canAt } = useAccess();
  const site = useSite('parent-flock', siteId);
  const houses = usePfHouses(siteId, readable('houses'));
  const flocks = useFlocks(siteId, readable('flocks'));
  const eggs = usePfEggBatches(siteId, readable('eggs'));
  const [dialog, setDialog] = useState<TabKey | null>(null);
  const s = site.data;
  const activeFlocks = new Map((flocks.data ?? []).filter((f) => f.status === 'ACTIVE').map((f) => [f.houseId, f]));
  const houseName = (id: string) => { const h = houses.data?.find((x) => x.id === id); return h ? `${h.code} — ${h.name}` : id; };

  return (
    <>
      <SiteHeader module="parent-flock" site={s} actions={tab && canAt(WRITE[tab], 'BREEDER_SITE', siteId) && (
        <Button variant="contained" startIcon={<Add />} onClick={() => setDialog(tab)}>{t(`new.${tab}`)}</Button>
      )} />
      <QueryState isLoading={site.isLoading} isError={site.isError}>
        {s && (
          <StatTiles items={[
            { label: t('stats.houses'), value: `${formatNumber(s.houseCount)} / ${formatNumber(s.capacityHouses)}`, hint: t('stats.housesHint') },
            { label: t('stats.capacity'), value: formatNumber(s.totalCapacity) },
            { label: t('stats.activeFlocks'), value: formatNumber(s.activeFlocks) },
            { label: t('stats.birdsPlaced'), value: formatNumber(s.birdsPlaced) },
            { label: t('stats.liveBirds'), value: formatNumber(s.liveBirds), progress: pct(s.liveBirds, s.totalCapacity), hint: t('stats.occupancy', { pct: pct(s.liveBirds, s.totalCapacity) }) },
            { label: t('stats.eggs7Days'), value: formatNumber(s.eggsLast7Days) },
          ]} />
        )}
        {tab && (
          <Tabs value={tab} onChange={(_, v: TabKey) => select(v)} sx={{ mb: 2 }}>
            {readable('houses') && <Tab value="houses" label={`${t('houses')} (${houses.data?.length ?? 0})`} />}
            {readable('flocks') && <Tab value="flocks" label={`${t('flocks')} (${flocks.data?.length ?? 0})`} />}
            {readable('eggs') && <Tab value="eggs" label={`${t('eggBatches')} (${eggs.data?.length ?? 0})`} />}
          </Tabs>
        )}
        {tab === 'houses' && <QueryState isLoading={houses.isLoading} isError={houses.isError}><HousesTab houses={houses.data ?? []} activeFlocks={activeFlocks} /></QueryState>}
        {tab === 'flocks' && <QueryState isLoading={flocks.isLoading} isError={flocks.isError}><FlocksTab siteId={siteId} flocks={flocks.data ?? []} houseName={houseName} houses={houses.data ?? []} /></QueryState>}
        {tab === 'eggs' && <QueryState isLoading={eggs.isLoading} isError={eggs.isError}><EggsTab batches={eggs.data ?? []} flocks={flocks.data ?? []} houseName={houseName} /></QueryState>}
      </QueryState>
      {dialog === 'houses' && <HouseDialog siteId={siteId} onClose={() => setDialog(null)} />}
      {dialog === 'flocks' && <FlockDialog siteId={siteId} houses={(houses.data ?? []).filter((h) => h.active && !activeFlocks.has(h.id))} onClose={() => setDialog(null)} />}
      {dialog === 'eggs' && <EggBatchDialog siteId={siteId} flocks={(flocks.data ?? []).filter((f) => f.status === 'ACTIVE')} houseName={houseName} onClose={() => setDialog(null)} />}
    </>
  );
}

function HousesTab({ houses, activeFlocks }: { houses: PfHouse[]; activeFlocks: Map<string, Flock> }) {
  const { t } = useTranslation('parentFlock');
  const birds = (h: PfHouse) => { const f = activeFlocks.get(h.id); return f ? f.femaleCount + f.maleCount : 0; };
  const filters = useListFilters(houses, [
    { key: 'q', type: 'search', fields: (h) => [h.code, h.name] },
    { key: 'active', type: 'select', label: t('status'), options: [{ value: 'true', label: t('active') }, { value: 'false', label: t('inactive') }], value: (h) => String(h.active) },
    { key: 'occupied', type: 'select', label: t('occupancy'), options: [{ value: 'yes', label: t('occupied') }, { value: 'no', label: t('empty') }], value: (h) => (activeFlocks.has(h.id) ? 'yes' : 'no') },
    { key: 'capacity', type: 'range', label: t('capacity'), value: (h) => h.capacity },
  ]);
  const columns: Column<PfHouse>[] = [
    { key: 'code', label: t('code'), render: (h) => h.code },
    { key: 'name', label: t('name'), render: (h) => h.name },
    { key: 'capacity', label: t('capacity'), align: 'right', render: (h) => formatNumber(h.capacity) },
    { key: 'area', label: t('areaM2'), align: 'right', render: (h) => formatNumber(h.areaM2) },
    { key: 'birds', label: t('currentBirds'), align: 'right', render: (h) => formatNumber(birds(h)) },
    { key: 'usage', label: t('occupancy'), render: (h) => <UsageBar value={birds(h)} max={h.capacity} /> },
    { key: 'status', label: t('status'), render: (h) => <StatusChip value={h.active} label={h.active ? t('active') : t('inactive')} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(h) => h.id} empty={houses.length ? t('noMatches') : t('noHouses')} /></>;
}

function FlocksTab({ siteId, flocks, houses, houseName }: { siteId: string; flocks: Flock[]; houses: PfHouse[]; houseName: (id: string) => string }) {
  const { t } = useTranslation('parentFlock');
  const navigate = useNavigate();
  const { canAt } = useAccess();
  const close = useCloseFlock(siteId);
  const filters = useListFilters(flocks, [
    { key: 'q', type: 'search', fields: (f) => [f.breedCode, houseName(f.houseId)] },
    { key: 'status', type: 'select', label: t('status'), options: ['ACTIVE', 'CLOSED'].map((s) => ({ value: s, label: t(`flockStatus.${s}`) })), value: (f) => f.status },
    { key: 'house', type: 'select', label: t('house'), options: houses.map((h) => ({ value: h.id, label: `${h.code} — ${h.name}` })), value: (f) => f.houseId },
    { key: 'arrival', type: 'dateRange', label: t('arrivalDate'), value: (f) => f.arrivalDate },
  ]);
  const open = (f: Flock) => navigate(`/parent-flock/${siteId}/flocks/${f.id}`);
  const columns: Column<Flock>[] = [
    { key: 'house', label: t('house'), render: (f) => houseName(f.houseId) },
    { key: 'breed', label: t('breed'), render: (f) => f.breedCode },
    { key: 'arrival', label: t('arrivalDate'), render: (f) => formatDate(f.arrivalDate) },
    { key: 'end', label: t('expectedEnd'), render: (f) => formatDate(f.expectedEndDate) },
    { key: 'hens', label: t('femaleCount'), align: 'right', render: (f) => formatNumber(f.femaleCount) },
    { key: 'males', label: t('maleCount'), align: 'right', render: (f) => formatNumber(f.maleCount) },
    { key: 'status', label: t('status'), render: (f) => <StatusChip value={f.status} label={t(`flockStatus.${f.status}`)} /> },
    {
      key: 'actions', label: '', align: 'right', render: (f) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
          <Button size="small" onClick={() => open(f)}>{t('open')}</Button>
          {f.status === 'ACTIVE' && canAt('parent-flock:flock:write', 'BREEDER_SITE', siteId) && <Button size="small" color="warning" onClick={() => close.mutate(f.id)}>{t('closeFlock')}</Button>}
        </Stack>
      ),
    },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(f) => f.id} onRowClick={open} empty={flocks.length ? t('noMatches') : t('noFlocks')} /></>;
}

function EggsTab({ batches, flocks, houseName }: { batches: PfEggBatch[]; flocks: Flock[]; houseName: (id: string) => string }) {
  const { t } = useTranslation('parentFlock');
  const flockLabel = (id: string) => { const f = flocks.find((x) => x.id === id); return f ? `${houseName(f.houseId)} · ${f.breedCode}` : id; };
  const filters = useListFilters(batches, [
    { key: 'q', type: 'search', fields: (b) => [b.batchCode, b.qualityGrade, b.reservedFor] },
    { key: 'status', type: 'select', label: t('status'), options: ['IN_STORE', 'RESERVED', 'DISPATCHED', 'DISCARDED'].map((s) => ({ value: s, label: t(`eggStatus.${s}`) })), value: (b) => b.status },
    { key: 'flock', type: 'select', label: t('flock'), options: flocks.map((f) => ({ value: f.id, label: flockLabel(f.id) })), value: (b) => b.flockId },
    { key: 'quantity', type: 'range', label: t('quantity'), value: (b) => b.quantity },
    { key: 'laid', type: 'dateRange', label: t('laidDate'), value: (b) => b.laidDate },
  ]);
  const columns: Column<PfEggBatch>[] = [
    { key: 'code', label: t('batchCode'), render: (b) => b.batchCode },
    { key: 'flock', label: t('flock'), render: (b) => flockLabel(b.flockId) },
    { key: 'laid', label: t('laidDate'), render: (b) => formatDate(b.laidDate) },
    { key: 'storage', label: t('storageDays'), align: 'right', render: (b) => b.storageDays },
    { key: 'grade', label: t('qualityGrade'), render: (b) => b.qualityGrade ?? '—' },
    { key: 'qty', label: t('quantity'), align: 'right', render: (b) => formatNumber(b.quantity) },
    { key: 'status', label: t('status'), render: (b) => <StatusChip value={b.status} label={t(`eggStatus.${b.status}`, { defaultValue: b.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(b) => b.id} empty={batches.length ? t('noMatches') : t('noEggBatches')} /></>;
}

function HouseDialog({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const { t } = useTranslation('parentFlock');
  const create = useCreatePfHouse(siteId);
  return (
    <EntityFormDialog title={t('new.houses')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'code', label: t('code'), required: true, half: true },
        { key: 'name', label: t('name'), required: true, half: true },
        { key: 'capacity', label: t('capacity'), type: 'number', required: true, half: true },
        { key: 'areaM2', label: t('areaM2'), type: 'number', half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ code: v.code ?? '', name: v.name ?? '', capacity: num(v.capacity) ?? 0, areaM2: num(v.areaM2) },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function FlockDialog({ siteId, houses, onClose }: { siteId: string; houses: PfHouse[]; onClose: () => void }) {
  const { t } = useTranslation('parentFlock');
  const create = useCreateFlock(siteId);
  const breeds = useBreeds();
  return (
    <EntityFormDialog title={t('new.flocks')} onClose={onClose} submitting={create.isPending} initial={{ arrivalDate: today(), femaleCount: '0', maleCount: '0' }}
      fields={[
        { key: 'houseId', label: t('house'), type: 'select', required: true, options: houses.map((h) => ({ value: h.id, label: `${h.code} — ${h.name} (${h.capacity.toLocaleString()})` })), helperText: houses.length ? undefined : t('noFreeHouses') },
        breeds.data?.length
          ? { key: 'breedCode', label: t('breed'), type: 'select', required: true, options: breeds.data.map((b) => ({ value: b.code, label: `${b.code} — ${b.name}` })) }
          : { key: 'breedCode', label: t('breed'), required: true },
        { key: 'arrivalDate', label: t('arrivalDate'), type: 'date', required: true, half: true },
        { key: 'expectedEndDate', label: t('expectedEnd'), type: 'date', half: true },
        { key: 'femaleCount', label: t('femaleCount'), type: 'number', required: true, half: true },
        { key: 'maleCount', label: t('maleCount'), type: 'number', required: true, half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({
        houseId: v.houseId ?? '', breedCode: v.breedCode ?? '', arrivalDate: v.arrivalDate ?? today(), expectedEndDate: opt(v.expectedEndDate),
        femaleCount: num(v.femaleCount) ?? 0, maleCount: num(v.maleCount) ?? 0,
      }, { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function EggBatchDialog({ siteId, flocks, houseName, onClose }: { siteId: string; flocks: Flock[]; houseName: (id: string) => string; onClose: () => void }) {
  const { t } = useTranslation('parentFlock');
  const create = useCreatePfEggBatch(siteId);
  return (
    <EntityFormDialog title={t('new.eggs')} onClose={onClose} submitting={create.isPending} initial={{ laidDate: today(), storageDays: '0' }}
      fields={[
        { key: 'flockId', label: t('flock'), type: 'select', required: true, options: flocks.map((f) => ({ value: f.id, label: `${houseName(f.houseId)} · ${f.breedCode}` })), helperText: flocks.length ? undefined : t('noActiveFlocks') },
        { key: 'batchCode', label: t('batchCode'), required: true, half: true },
        { key: 'laidDate', label: t('laidDate'), type: 'date', required: true, half: true },
        { key: 'quantity', label: t('quantity'), type: 'number', required: true, half: true },
        { key: 'storageDays', label: t('storageDays'), type: 'number', required: true, half: true },
        { key: 'qualityGrade', label: t('qualityGrade'), half: true },
        { key: 'reservedFor', label: t('reservedFor'), half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({
        flockId: v.flockId ?? '', batchCode: v.batchCode ?? '', laidDate: v.laidDate ?? today(), quantity: num(v.quantity) ?? 0,
        storageDays: num(v.storageDays) ?? 0, qualityGrade: opt(v.qualityGrade), reservedFor: opt(v.reservedFor),
      }, { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}
