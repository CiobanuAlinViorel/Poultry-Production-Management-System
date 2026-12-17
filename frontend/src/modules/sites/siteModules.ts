import type { TFunction } from 'i18next';
import type { SiteModule } from '../../shared/api/hooks';
import type { BreederSite, Farm, Hatchery, ScopeType, Slaughterhouse } from '../../shared/api/types';

export type AnySite = Farm | BreederSite | Hatchery | Slaughterhouse;
export interface SiteStat { label: string; value: string }

export interface SiteModuleConfig {
  scopeType: ScopeType;
  readPerm: string;
  writePerm: string;
  basePath: string;
  /** Capacity used by the capacity filter and shown on cards. */
  capacity: (site: AnySite) => number | null | undefined;
  /** Site field edited in the form besides code/name/address/county. */
  extraField?: { key: 'capacityHouses' | 'weeklySetCapacity' | 'dailyCapacityBirds'; required: boolean };
  nameRequired: boolean;
  stats: (site: AnySite, t: TFunction) => SiteStat[];
}

const n = (v?: number | null) => (v == null ? '—' : v.toLocaleString());
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—');

export const SITE_MODULES: Record<SiteModule, SiteModuleConfig> = {
  farm: {
    scopeType: 'FARM', readPerm: 'farm:site:read', writePerm: 'farm:site:write', basePath: '/farm', nameRequired: true,
    capacity: (s) => (s as Farm).totalCapacity,
    stats: (s, t) => {
      const f = s as Farm;
      return [
        { label: t('stats.houses'), value: n(f.houseCount) },
        { label: t('stats.activeLots'), value: n(f.activeLots) },
        { label: t('stats.liveBirds'), value: `${n(f.liveBirds)} (${pct(f.liveBirds, f.totalCapacity)})` },
        { label: t('stats.area'), value: `${n(Number(f.totalAreaM2))} m²` },
      ];
    },
  },
  'parent-flock': {
    scopeType: 'BREEDER_SITE', readPerm: 'parent-flock:site:read', writePerm: 'parent-flock:site:write', basePath: '/parent-flock', nameRequired: true,
    capacity: (s) => (s as BreederSite).totalCapacity,
    extraField: { key: 'capacityHouses', required: true },
    stats: (s, t) => {
      const b = s as BreederSite;
      return [
        { label: t('stats.houses'), value: `${n(b.houseCount)} / ${n(b.capacityHouses)}` },
        { label: t('stats.activeFlocks'), value: n(b.activeFlocks) },
        { label: t('stats.liveBirds'), value: `${n(b.liveBirds)} (${pct(b.liveBirds, b.totalCapacity)})` },
        { label: t('stats.eggs7Days'), value: n(b.eggsLast7Days) },
      ];
    },
  },
  hatchery: {
    scopeType: 'HATCHERY', readPerm: 'hatchery:site:read', writePerm: 'hatchery:site:write', basePath: '/hatchery', nameRequired: false,
    capacity: (s) => (s as Hatchery).weeklySetCapacity,
    extraField: { key: 'weeklySetCapacity', required: false },
    stats: (s, t) => {
      const h = s as Hatchery;
      return [
        { label: t('stats.incubators'), value: n(h.incubatorCount) },
        { label: t('stats.eggsInStore'), value: n(h.eggsInStore) },
        { label: t('stats.eggsInIncubation'), value: `${n(h.eggsInIncubation)} (${pct(h.eggsInIncubation, h.totalEggCapacity)})` },
        { label: t('stats.chicksAvailable'), value: n(h.chicksAvailable) },
      ];
    },
  },
  slaughterhouse: {
    scopeType: 'SLAUGHTERHOUSE', readPerm: 'slaughterhouse:site:read', writePerm: 'slaughterhouse:site:write', basePath: '/slaughterhouse', nameRequired: false,
    capacity: (s) => (s as Slaughterhouse).dailyCapacityBirds,
    extraField: { key: 'dailyCapacityBirds', required: false },
    stats: (s, t) => {
      const sl = s as Slaughterhouse;
      return [
        { label: t('stats.lines'), value: n(sl.lineCount) },
        { label: t('stats.lineSpeed'), value: `${n(sl.lineSpeedBph)} /h` },
        { label: t('stats.openSessions'), value: n(sl.openSessions) },
        { label: t('stats.birdsPlanned'), value: `${n(sl.birdsPlannedOpen)} (${pct(sl.birdsPlannedOpen, sl.dailyCapacityBirds ?? 0)})` },
      ];
    },
  },
};

export const siteTitle = (s?: AnySite | null) => (s ? (s.name || s.code) : '');
export const siteSubtitle = (s?: AnySite | null) => (s ? [s.code, s.county, s.address].filter(Boolean).join(' · ') : undefined);
