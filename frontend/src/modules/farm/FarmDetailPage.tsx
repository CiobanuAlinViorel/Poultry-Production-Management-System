import { Add } from '@mui/icons-material';
import { Button, Stack, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import { useBreeds, useCloseLot, useCreateHouse, useCreateLot, useCreateSilo, useHouses, useLots, useSilos, useSite } from '../../shared/api/hooks';
import type { House, Lot, Silo } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import {
  DataTable, EntityFormDialog, FilterBar, QueryState, StatTiles, StatusChip, UsageBar, formatDate, formatNumber, num, opt, today, useListFilters,
  type Column, type FilterDef,
} from '../../shared/ui';
import { SiteHeader } from '../sites/SiteHeader';
import { useSiteTabs } from '../sites/useSiteTabs';

type TabKey = 'houses' | 'silos' | 'lots';
const READ_PERM: Record<TabKey, string> = { houses: 'farm:house:read', silos: 'farm:silo:read', lots: 'farm:lot:read' };
const WRITE_PERM: Record<TabKey, string> = { houses: 'farm:house:write', silos: 'farm:silo:write', lots: 'farm:lot:write' };
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Farm workspace: its situation (capacity, occupancy, lots) and the houses, silos and lots inside it. */
export function FarmDetailPage() {
  const { t } = useTranslation('farm');
  const { farmId = '' } = useParams();
  const { current: tab, readable, select } = useSiteTabs(READ_PERM, 'FARM', farmId);
  const { canAt } = useAccess();
  const farm = useSite('farm', farmId);
  const houses = useHouses(farmId, readable('houses'));
  const silos = useSilos(farmId, readable('silos'));
  const lots = useLots(farmId, readable('lots'));
  const [dialog, setDialog] = useState<TabKey | null>(null);
  const f = farm.data;
  const activeLots = new Map((lots.data ?? []).filter((l) => l.status === 'ACTIVE').map((l) => [l.houseId, l]));

  return (
    <>
      <SiteHeader module="farm" site={f} actions={tab && canAt(WRITE_PERM[tab], 'FARM', farmId) && (
        <Button variant="contained" startIcon={<Add />} onClick={() => setDialog(tab)}>{t(`new.${tab}`)}</Button>
      )} />
      <QueryState isLoading={farm.isLoading} isError={farm.isError}>
        {f && (
          <StatTiles items={[
            { label: t('stats.houses'), value: formatNumber(f.houseCount) },
            { label: t('stats.capacity'), value: formatNumber(f.totalCapacity) },
            { label: t('stats.area'), value: `${formatNumber(Number(f.totalAreaM2))} m²` },
            { label: t('stats.activeLots'), value: formatNumber(f.activeLots) },
            { label: t('stats.birdsPlaced'), value: formatNumber(f.birdsPlaced) },
            { label: t('stats.liveBirds'), value: formatNumber(f.liveBirds), progress: pct(f.liveBirds, f.totalCapacity), hint: t('stats.occupancy', { pct: pct(f.liveBirds, f.totalCapacity) }) },
          ]} />
        )}
        {tab && (
          <Tabs value={tab} onChange={(_, v: TabKey) => select(v)} sx={{ mb: 2 }}>
            {readable('houses') && <Tab value="houses" label={`${t('houses')} (${houses.data?.length ?? 0})`} />}
            {readable('silos') && <Tab value="silos" label={`${t('silos')} (${silos.data?.length ?? 0})`} />}
            {readable('lots') && <Tab value="lots" label={`${t('lots')} (${lots.data?.length ?? 0})`} />}
          </Tabs>
        )}
        {tab === 'houses' && <QueryState isLoading={houses.isLoading} isError={houses.isError}><HousesTab houses={houses.data ?? []} activeLots={activeLots} /></QueryState>}
        {tab === 'silos' && <QueryState isLoading={silos.isLoading} isError={silos.isError}><SilosTab silos={silos.data ?? []} /></QueryState>}
        {tab === 'lots' && <QueryState isLoading={lots.isLoading} isError={lots.isError}><LotsTab farmId={farmId} lots={lots.data ?? []} houses={houses.data ?? []} /></QueryState>}
      </QueryState>
      {dialog === 'houses' && <HouseDialog farmId={farmId} onClose={() => setDialog(null)} />}
      {dialog === 'silos' && <SiloDialog farmId={farmId} onClose={() => setDialog(null)} />}
      {dialog === 'lots' && <LotDialog farmId={farmId} houses={(houses.data ?? []).filter((h) => h.active && !activeLots.has(h.id))} onClose={() => setDialog(null)} />}
    </>
  );
}

function HousesTab({ houses, activeLots }: { houses: House[]; activeLots: Map<string, Lot> }) {
  const { t } = useTranslation('farm');
  const birds = (h: House) => { const l = activeLots.get(h.id); return l ? l.femaleCount + l.maleCount : 0; };
  const defs: FilterDef<House>[] = [
    { key: 'q', type: 'search', fields: (h) => [h.code, h.name] },
    { key: 'active', type: 'select', label: t('status'), options: [{ value: 'true', label: t('active') }, { value: 'false', label: t('inactive') }], value: (h) => String(h.active) },
    { key: 'occupied', type: 'select', label: t('occupancy'), options: [{ value: 'yes', label: t('occupied') }, { value: 'no', label: t('empty') }], value: (h) => (activeLots.has(h.id) ? 'yes' : 'no') },
    { key: 'capacity', type: 'range', label: t('capacity'), value: (h) => h.capacity },
    { key: 'area', type: 'range', label: t('areaM2'), value: (h) => Number(h.areaM2) },
  ];
  const filters = useListFilters(houses, defs);
  const columns: Column<House>[] = [
    { key: 'code', label: t('code'), render: (h) => h.code },
    { key: 'name', label: t('name'), render: (h) => h.name },
    { key: 'capacity', label: t('capacity'), align: 'right', render: (h) => formatNumber(h.capacity) },
    { key: 'area', label: t('areaM2'), align: 'right', render: (h) => formatNumber(Number(h.areaM2)) },
    { key: 'density', label: t('density'), align: 'right', render: (h) => (Number(h.areaM2) > 0 ? (h.capacity / Number(h.areaM2)).toFixed(1) : '—') },
    { key: 'birds', label: t('currentBirds'), align: 'right', render: (h) => formatNumber(birds(h)) },
    { key: 'usage', label: t('occupancy'), render: (h) => <UsageBar value={birds(h)} max={h.capacity} /> },
    { key: 'status', label: t('status'), render: (h) => <StatusChip value={h.active} label={h.active ? t('active') : t('inactive')} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(h) => h.id} empty={houses.length ? t('noMatches') : t('noHouses')} /></>;
}

function SilosTab({ silos }: { silos: Silo[] }) {
  const { t } = useTranslation('farm');
  const filters = useListFilters(silos, [
    { key: 'q', type: 'search', fields: (s) => [s.code, s.name] },
    { key: 'capacity', type: 'range', label: t('capacityKg'), value: (s) => Number(s.capacityKg) },
  ]);
  const columns: Column<Silo>[] = [
    { key: 'code', label: t('code'), render: (s) => s.code },
    { key: 'name', label: t('name'), render: (s) => s.name },
    { key: 'capacity', label: t('capacityKg'), align: 'right', render: (s) => formatNumber(Number(s.capacityKg)) },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(s) => s.id} empty={silos.length ? t('noMatches') : t('noSilos')} /></>;
}

function LotsTab({ farmId, lots, houses }: { farmId: string; lots: Lot[]; houses: House[] }) {
  const { t } = useTranslation('farm');
  const navigate = useNavigate();
  const { canAt } = useAccess();
  const closeLot = useCloseLot(farmId);
  const houseName = (id: string) => { const h = houses.find((x) => x.id === id); return h ? `${h.code} — ${h.name}` : id; };
  const filters = useListFilters(lots, [
    { key: 'q', type: 'search', fields: (l) => [l.breedCode, houseName(l.houseId)] },
    { key: 'status', type: 'select', label: t('status'), options: ['ACTIVE', 'CLOSED'].map((s) => ({ value: s, label: t(`lotStatus.${s}`) })), value: (l) => l.status },
    { key: 'house', type: 'select', label: t('house'), options: houses.map((h) => ({ value: h.id, label: `${h.code} — ${h.name}` })), value: (l) => l.houseId },
    { key: 'arrival', type: 'dateRange', label: t('arrivalDate'), value: (l) => l.arrivalDate },
  ]);
  const columns: Column<Lot>[] = [
    { key: 'house', label: t('house'), render: (l) => houseName(l.houseId) },
    { key: 'breed', label: t('breed'), render: (l) => l.breedCode },
    { key: 'arrival', label: t('arrivalDate'), render: (l) => formatDate(l.arrivalDate) },
    { key: 'birds', label: t('birds'), align: 'right', render: (l) => formatNumber(l.femaleCount + l.maleCount) },
    { key: 'catch', label: t('expectedCatch'), render: (l) => formatDate(l.expectedCatchDate) },
    { key: 'status', label: t('status'), render: (l) => <StatusChip value={l.status} label={t(`lotStatus.${l.status}`, { defaultValue: l.status })} /> },
    {
      key: 'actions', label: '', align: 'right', render: (l) => (
        <Stack direction="row" spacing={1} justifyContent="flex-end" onClick={(e) => e.stopPropagation()}>
          <Button size="small" onClick={() => navigate(`/farm/${farmId}/lots/${l.id}`)}>{t('open')}</Button>
          {l.status === 'ACTIVE' && canAt('farm:lot:close', 'FARM', farmId) && <Button size="small" color="warning" onClick={() => closeLot.mutate(l.id)}>{t('closeLot')}</Button>}
        </Stack>
      ),
    },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(l) => l.id} onRowClick={(l) => navigate(`/farm/${farmId}/lots/${l.id}`)} empty={lots.length ? t('noMatches') : t('noLots')} /></>;
}

function HouseDialog({ farmId, onClose }: { farmId: string; onClose: () => void }) {
  const { t } = useTranslation('farm');
  const create = useCreateHouse(farmId);
  return (
    <EntityFormDialog title={t('new.houses')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'code', label: t('code'), required: true, half: true },
        { key: 'name', label: t('name'), required: true, half: true },
        { key: 'capacity', label: t('capacity'), type: 'number', required: true, half: true },
        { key: 'areaM2', label: t('areaM2'), type: 'number', required: true, half: true, helperText: t('areaHelp') },
      ]}
      onSubmit={(v, fail) => create.mutate({ code: v.code ?? '', name: v.name ?? '', capacity: num(v.capacity) ?? 0, areaM2: num(v.areaM2) ?? 0, active: true },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function SiloDialog({ farmId, onClose }: { farmId: string; onClose: () => void }) {
  const { t } = useTranslation('farm');
  const create = useCreateSilo(farmId);
  return (
    <EntityFormDialog title={t('new.silos')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'code', label: t('code'), required: true, half: true },
        { key: 'name', label: t('name'), required: true, half: true },
        { key: 'capacityKg', label: t('capacityKg'), type: 'number', required: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ code: v.code ?? '', name: v.name ?? '', capacityKg: num(v.capacityKg) ?? 0 },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function LotDialog({ farmId, houses, onClose }: { farmId: string; houses: House[]; onClose: () => void }) {
  const { t } = useTranslation('farm');
  const create = useCreateLot(farmId);
  const breeds = useBreeds();
  return (
    <EntityFormDialog title={t('new.lots')} onClose={onClose} submitting={create.isPending} intro={t('lotHelp')} initial={{ arrivalDate: today(), femaleCount: '0', maleCount: '0' }}
      fields={[
        { key: 'houseId', label: t('house'), type: 'select', required: true, options: houses.map((h) => ({ value: h.id, label: `${h.code} — ${h.name} (${h.capacity.toLocaleString()})` })), helperText: houses.length ? undefined : t('noFreeHouses') },
        breeds.data?.length
          ? { key: 'breedCode', label: t('breed'), type: 'select', required: true, options: breeds.data.map((b) => ({ value: b.code, label: `${b.code} — ${b.name}` })) }
          : { key: 'breedCode', label: t('breed'), required: true, helperText: t('breedCodeHelp') },
        { key: 'arrivalDate', label: t('arrivalDate'), type: 'date', required: true, half: true },
        { key: 'expectedCatchDate', label: t('expectedCatch'), type: 'date', half: true },
        { key: 'femaleCount', label: t('femaleCount'), type: 'number', required: true, half: true },
        { key: 'maleCount', label: t('maleCount'), type: 'number', required: true, half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({
        houseId: v.houseId ?? '', breedCode: v.breedCode ?? '', arrivalDate: v.arrivalDate ?? today(), expectedCatchDate: opt(v.expectedCatchDate),
        femaleCount: num(v.femaleCount) ?? 0, maleCount: num(v.maleCount) ?? 0,
      }, { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}
