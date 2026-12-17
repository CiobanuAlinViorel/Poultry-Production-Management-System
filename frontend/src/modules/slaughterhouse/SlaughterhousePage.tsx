import { Add, PointOfSale } from '@mui/icons-material';
import { Button, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate, useParams } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import { useCreateLine, useCreateSession, useLines, useSessions, useSite } from '../../shared/api/hooks';
import type { Line, SlaughterSession } from '../../shared/api/types';
import { AreaPerms } from '../../shared/auth/access';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, EntityFormDialog, FilterBar, QueryState, StatTiles, StatusChip, formatDate, formatNumber, num, opt, toInstant, useListFilters, type Column } from '../../shared/ui';
import { SiteHeader } from '../sites/SiteHeader';
import { useSiteTabs } from '../sites/useSiteTabs';

type TabKey = 'lines' | 'sessions';
const READ: Record<TabKey, string> = { lines: 'slaughterhouse:line:read', sessions: 'slaughterhouse:session:read' };
const WRITE: Record<TabKey, string> = { lines: 'slaughterhouse:line:write', sessions: 'slaughterhouse:session:write' };
export const SESSION_STATUSES = ['PLANNED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
const pct = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** Slaughterhouse workspace: daily capacity vs. planned sessions, lines and slaughter sessions. */
export function SlaughterhousePage() {
  const { t } = useTranslation('slaughterhouse');
  const { siteId = '' } = useParams();
  const navigate = useNavigate();
  const { current: tab, readable, select } = useSiteTabs(READ, 'SLAUGHTERHOUSE', siteId);
  const { can, canAt } = useAccess();
  const site = useSite('slaughterhouse', siteId);
  const lines = useLines(siteId, readable('lines'));
  const sessions = useSessions(siteId, readable('sessions'));
  const [dialog, setDialog] = useState<TabKey | null>(null);
  const s = site.data;
  const lineCode = (id?: string | null) => lines.data?.find((l) => l.id === id)?.code ?? '—';
  const capacity = s?.dailyCapacityBirds ?? 0;

  return (
    <>
      <SiteHeader module="slaughterhouse" site={s} actions={<>
        {can(AreaPerms.sales) && <Button startIcon={<PointOfSale />} onClick={() => navigate('/sales')}>{t('sales')}</Button>}
        {tab && canAt(WRITE[tab], 'SLAUGHTERHOUSE', siteId) && <Button variant="contained" startIcon={<Add />} onClick={() => setDialog(tab)}>{t(`new.${tab}`)}</Button>}
      </>} />
      <QueryState isLoading={site.isLoading} isError={site.isError}>
        {s && (
          <StatTiles items={[
            { label: t('stats.dailyCapacity'), value: formatNumber(s.dailyCapacityBirds) },
            { label: t('stats.lines'), value: formatNumber(s.lineCount) },
            { label: t('stats.lineSpeed'), value: `${formatNumber(s.lineSpeedBph)} /h` },
            { label: t('stats.openSessions'), value: formatNumber(s.openSessions) },
            {
              label: t('stats.birdsPlanned'), value: formatNumber(s.birdsPlannedOpen), progress: pct(s.birdsPlannedOpen, capacity),
              hint: s.lineSpeedBph ? t('stats.hoursAtLineSpeed', { hours: (s.birdsPlannedOpen / s.lineSpeedBph).toFixed(1) }) : undefined,
            },
          ]} />
        )}
        {tab && (
          <Tabs value={tab} onChange={(_, v: TabKey) => select(v)} sx={{ mb: 2 }}>
            {readable('lines') && <Tab value="lines" label={`${t('lines')} (${lines.data?.length ?? 0})`} />}
            {readable('sessions') && <Tab value="sessions" label={`${t('sessions')} (${sessions.data?.length ?? 0})`} />}
          </Tabs>
        )}
        {tab === 'lines' && <QueryState isLoading={lines.isLoading} isError={lines.isError}><LinesTab rows={lines.data ?? []} /></QueryState>}
        {tab === 'sessions' && <QueryState isLoading={sessions.isLoading} isError={sessions.isError}><SessionsTab rows={sessions.data ?? []} lines={lines.data ?? []} lineCode={lineCode} /></QueryState>}
      </QueryState>
      {dialog === 'lines' && <LineDialog siteId={siteId} onClose={() => setDialog(null)} />}
      {dialog === 'sessions' && <SessionDialog siteId={siteId} lines={(lines.data ?? []).filter((l) => l.active)} capacity={s?.dailyCapacityBirds} onClose={() => setDialog(null)} />}
    </>
  );
}

function LinesTab({ rows }: { rows: Line[] }) {
  const { t } = useTranslation('slaughterhouse');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (l) => [l.code, l.name] },
    { key: 'active', type: 'select', label: t('status'), options: [{ value: 'true', label: t('active') }, { value: 'false', label: t('inactive') }], value: (l) => String(l.active) },
    { key: 'speed', type: 'range', label: t('speedBph'), value: (l) => l.speedBph },
  ]);
  const columns: Column<Line>[] = [
    { key: 'code', label: t('code'), render: (l) => l.code },
    { key: 'name', label: t('name'), render: (l) => l.name ?? '—' },
    { key: 'speed', label: t('speedBph'), align: 'right', render: (l) => formatNumber(l.speedBph) },
    { key: 'status', label: t('status'), render: (l) => <StatusChip value={l.active} label={l.active ? t('active') : t('inactive')} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(l) => l.id} empty={rows.length ? t('noMatches') : t('noLines')} /></>;
}

