import type { TFunction } from 'i18next';
import type { Permission, Role } from '../../shared/api/types';

/** Sections of the permission catalogue, in display order (first segment of `module:resource:action`). */
export const PERMISSION_MODULES = ['admin', 'parent-flock', 'hatchery', 'farm', 'slaughterhouse', 'reporting'] as const;
/** Actions offered when creating a custom permission; `read` is what MANAGER receives automatically. */
export const STANDARD_ACTIONS = ['read', 'write', 'close', 'approve', 'delete', 'export'] as const;
/** Role modules (Role.module) used to group roles. */
export const ROLE_MODULES = ['SYSTEM', 'PARENT_FLOCK', 'HATCHERY', 'FARM', 'SLAUGHTERHOUSE', 'CUSTOM'] as const;

export interface ParsedKey { module: string; resource: string; action: string }
export const parseKey = (key: string): ParsedKey => {
  const [module = '', resource = '', action = 'access'] = key.split(':');
  return { module, resource, action };
};

export interface CatalogResource { module: string; resource: string; perms: Permission[] }
export interface CatalogModule { module: string; resources: CatalogResource[]; actions: string[]; keys: string[] }

const actionRank = (a: string) => {
  const i = (STANDARD_ACTIONS as readonly string[]).indexOf(a);
  return i < 0 ? 99 : i;
};
const moduleRank = (m: string) => {
  const i = (PERMISSION_MODULES as readonly string[]).indexOf(m);
  return i < 0 ? 99 : i;
};

/** Groups the flat permission list into modules → resources → actions. */
export const buildCatalog = (perms: Permission[]): CatalogModule[] => {
  const byModule = new Map<string, Map<string, Permission[]>>();
  for (const p of perms) {
    const { module, resource } = parseKey(p.key);
    const resources = byModule.get(module) ?? new Map<string, Permission[]>();
    resources.set(resource, [...(resources.get(resource) ?? []), p]);
    byModule.set(module, resources);
  }
  return [...byModule.entries()]
    .sort(([a], [b]) => moduleRank(a) - moduleRank(b) || a.localeCompare(b))
    .map(([module, resources]) => {
      const list = [...resources.entries()].map(([resource, ps]) => ({
        module, resource, perms: [...ps].sort((x, y) => actionRank(parseKey(x.key).action) - actionRank(parseKey(y.key).action)),
      }));
      const actions = [...new Set(list.flatMap((r) => r.perms.map((p) => parseKey(p.key).action)))].sort((a, b) => actionRank(a) - actionRank(b));
      return { module, resources: list, actions, keys: list.flatMap((r) => r.perms.map((p) => p.key)) };
    });
};

export type ModuleAccess = 'full' | 'read' | 'partial' | 'none';
/** How much of a catalogue module a set of permission keys covers. */
export const moduleAccess = (mod: CatalogModule, held: readonly string[]): { level: ModuleAccess; count: number } => {
  const mine = mod.keys.filter((k) => held.includes(k));
  if (mine.length === 0) return { level: 'none', count: 0 };
  if (mine.length === mod.keys.length) return { level: 'full', count: mine.length };
  const reads = mod.keys.filter((k) => parseKey(k).action === 'read');
  const onlyReads = mine.every((k) => parseKey(k).action === 'read');
  return { level: onlyReads && mine.length === reads.length ? 'read' : 'partial', count: mine.length };
};

export const moduleLabel = (t: TFunction, module: string) => t(`perm.module.${module}`, { defaultValue: module });
export const resourceLabel = (t: TFunction, module: string, resource: string) => t(`perm.resource.${module}.${resource}`, { defaultValue: resource });
export const resourceHelp = (t: TFunction, module: string, resource: string) => t(`perm.resourceHelp.${module}.${resource}`, { defaultValue: '' });
export const actionLabel = (t: TFunction, action: string) => t(`perm.action.${action}`, { defaultValue: action });
export const permissionLabel = (t: TFunction, key: string) => {
  const { module, resource, action } = parseKey(key);
  return `${resourceLabel(t, module, resource)} · ${actionLabel(t, action)}`;
};
export const roleName = (role: Role, ro: boolean) => (ro ? role.nameRo : (role.nameEn ?? role.nameRo));
/** Turns typed text into a key segment (`Daily Sheet` → `daily-sheet`). */
export const slug = (value: string) => value.trim().toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
