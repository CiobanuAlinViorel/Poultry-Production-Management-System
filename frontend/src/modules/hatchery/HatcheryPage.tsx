import { Add } from '@mui/icons-material';
import { Button, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import {
  useChickBatches, useCreateChickBatch, useCreateIncubationBatch, useCreateIncubator, useHaEggBatches, useIncubationBatches, useIncubators,
  useReceiveEggBatch, useSite,
} from '../../shared/api/hooks';
import type { ChickBatch, HaEggBatch, IncubationBatch, Incubator, IncubatorType } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, EntityFormDialog, FilterBar, QueryState, StatTiles, StatusChip, formatDate, formatNumber, num, opt, toInstant, today, useListFilters, type Column } from '../../shared/ui';
import { SiteHeader } from '../sites/SiteHeader';
import { useSiteTabs } from '../sites/useSiteTabs';

type TabKey = 'incubators' | 'eggs' | 'incubations' | 'chicks';
const READ: Record<TabKey, string> = {
  incubators: 'hatchery:incubator:read', eggs: 'hatchery:egg-batch:read', incubations: 'hatchery:incubation-batch:read', chicks: 'hatchery:chick-batch:read',
};
const WRITE: Record<TabKey, string> = {
  incubators: 'hatchery:incubator:write', eggs: 'hatchery:egg-batch:write', incubations: 'hatchery:incubation-batch:write', chicks: 'hatchery:chick-batch:write',
};
const TYPES: IncubatorType[] = ['SETTER', 'HATCHER', 'COMBI'];
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);
const plusDays = (date: string, days: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); };

/** Hatchery workspace: situation (incubators, eggs in store / in incubation, chicks) and its batches. */
export function HatcheryPage() {
  const { t } = useTranslation('hatchery');
  const { siteId = '' } = useParams();
  const { current: tab, readable, select } = useSiteTabs(READ, 'HATCHERY', siteId);
  const { canAt } = useAccess();
  const site = useSite('hatchery', siteId);
  const incubators = useIncubators(siteId, readable('incubators'));
  const eggs = useHaEggBatches(siteId, readable('eggs'));
  const incubations = useIncubationBatches(siteId, readable('incubations'));
  const chicks = useChickBatches(siteId, readable('chicks'));
  const [dialog, setDialog] = useState<TabKey | null>(null);
  const h = site.data;
  const incubatorCode = (id?: string | null) => incubators.data?.find((i) => i.id === id)?.code ?? '—';

  return (
    <>
      <SiteHeader module="hatchery" site={h} actions={tab && canAt(WRITE[tab], 'HATCHERY', siteId) && (
        <Button variant="contained" startIcon={<Add />} onClick={() => setDialog(tab)}>{t(`new.${tab}`)}</Button>
      )} />
      <QueryState isLoading={site.isLoading} isError={site.isError}>
        {h && (
          <StatTiles items={[
            { label: t('stats.weeklySetCapacity'), value: formatNumber(h.weeklySetCapacity) },
            { label: t('stats.incubators'), value: formatNumber(h.incubatorCount), hint: t('stats.eggCapacity', { eggs: h.totalEggCapacity.toLocaleString() }) },
            { label: t('stats.eggsInStore'), value: formatNumber(h.eggsInStore) },
            { label: t('stats.activeIncubations'), value: formatNumber(h.activeIncubations) },
            { label: t('stats.eggsInIncubation'), value: formatNumber(h.eggsInIncubation), progress: pct(h.eggsInIncubation, h.totalEggCapacity), hint: t('stats.usage', { pct: pct(h.eggsInIncubation, h.totalEggCapacity) }) },
            { label: t('stats.chicksAvailable'), value: formatNumber(h.chicksAvailable) },
          ]} />
        )}
        {tab && (
          <Tabs value={tab} onChange={(_, v: TabKey) => select(v)} sx={{ mb: 2 }} variant="scrollable" allowScrollButtonsMobile>
            {readable('incubators') && <Tab value="incubators" label={`${t('incubators')} (${incubators.data?.length ?? 0})`} />}
            {readable('eggs') && <Tab value="eggs" label={`${t('eggBatches')} (${eggs.data?.length ?? 0})`} />}
            {readable('incubations') && <Tab value="incubations" label={`${t('incubations')} (${incubations.data?.length ?? 0})`} />}
            {readable('chicks') && <Tab value="chicks" label={`${t('chickBatches')} (${chicks.data?.length ?? 0})`} />}
          </Tabs>
        )}
        {tab === 'incubators' && <QueryState isLoading={incubators.isLoading} isError={incubators.isError}><IncubatorsTab rows={incubators.data ?? []} /></QueryState>}
        {tab === 'eggs' && <QueryState isLoading={eggs.isLoading} isError={eggs.isError}><EggsTab rows={eggs.data ?? []} /></QueryState>}
        {tab === 'incubations' && <QueryState isLoading={incubations.isLoading} isError={incubations.isError}><IncubationsTab rows={incubations.data ?? []} incubatorCode={incubatorCode} /></QueryState>}
        {tab === 'chicks' && <QueryState isLoading={chicks.isLoading} isError={chicks.isError}><ChicksTab rows={chicks.data ?? []} /></QueryState>}
      </QueryState>
      {dialog === 'incubators' && <IncubatorDialog siteId={siteId} onClose={() => setDialog(null)} />}
      {dialog === 'eggs' && <EggDialog siteId={siteId} onClose={() => setDialog(null)} />}
      {dialog === 'incubations' && <IncubationDialog siteId={siteId} setters={(incubators.data ?? []).filter((i) => i.type !== 'HATCHER')} onClose={() => setDialog(null)} />}
      {dialog === 'chicks' && <ChickDialog siteId={siteId} onClose={() => setDialog(null)} />}
    </>
  );
}

