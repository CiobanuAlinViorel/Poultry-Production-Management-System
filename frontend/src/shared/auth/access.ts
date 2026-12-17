// Mirrors backend ScopeGuard (shared-kernel): a GLOBAL SYSTEM_ADMIN may do everything, a GLOBAL MANAGER may
// perform every `*:read`; everyone else needs the permission in a grant that covers the requested site.
import type { ScopeType } from '../api/types';

export const Roles = {
  SYSTEM_ADMIN: 'SYSTEM_ADMIN',
  MANAGER: 'MANAGER',
} as const;

/** Permission that opens each area of the UI (menu entries, dashboard tiles, route guards). */
export const AreaPerms = {
  farm: 'farm:site:read',
  parentFlock: 'parent-flock:site:read',
  hatchery: 'hatchery:site:read',
  slaughterhouse: 'slaughterhouse:site:read',
  sales: 'slaughterhouse:customer:read',
  users: 'admin:user:read',
  roles: 'admin:role:read',
  settings: 'admin:setting:read',
} as const;

export const ALL_PERMISSIONS = '*';

export interface RoleClaim { role: string; scopeType: ScopeType; scopeId?: string | null }
/** Permissions held in one scope; a site grant without scopeId (preview only) covers every site of its type. */
export interface Grant { scopeType: ScopeType; scopeId?: string | null; perms: string[] }
export interface AccessSubject { roles: RoleClaim[]; grants: Grant[] }

const isRead = (perm: string) => perm.endsWith(':read');
const holds = (g: Grant, perm: string) => g.perms.includes(ALL_PERMISSIONS) || g.perms.includes(perm);
const covers = (g: Grant, scopeType: ScopeType, scopeId: string) =>
  g.scopeType === 'GLOBAL' || (g.scopeType === scopeType && (g.scopeId == null || g.scopeId === scopeId));
const isGlobalRole = (s: AccessSubject, role: string) => s.roles.some((r) => r.role === role && r.scopeType === 'GLOBAL');

export const isSystemAdmin = (s: AccessSubject) => isGlobalRole(s, Roles.SYSTEM_ADMIN);
const bypass = (s: AccessSubject, perm: string) => isSystemAdmin(s) || (isGlobalRole(s, Roles.MANAGER) && isRead(perm));

/** Held in at least one scope (module-level checks: menus, list pages). */
export const can = (s: AccessSubject, perm: string) => bypass(s, perm) || s.grants.some((g) => holds(g, perm));

/** Held for this exact site (or globally). */
export const canAt = (s: AccessSubject, perm: string, scopeType: ScopeType, scopeId: string) =>
  bypass(s, perm) || s.grants.some((g) => holds(g, perm) && covers(g, scopeType, scopeId));

/** Held company-wide (registering sites, administration). */
export const canGlobally = (s: AccessSubject, perm: string) =>
  bypass(s, perm) || s.grants.some((g) => g.scopeType === 'GLOBAL' && holds(g, perm));

/** Holds at least one non-read permission of `module` in some scope ("Manage" rather than "View"). */
export const writesIn = (s: AccessSubject, module: string) =>
  isSystemAdmin(s) || s.grants.some((g) => g.perms.some((p) => p === ALL_PERMISSIONS || (p.startsWith(`${module}:`) && !isRead(p))));

/** Ids of the sites of `scopeType` where `perm` is held, or `null` when every site is allowed. */
export const allowedIds = (s: AccessSubject, perm: string, scopeType: ScopeType): Set<string> | null => {
  if (bypass(s, perm) || s.grants.some((g) => holds(g, perm) && (g.scopeType === 'GLOBAL' || (g.scopeType === scopeType && g.scopeId == null)))) return null;
  return new Set(s.grants.filter((g) => g.scopeType === scopeType && g.scopeId && holds(g, perm)).map((g) => g.scopeId as string));
};

export const filterVisible = <T extends { id: string }>(s: AccessSubject, list: T[], perm: string, scopeType: ScopeType) => {
  const ids = allowedIds(s, perm, scopeType);
  return ids ? list.filter((x) => ids.has(x.id)) : list;
};

/** "View as" target chosen by a SYSTEM_ADMIN: a role, optionally on one site. */
export interface ViewAs { role: string; scopeType?: ScopeType; scopeId?: string; scopeName?: string }

/** The access a user holding `viewAs.role` would have, built from the role's permission list. */
export const previewSubject = (viewAs: ViewAs, rolePermissions: string[], allowedScopes: ScopeType[]): AccessSubject => {
  const scopeType: ScopeType = viewAs.scopeType ?? (allowedScopes.includes('GLOBAL') || allowedScopes.length === 0 ? 'GLOBAL' : allowedScopes[0] as ScopeType);
  const scopeId = scopeType === 'GLOBAL' ? null : (viewAs.scopeId ?? null);
  return {
    roles: [{ role: viewAs.role, scopeType, scopeId }],
    grants: rolePermissions.length ? [{ scopeType, scopeId, perms: rolePermissions }] : [],
  };
};

interface JwtClaims { sub?: string; username?: string; name?: string; roles?: RoleClaim[]; grants?: Grant[] }

export interface TokenUser { id: string; email: string; displayName?: string; roles: string[]; roleClaims: RoleClaim[]; grants: Grant[] }

/** Identity and access (role claims with scope, permission grants) carried by the access token. */
export const userFromToken = (accessToken: string): TokenUser | null => {
  try {
    const payload = accessToken.split('.')[1] ?? '';
    const json = new TextDecoder().decode(Uint8Array.from(atob(payload.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
    const claims = JSON.parse(json) as JwtClaims;
    const roleClaims = (claims.roles ?? []).map((r) => ({ role: r.role, scopeType: r.scopeType ?? 'GLOBAL', scopeId: r.scopeId ?? null }));
    return {
      id: claims.sub ?? '',
      email: claims.username ?? '',
      displayName: claims.name,
      roles: [...new Set(roleClaims.map((c) => c.role))],
      roleClaims,
      grants: (claims.grants ?? []).map((g) => ({ scopeType: g.scopeType, scopeId: g.scopeId ?? null, perms: g.perms ?? [] })),
    };
  } catch { return null; }
};