function SessionsTab({ rows, lines, lineCode }: { rows: SlaughterSession[]; lines: Line[]; lineCode: (id?: string | null) => string }) {
  const { t } = useTranslation('slaughterhouse');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (s) => [s.sessionCode, lineCode(s.lineId)] },
    { key: 'status', type: 'select', label: t('status'), options: SESSION_STATUSES.map((s) => ({ value: s, label: t(`sessionStatus.${s}`) })), value: (s) => s.status },
    { key: 'line', type: 'select', label: t('line'), options: lines.map((l) => ({ value: l.id, label: l.code })), value: (s) => s.lineId },
    { key: 'birds', type: 'range', label: t('birdsPlanned'), value: (s) => s.birdsPlanned },
    { key: 'start', type: 'dateRange', label: t('startedAt'), value: (s) => s.startedAt },
  ]);
  const columns: Column<SlaughterSession>[] = [
    { key: 'code', label: t('sessionCode'), render: (s) => s.sessionCode },
    { key: 'line', label: t('line'), render: (s) => lineCode(s.lineId) },
    { key: 'start', label: t('startedAt'), render: (s) => formatDate(s.startedAt, true) },
    { key: 'end', label: t('endedAt'), render: (s) => formatDate(s.endedAt, true) },
    { key: 'planned', label: t('birdsPlanned'), align: 'right', render: (s) => formatNumber(s.birdsPlanned) },
    { key: 'processed', label: t('birdsProcessed'), align: 'right', render: (s) => formatNumber(s.birdsProcessed) },
    { key: 'status', label: t('status'), render: (s) => <StatusChip value={s.status} label={t(`sessionStatus.${s.status}`, { defaultValue: s.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(s) => s.id} empty={rows.length ? t('noMatches') : t('noSessions')} /></>;
}

function LineDialog({ siteId, onClose }: { siteId: string; onClose: () => void }) {
  const { t } = useTranslation('slaughterhouse');
  const create = useCreateLine(siteId);
  return (
    <EntityFormDialog title={t('new.lines')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'code', label: t('code'), required: true, half: true },
        { key: 'name', label: t('name'), half: true },
        { key: 'speedBph', label: t('speedBph'), type: 'number', helperText: t('speedHelp') },
      ]}
      onSubmit={(v, fail) => create.mutate({ code: v.code ?? '', name: opt(v.name), speedBph: num(v.speedBph) },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function SessionDialog({ siteId, lines, capacity, onClose }: { siteId: string; lines: Line[]; capacity?: number | null; onClose: () => void }) {
  const { t } = useTranslation('slaughterhouse');
  const create = useCreateSession(siteId);
  return (
    <EntityFormDialog title={t('new.sessions')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'sessionCode', label: t('sessionCode'), required: true, half: true },
        { key: 'lineId', label: t('line'), type: 'select', half: true, options: lines.map((l) => ({ value: l.id, label: `${l.code}${l.speedBph ? ` (${l.speedBph.toLocaleString()}/h)` : ''}` })) },
        { key: 'startedAt', label: t('startedAt'), type: 'datetime-local', half: true },
        { key: 'expectedEndAt', label: t('expectedEnd'), type: 'datetime-local', half: true },
        { key: 'birdsPlanned', label: t('birdsPlanned'), type: 'number', helperText: capacity ? t('capacityHint', { capacity: capacity.toLocaleString() }) : undefined },
      ]}
      onSubmit={(v, fail) => create.mutate({
        slaughterhouseId: siteId, sessionCode: v.sessionCode ?? '', lineId: opt(v.lineId), startedAt: toInstant(v.startedAt),
        expectedEndAt: toInstant(v.expectedEndAt), birdsPlanned: num(v.birdsPlanned),
      }, { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}
