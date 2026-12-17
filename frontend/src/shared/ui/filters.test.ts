import { describe, expect, it } from 'vitest';
import { applyFilters, optionsFrom, type FilterDef } from './filters';

interface Site { id: string; name: string; county?: string; capacity?: number; active: boolean; since?: string }

const sites: Site[] = [
  { id: '1', name: 'Ferma Iași Nord', county: 'Iași', capacity: 40000, active: true, since: '2026-01-10' },
  { id: '2', name: 'Ferma Bacău', county: 'Bacău', capacity: 15000, active: false, since: '2026-03-01' },
  { id: '3', name: 'Ferma Vaslui', county: 'Vaslui', active: true },
];

const defs: FilterDef<Site>[] = [
  { key: 'q', type: 'search', fields: (s) => [s.name, s.county] },
  { key: 'county', type: 'select', label: 'County', options: [], value: (s) => s.county },
  { key: 'active', type: 'select', label: 'Status', options: [], value: (s) => String(s.active) },
  { key: 'capacity', type: 'range', label: 'Capacity', value: (s) => s.capacity },
  { key: 'since', type: 'dateRange', label: 'Since', value: (s) => s.since },
];
const ids = (values: Parameters<typeof applyFilters<Site>>[2]) => applyFilters(sites, defs, values).map((s) => s.id);

describe('list filters', () => {
  it('keeps everything when no filter is set', () => {
    expect(ids({})).toEqual(['1', '2', '3']);
    expect(ids({ q: '', capacity: { min: '', max: '' } })).toEqual(['1', '2', '3']);
  });

  it('searches case- and diacritic-insensitively', () => {
    expect(ids({ q: 'iasi' })).toEqual(['1']);
    expect(ids({ q: 'BACĂU' })).toEqual(['2']);
  });

  it('filters by county, status, capacity range and date range', () => {
    expect(ids({ county: 'Vaslui' })).toEqual(['3']);
    expect(ids({ active: 'true' })).toEqual(['1', '3']);
    expect(ids({ capacity: { min: '20000' } })).toEqual(['1']);
    expect(ids({ capacity: { max: '20000' } })).toEqual(['2']);
    expect(ids({ since: { min: '2026-02-01' } })).toEqual(['2']);
    expect(ids({ active: 'true', capacity: { min: '1' } })).toEqual(['1']);
  });

  it('builds sorted distinct options', () => {
    expect(optionsFrom(sites, (s) => s.county).map((o) => o.value)).toEqual(['Bacău', 'Iași', 'Vaslui']);
  });
});
