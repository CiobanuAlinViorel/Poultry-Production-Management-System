import { Add, ArrowBack } from '@mui/icons-material';
import { Button } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import { useCloseFlock, useFlocks, usePfHouses, usePfSheets, useRecordPfSheet } from '../../shared/api/hooks';
import type { PfDailySheet } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, EntityFormDialog, FilterBar, PageHeader, QueryState, StatTiles, StatusChip, formatDate, formatNumber, num, today, useListFilters, type Column } from '../../shared/ui';

const settable = (s: PfDailySheet) => Math.max(0, s.eggsTotal - s.eggsCracked - s.eggsDirty - s.eggsSmall);

/** One parent flock: production KPIs and its daily production sheets. */
export function FlockPage() {
  const { t } = useTranslation('parentFlock');
  const { t: tc } = useTranslation();
  const { siteId = '', flockId = '' } = useParams();
  const navigate = useNavigate();
  const { canAt } = useAccess();
  const canSheets = canAt('parent-flock:daily-sheet:read', 'BREEDER_SITE', siteId);
  const flocks = useFlocks(siteId, canAt('parent-flock:flock:read', 'BREEDER_SITE', siteId));
  const houses = usePfHouses(siteId, canAt('parent-flock:house:read', 'BREEDER_SITE', siteId));
  const sheets = usePfSheets(flockId, canSheets);
  const close = useCloseFlock(siteId);
  const [recording, setRecording] = useState(false);
  const flock = flocks.data?.find((f) => f.id === flockId);
  const house = houses.data?.find((h) => h.id === flock?.houseId);
  const list = sheets.data ?? [];
  const mortality = list.reduce((sum, s) => sum + s.mortality, 0);
  const eggs = list.reduce((sum, s) => sum + s.eggsTotal, 0);
  const live = flock ? Math.max(0, flock.femaleCount + flock.maleCount - mortality) : 0;
  const latest = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
  const layingRate = latest && flock?.femaleCount ? ((latest.eggsTotal / flock.femaleCount) * 100).toFixed(1) : null;
  const active = flock?.status === 'ACTIVE';
  const filters = useListFilters(list, [
    { key: 'date', type: 'dateRange', label: t('date'), value: (s) => s.date },
    { key: 'mortality', type: 'range', label: t('mortality'), value: (s) => s.mortality },
  ]);
  const columns: Column<PfDailySheet>[] = [
    { key: 'date', label: t('date'), render: (s) => formatDate(s.date) },
    { key: 'eggs', label: t('eggsTotal'), align: 'right', render: (s) => formatNumber(s.eggsTotal) },
    { key: 'settable', label: t('eggsSettable'), align: 'right', render: (s) => formatNumber(settable(s)) },
    { key: 'cracked', label: t('eggsCracked'), align: 'right', render: (s) => s.eggsCracked },
    { key: 'dirty', label: t('eggsDirty'), align: 'right', render: (s) => s.eggsDirty },
    { key: 'small', label: t('eggsSmall'), align: 'right', render: (s) => s.eggsSmall },
    { key: 'feed', label: t('feedKg'), align: 'right', render: (s) => formatNumber(s.feedKg) },
    { key: 'water', label: t('waterLiters'), align: 'right', render: (s) => formatNumber(s.waterLiters) },
    { key: 'mortality', label: t('mortality'), align: 'right', render: (s) => s.mortality },
  ];

  return (
    <>
      <PageHeader title={flock ? `${t('flock')} · ${house ? `${house.code} — ${house.name}` : flock.houseId}` : t('flock')}
        subtitle={flock ? `${flock.breedCode} · ${formatDate(flock.arrivalDate)}` : undefined}
        actions={<>
          <Button startIcon={<ArrowBack />} onClick={() => navigate(`/parent-flock/${siteId}?tab=flocks`)}>{tc('back')}</Button>
          {active && canAt('parent-flock:flock:write', 'BREEDER_SITE', siteId) && <Button color="warning" variant="outlined" onClick={() => close.mutate(flockId)}>{t('closeFlock')}</Button>}
          {active && canAt('parent-flock:daily-sheet:write', 'BREEDER_SITE', siteId) && <Button variant="contained" startIcon={<Add />} onClick={() => setRecording(true)}>{t('new.sheet')}</Button>}
        </>} />
      <QueryState isLoading={flocks.isLoading} isError={flocks.isError} isEmpty={!flock} emptyMessage={t('noFlocks')}>
        {flock && (
          <StatTiles items={[
            { label: t('status'), value: <StatusChip value={flock.status} label={t(`flockStatus.${flock.status}`)} /> },
            { label: t('femaleCount'), value: formatNumber(flock.femaleCount) },
            { label: t('maleCount'), value: formatNumber(flock.maleCount) },
            ...(canSheets ? [
              { label: t('mortality'), value: formatNumber(mortality), hint: flock.femaleCount + flock.maleCount ? `${((mortality / (flock.femaleCount + flock.maleCount)) * 100).toFixed(2)}%` : undefined },
              { label: t('stats.liveBirds'), value: formatNumber(live) },
              { label: t('layingRate'), value: layingRate ? `${layingRate}%` : '—', hint: t('eggsTotalHint', { eggs: eggs.toLocaleString() }) },
            ] : []),
          ]} />
        )}
        {canSheets && (
          <>
            <FilterBar filters={filters} />
            <QueryState isLoading={sheets.isLoading} isError={sheets.isError}>
              <DataTable rows={filters.items} columns={columns} rowKey={(s) => s.id} empty={list.length ? t('noMatches') : t('noSheets')} />
            </QueryState>
          </>
        )}
      </QueryState>
      {recording && <SheetDialog flockId={flockId} onClose={() => setRecording(false)} />}
    </>
  );
}

function SheetDialog({ flockId, onClose }: { flockId: string; onClose: () => void }) {
  const { t } = useTranslation('parentFlock');
  const record = useRecordPfSheet(flockId);
  const zero = { eggsTotal: '0', eggsCracked: '0', eggsDirty: '0', eggsSmall: '0', eggsDoubleYolk: '0', mortality: '0' };
  return (
    <EntityFormDialog title={t('new.sheet')} onClose={onClose} submitting={record.isPending} initial={{ date: today(), ...zero }}
      fields={[
        { key: 'date', label: t('date'), type: 'date', required: true, half: true },
        { key: 'mortality', label: t('mortality'), type: 'number', required: true, half: true },
        { key: 'eggsTotal', label: t('eggsTotal'), type: 'number', required: true, half: true },
        { key: 'eggsCracked', label: t('eggsCracked'), type: 'number', required: true, half: true },
        { key: 'eggsDirty', label: t('eggsDirty'), type: 'number', required: true, half: true },
        { key: 'eggsSmall', label: t('eggsSmall'), type: 'number', required: true, half: true },
        { key: 'eggsDoubleYolk', label: t('eggsDoubleYolk'), type: 'number', required: true, half: true },
        { key: 'feedKg', label: t('feedKg'), type: 'number', half: true },
        { key: 'waterLiters', label: t('waterLiters'), type: 'number', half: true },
      ]}
      onSubmit={(v, fail) => record.mutate({
        date: v.date ?? today(), mortality: num(v.mortality) ?? 0, eggsTotal: num(v.eggsTotal) ?? 0, eggsCracked: num(v.eggsCracked) ?? 0,
        eggsDirty: num(v.eggsDirty) ?? 0, eggsSmall: num(v.eggsSmall) ?? 0, eggsDoubleYolk: num(v.eggsDoubleYolk) ?? 0,
        feedKg: num(v.feedKg), waterLiters: num(v.waterLiters),
      }, { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}