function IncubatorsTab({ rows }: { rows: Incubator[] }) {
  const { t } = useTranslation('hatchery');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (i) => [i.code, i.manufacturer, i.model] },
    { key: 'type', type: 'select', label: t('type'), options: TYPES.map((x) => ({ value: x, label: t(`incubatorType.${x}`) })), value: (i) => i.type },
    { key: 'status', type: 'select', label: t('status'), options: ['AVAILABLE', 'IN_USE', 'CLEANING', 'MAINTENANCE', 'OUT_OF_SERVICE'].map((s) => ({ value: s, label: t(`incubatorStatus.${s}`) })), value: (i) => i.status },
    { key: 'capacity', type: 'range', label: t('capacityEggs'), value: (i) => i.capacityEggs },
  ]);
  const columns: Column<Incubator>[] = [
    { key: 'code', label: t('code'), render: (i) => i.code },
    { key: 'type', label: t('type'), render: (i) => (i.type ? t(`incubatorType.${i.type}`) : '—') },
    { key: 'model', label: t('model'), render: (i) => [i.manufacturer, i.model].filter(Boolean).join(' ') || '—' },
    { key: 'capacity', label: t('capacityEggs'), align: 'right', render: (i) => formatNumber(i.capacityEggs) },
    { key: 'status', label: t('status'), render: (i) => <StatusChip value={i.status} label={t(`incubatorStatus.${i.status}`, { defaultValue: i.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(i) => i.id} empty={rows.length ? t('noMatches') : t('noIncubators')} /></>;
}

function EggsTab({ rows }: { rows: HaEggBatch[] }) {
  const { t } = useTranslation('hatchery');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (b) => [b.batchCode, b.breedCode] },
    { key: 'status', type: 'select', label: t('status'), options: ['IN_STORE', 'PARTIALLY_SET', 'FULLY_SET', 'DISCARDED'].map((s) => ({ value: s, label: t(`eggStatus.${s}`) })), value: (b) => b.status },
    { key: 'qty', type: 'range', label: t('qtyAvailable'), value: (b) => b.qtyAvailable },
    { key: 'collected', type: 'dateRange', label: t('collectionDate'), value: (b) => b.collectionDate },
  ]);
  const columns: Column<HaEggBatch>[] = [
    { key: 'code', label: t('batchCode'), render: (b) => b.batchCode },
    { key: 'breed', label: t('breed'), render: (b) => b.breedCode ?? '—' },
    { key: 'collected', label: t('collectionDate'), render: (b) => formatDate(b.collectionDate) },
    { key: 'accepted', label: t('qtyAccepted'), align: 'right', render: (b) => formatNumber(b.qtyAccepted) },
    { key: 'available', label: t('qtyAvailable'), align: 'right', render: (b) => formatNumber(b.qtyAvailable) },
    { key: 'status', label: t('status'), render: (b) => <StatusChip value={b.status} label={t(`eggStatus.${b.status}`, { defaultValue: b.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(b) => b.id} empty={rows.length ? t('noMatches') : t('noEggBatches')} /></>;
}

function IncubationsTab({ rows, incubatorCode }: { rows: IncubationBatch[]; incubatorCode: (id?: string | null) => string }) {
  const { t } = useTranslation('hatchery');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (b) => [b.batchCode, incubatorCode(b.setterId)] },
    { key: 'status', type: 'select', label: t('status'), options: ['SET', 'CANDLED', 'TRANSFERRED', 'HATCHED', 'CLOSED', 'ABORTED'].map((s) => ({ value: s, label: t(`incubationStatus.${s}`) })), value: (b) => b.status },
    { key: 'set', type: 'dateRange', label: t('setAt'), value: (b) => b.setAt },
  ]);
  const columns: Column<IncubationBatch>[] = [
    { key: 'code', label: t('batchCode'), render: (b) => b.batchCode },
    { key: 'setter', label: t('setter'), render: (b) => incubatorCode(b.setterId) },
    { key: 'set', label: t('setAt'), render: (b) => formatDate(b.setAt) },
    { key: 'hatch', label: t('expectedHatch'), render: (b) => formatDate(b.expectedHatchDate) },
    { key: 'qty', label: t('qtySet'), align: 'right', render: (b) => formatNumber(b.qtySet) },
    { key: 'status', label: t('status'), render: (b) => <StatusChip value={b.status} label={t(`incubationStatus.${b.status}`, { defaultValue: b.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(b) => b.id} empty={rows.length ? t('noMatches') : t('noIncubations')} /></>;
}

function ChicksTab({ rows }: { rows: ChickBatch[] }) {
  const { t } = useTranslation('hatchery');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (b) => [b.batchCode] },
    { key: 'grade', type: 'select', label: t('grade'), options: ['A', 'B', 'C'].map((g) => ({ value: g, label: g })), value: (b) => b.grade },
    { key: 'status', type: 'select', label: t('status'), options: ['AVAILABLE', 'RESERVED', 'DISPATCHED', 'CULLED'].map((s) => ({ value: s, label: t(`chickStatus.${s}`) })), value: (b) => b.status },
    { key: 'hatched', type: 'dateRange', label: t('hatchDate'), value: (b) => b.hatchDate },
  ]);
  const columns: Column<ChickBatch>[] = [
    { key: 'code', label: t('batchCode'), render: (b) => b.batchCode },
    { key: 'hatched', label: t('hatchDate'), render: (b) => formatDate(b.hatchDate) },
    { key: 'grade', label: t('grade'), render: (b) => b.grade ?? '—' },
    { key: 'qty', label: t('qtyAvailable'), align: 'right', render: (b) => formatNumber(b.qtyAvailable) },
    { key: 'status', label: t('status'), render: (b) => <StatusChip value={b.status} label={t(`chickStatus.${b.status}`, { defaultValue: b.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(b) => b.id} empty={rows.length ? t('noMatches') : t('noChickBatches')} /></>;
}

function IncubatorDialog({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const { t } = useTranslation('hatchery');
  const create = useCreateIncubator(siteId);
  return (
    <EntityFormDialog title={t('new.incubators')} onClose={onClose} submitting={create.isPending} initial={{ type: 'SETTER' }}
      fields={[
        { key: 'code', label: t('code'), required: true, half: true },
        { key: 'type', label: t('type'), type: 'select', required: true, half: true, options: TYPES.map((x) => ({ value: x, label: t(`incubatorType.${x}`) })) },
        { key: 'manufacturer', label: t('manufacturer'), half: true },
        { key: 'model', label: t('model'), half: true },
        { key: 'capacityEggs', label: t('capacityEggs'), type: 'number', required: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ code: v.code ?? '', type: (v.type ?? 'SETTER') as IncubatorType, manufacturer: opt(v.manufacturer), model: opt(v.model), capacityEggs: num(v.capacityEggs) },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function EggDialog({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const { t } = useTranslation('hatchery');
  const create = useReceiveEggBatch(siteId);
  return (
    <EntityFormDialog title={t('new.eggs')} onClose={onClose} submitting={create.isPending} initial={{ collectionDate: today() }} intro={t('eggReceptionHelp')}
      fields={[
        { key: 'batchCode', label: t('batchCode'), required: true, half: true },
        { key: 'breedCode', label: t('breed'), half: true },
        { key: 'collectionDate', label: t('collectionDate'), type: 'date', required: true, half: true },
        { key: 'qtyAccepted', label: t('qtyAccepted'), type: 'number', required: true, half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ hatcheryId: siteId, batchCode: v.batchCode ?? '', breedCode: opt(v.breedCode), collectionDate: toInstant(v.collectionDate), qtyAccepted: num(v.qtyAccepted) ?? 0 },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function IncubationDialog({ siteId, setters, onClose }: { siteId: string; setters: Incubator[]; onClose: () => void }) {
  const { t } = useTranslation('hatchery');
  const create = useCreateIncubationBatch(siteId);
  const set = today();
  return (
    <EntityFormDialog title={t('new.incubations')} onClose={onClose} submitting={create.isPending} initial={{ setAt: set, expectedHatchDate: plusDays(set, 21) }} intro={t('incubationHelp')}
      fields={[
        { key: 'batchCode', label: t('batchCode'), required: true, half: true },
        { key: 'setterId', label: t('setter'), type: 'select', half: true, options: setters.map((s) => ({ value: s.id, label: `${s.code}${s.capacityEggs ? ` (${s.capacityEggs.toLocaleString()})` : ''}` })) },
        { key: 'setAt', label: t('setAt'), type: 'date', required: true, half: true },
        { key: 'expectedHatchDate', label: t('expectedHatch'), type: 'date', half: true },
        { key: 'qtySet', label: t('qtySet'), type: 'number', required: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ hatcheryId: siteId, batchCode: v.batchCode ?? '', setterId: opt(v.setterId), setAt: toInstant(v.setAt), expectedHatchDate: toInstant(v.expectedHatchDate), qtySet: num(v.qtySet) ?? 0 },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function ChickDialog({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const { t } = useTranslation('hatchery');
  const create = useCreateChickBatch(siteId);
  return (
    <EntityFormDialog title={t('new.chicks')} onClose={onClose} submitting={create.isPending} initial={{ hatchDate: today(), grade: 'A' }}
      fields={[
        { key: 'batchCode', label: t('batchCode'), required: true, half: true },
        { key: 'hatchDate', label: t('hatchDate'), type: 'date', required: true, half: true },
        { key: 'grade', label: t('grade'), type: 'select', half: true, options: ['A', 'B', 'C'].map((g) => ({ value: g, label: g })) },
        { key: 'qtyAvailable', label: t('qtyAvailable'), type: 'number', required: true, half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ hatcheryId: siteId, batchCode: v.batchCode ?? '', hatchDate: toInstant(v.hatchDate), grade: opt(v.grade), qtyAvailable: num(v.qtyAvailable) ?? 0 },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}
