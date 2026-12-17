import { describe, expect, it } from 'vitest';
import { allowedIds, can, canAt, canGlobally, filterVisible, isSystemAdmin, previewSubject, Roles, userFromToken, writesIn, type AccessSubject } from './access';

const token = (claims: object) => `h.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(claims)))).replace(/=+$/, '')}.s`;
const FARM_A = 'farm-a';
const FARM_B = 'farm-b';

const admin: AccessSubject = { roles: [{ role: Roles.SYSTEM_ADMIN, scopeType: 'GLOBAL' }], grants: [{ scopeType: 'GLOBAL', perms: ['*'] }] };
const manager: AccessSubject = { roles: [{ role: Roles.MANAGER, scopeType: 'GLOBAL' }], grants: [] };
const farmManagerA: AccessSubject = {
  roles: [{ role: 'FARM_MANAGER', scopeType: 'FARM', scopeId: FARM_A }],
  grants: [{ scopeType: 'FARM', scopeId: FARM_A, perms: ['farm:site:read', 'farm:site:write', 'farm:house:write'] }],
};

describe('access', () => {
  it('SYSTEM_ADMIN holds every permission everywhere', () => {
    expect(isSystemAdmin(admin)).toBe(true);
    expect(can(admin, 'hatchery:incubator:write')).toBe(true);
    expect(canAt(admin, 'farm:lot:close', 'FARM', FARM_B)).toBe(true);
    expect(canGlobally(admin, 'farm:site:write')).toBe(true);
    expect(allowedIds(admin, 'farm:site:read', 'FARM')).toBeNull();
  });

  it('MANAGER reads everything and writes nothing', () => {
    expect(can(manager, 'admin:user:read')).toBe(true);
    expect(canAt(manager, 'farm:lot:read', 'FARM', FARM_B)).toBe(true);
    expect(can(manager, 'farm:lot:write')).toBe(false);
    expect(canGlobally(manager, 'farm:site:write')).toBe(false);
  });

  it('a site role only covers its own site', () => {
    expect(can(farmManagerA, 'farm:house:write')).toBe(true);
    expect(canAt(farmManagerA, 'farm:house:write', 'FARM', FARM_A)).toBe(true);
    expect(canAt(farmManagerA, 'farm:house:write', 'FARM', FARM_B)).toBe(false);
    expect(canGlobally(farmManagerA, 'farm:site:write')).toBe(false);
    expect(can(farmManagerA, 'hatchery:site:read')).toBe(false);
    expect([...(allowedIds(farmManagerA, 'farm:site:read', 'FARM') ?? [])]).toEqual([FARM_A]);
    expect(filterVisible(farmManagerA, [{ id: FARM_A }, { id: FARM_B }], 'farm:site:read', 'FARM')).toEqual([{ id: FARM_A }]);
  });

  it('tells whether a module is only read or also written', () => {
    expect(writesIn(admin, 'hatchery')).toBe(true);
    expect(writesIn(manager, 'farm')).toBe(false);
    expect(writesIn(farmManagerA, 'farm')).toBe(true);
    expect(writesIn(farmManagerA, 'hatchery')).toBe(false);
    expect(writesIn({ roles: [], grants: [{ scopeType: 'FARM', scopeId: FARM_A, perms: ['farm:site:read', 'farm:lot:read'] }] }, 'farm')).toBe(false);
  });

  it('previews a role on one site or on every site of its type', () => {
    const perms = ['farm:site:read', 'farm:lot:write'];
    const onA = previewSubject({ role: 'FARM_MANAGER', scopeType: 'FARM', scopeId: FARM_A }, perms, ['FARM']);
    expect(canAt(onA, 'farm:lot:write', 'FARM', FARM_A)).toBe(true);
    expect(canAt(onA, 'farm:lot:write', 'FARM', FARM_B)).toBe(false);
    expect(isSystemAdmin(onA)).toBe(false);

    const anySite = previewSubject({ role: 'FARM_MANAGER' }, perms, ['FARM']);
    expect(canAt(anySite, 'farm:lot:write', 'FARM', FARM_B)).toBe(true);
    expect(allowedIds(anySite, 'farm:site:read', 'FARM')).toBeNull();
    expect(canGlobally(anySite, 'farm:site:write')).toBe(false);

    const managerPreview = previewSubject({ role: Roles.MANAGER }, [], ['GLOBAL']);
    expect(can(managerPreview, 'farm:site:read')).toBe(true);
    expect(can(managerPreview, 'farm:site:write')).toBe(false);
  });

  it('derives the user, scoped roles and grants from the access token', () => {
    const user = userFromToken(token({
      sub: 'u1', username: 'alin', name: 'Ștefan',
      roles: [{ role: 'FARM_MANAGER', scopeType: 'FARM', scopeId: FARM_A }, { role: 'FARM_MANAGER', scopeType: 'FARM', scopeId: FARM_B }],
      grants: [{ scopeType: 'FARM', scopeId: FARM_A, perms: ['farm:site:read'] }],
    }));
    expect(user?.displayName).toBe('Ștefan');
    expect(user?.roles).toEqual(['FARM_MANAGER']);
    expect(user?.roleClaims).toHaveLength(2);
    expect(user?.grants).toEqual([{ scopeType: 'FARM', scopeId: FARM_A, perms: ['farm:site:read'] }]);
    expect(userFromToken('garbage')).toBeNull();
  });
});
