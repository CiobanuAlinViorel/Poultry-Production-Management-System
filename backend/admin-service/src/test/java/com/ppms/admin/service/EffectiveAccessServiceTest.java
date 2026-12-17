package com.ppms.admin.service;

import com.ppms.admin.domain.Permission;
import com.ppms.admin.domain.Role;
import com.ppms.admin.domain.RolePermission;
import com.ppms.admin.domain.UserRoleAssignment;
import com.ppms.admin.repositories.PermissionRepository;
import com.ppms.admin.repositories.RolePermissionRepository;
import com.ppms.admin.repositories.UserRoleAssignmentRepository;
import com.ppms.admin.service.EffectiveAccessService.EffectiveAccess;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.security.PermissionGrant;
import com.ppms.shared.security.RoleClaim;
import com.ppms.shared.security.Roles;
import org.junit.jupiter.api.Test;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class EffectiveAccessServiceTest {

    private final UserRoleAssignmentRepository assignments = mock(UserRoleAssignmentRepository.class);
    private final RolePermissionRepository rolePermissions = mock(RolePermissionRepository.class);
    private final PermissionRepository permissions = mock(PermissionRepository.class);
    private final EffectiveAccessService service = new EffectiveAccessService(assignments, rolePermissions, permissions);

    private final UUID userId = UUID.randomUUID();
    private final UUID farmA = UUID.randomUUID();
    private final UUID farmB = UUID.randomUUID();

    @Test
    void groupsThePermissionsOfEveryRoleBySiteScope() {
        Role manager = role("FARM_MANAGER");
        Role worker = role("FARM_WORKER");
        Role vet = role("FARM_VET");
        when(assignments.findByUserId(userId)).thenReturn(List.of(
                assignment(manager, ScopeType.FARM, farmA), assignment(worker, ScopeType.FARM, farmA), assignment(vet, ScopeType.FARM, farmB)));
        when(rolePermissions.findByRoleIdIn(anyCollection())).thenReturn(List.of(
                link(manager, "farm:site:read"), link(manager, "farm:lot:write"), link(worker, "farm:daily-sheet:write"), link(vet, "farm:site:read")));

        EffectiveAccess access = service.compute(userId);

        assertThat(access.roles()).containsExactlyInAnyOrder(
                new RoleClaim("FARM_MANAGER", ScopeType.FARM, farmA),
                new RoleClaim("FARM_WORKER", ScopeType.FARM, farmA),
                new RoleClaim("FARM_VET", ScopeType.FARM, farmB));
        assertThat(access.grants()).containsExactlyInAnyOrder(
                new PermissionGrant(ScopeType.FARM, farmA, Set.of("farm:site:read", "farm:lot:write", "farm:daily-sheet:write")),
                new PermissionGrant(ScopeType.FARM, farmB, Set.of("farm:site:read")));
        assertThat(access.perms()).containsExactly("farm:daily-sheet:write", "farm:lot:write", "farm:site:read");
    }

    @Test
    void ignoresRevokedExpiredAndDeactivatedRoles() {
        Role manager = role("FARM_MANAGER");
        Role deactivated = role("FARM_WORKER");
        deactivated.setActive(false);
        UserRoleAssignment revoked = assignment(manager, ScopeType.FARM, farmB);
        revoked.setRevokedAt(Instant.now().minusSeconds(60));
        UserRoleAssignment expired = assignment(manager, ScopeType.FARM, farmB);
        expired.setValidTo(Instant.now().minusSeconds(60));
        when(assignments.findByUserId(userId)).thenReturn(List.of(
                assignment(manager, ScopeType.FARM, farmA), revoked, expired, assignment(deactivated, ScopeType.FARM, farmA)));
        when(rolePermissions.findByRoleIdIn(anyCollection())).thenReturn(List.of(link(manager, "farm:site:read")));

        EffectiveAccess access = service.compute(userId);

        assertThat(access.roles()).containsExactly(new RoleClaim("FARM_MANAGER", ScopeType.FARM, farmA));
        assertThat(access.grants()).containsExactly(new PermissionGrant(ScopeType.FARM, farmA, Set.of("farm:site:read")));
    }

    @Test
    void systemAdminReceivesTheGlobalWildcardGrant() {
        when(assignments.findByUserId(userId)).thenReturn(List.of(assignment(role(Roles.SYSTEM_ADMIN), ScopeType.GLOBAL, null)));
        when(permissions.findAll()).thenReturn(List.of(permission("farm:site:read"), permission("admin:role:write")));

        EffectiveAccess access = service.compute(userId);

        assertThat(access.grants()).containsExactly(new PermissionGrant(ScopeType.GLOBAL, null, Set.of(PermissionGrant.ALL)));
        assertThat(access.perms()).containsExactly("admin:role:write", "farm:site:read");
        verify(rolePermissions, never()).findByRoleIdIn(anyCollection());
    }

    @Test
    void automaticRoleWithoutLinkedPermissionsGetsAClaimButNoGrant() {
        when(assignments.findByUserId(userId)).thenReturn(List.of(assignment(role(Roles.MANAGER), ScopeType.GLOBAL, null)));
        when(rolePermissions.findByRoleIdIn(anyCollection())).thenReturn(List.of());

        EffectiveAccess access = service.compute(userId);

        assertThat(access.roles()).containsExactly(new RoleClaim(Roles.MANAGER, ScopeType.GLOBAL, null));
        assertThat(access.grants()).isEmpty();
        assertThat(access.perms()).isEmpty();
    }

    private static Role role(String code) {
        Role role = new Role();
        role.setId(UUID.randomUUID());
        role.setCode(code);
        return role;
    }

    private UserRoleAssignment assignment(Role role, ScopeType scopeType, UUID scopeId) {
        UserRoleAssignment a = new UserRoleAssignment();
        a.setId(UUID.randomUUID());
        a.setUserId(userId);
        a.setRole(role);
        a.setScopeType(scopeType);
        a.setScopeId(scopeId);
        a.setAssignedAt(Instant.now().minusSeconds(3600));
        return a;
    }

    private static RolePermission link(Role role, String key) {
        RolePermission rp = new RolePermission();
        rp.setRoleId(role.getId());
        rp.setRole(role);
        rp.setPermission(permission(key));
        return rp;
    }

    private static Permission permission(String key) {
        Permission p = new Permission();
        p.setId(UUID.randomUUID());
        p.setKey(key);
        return p;
    }
}
