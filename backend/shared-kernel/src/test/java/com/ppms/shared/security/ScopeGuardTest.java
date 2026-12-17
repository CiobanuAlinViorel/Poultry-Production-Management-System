package com.ppms.shared.security;

import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.exception.ForbiddenScopeException;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ScopeGuardTest {

    private final ScopeGuard guard = new ScopeGuard();
    private final UUID farmId = UUID.randomUUID();

    @AfterEach
    void clear() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void systemAdminPassesEveryCheck() {
        authenticate(new RoleClaim(Roles.SYSTEM_ADMIN, ScopeType.GLOBAL, null));

        assertThat(guard.isSystemAdmin()).isTrue();
        assertThat(guard.canRead(Roles.FARM_MANAGER)).isTrue();
        assertThat(guard.canWrite(Roles.FARM_MANAGER)).isTrue();
        assertThat(guard.canWrite()).isTrue();
        assertThat(guard.has(Roles.HATCHERY_SUPERVISOR, ScopeType.HATCHERY, UUID.randomUUID())).isTrue();
        assertThat(guard.anyRoleIn(ScopeType.FARM, farmId, Roles.FARM_MANAGER)).isTrue();
        assertThat(guard.hasPerm("farm:lot:write", ScopeType.FARM, farmId)).isTrue();
        assertThat(guard.canManageScope(ScopeType.GLOBAL, null)).isTrue();
        assertThat(guard.canManageScope(ScopeType.FARM, farmId)).isTrue();
    }

    @Test
    void managerIsReadOnly() {
        authenticate(new RoleClaim(Roles.MANAGER, ScopeType.GLOBAL, null));

        assertThat(guard.canRead(Roles.FARM_MANAGER)).isTrue();
        assertThat(guard.canRead()).isTrue();
        assertThat(guard.canWrite(Roles.FARM_MANAGER)).isFalse();
        assertThat(guard.canWrite()).isFalse();
        assertThat(guard.canManageScope(ScopeType.FARM, farmId)).isFalse();
    }

    @Test
    void moduleRoleIsConfinedToItsModuleAndScope() {
        authenticate(new RoleClaim(Roles.FARM_MANAGER, ScopeType.FARM, farmId));

        assertThat(guard.canRead(Roles.FARM_MANAGER)).isTrue();
        assertThat(guard.canWrite(Roles.FARM_MANAGER)).isTrue();
        assertThat(guard.canRead(Roles.HATCHERY_SUPERVISOR)).isFalse();
        assertThat(guard.canWrite()).isFalse();
        assertThat(guard.has(Roles.FARM_MANAGER, ScopeType.FARM, farmId)).isTrue();
        assertThat(guard.has(Roles.FARM_MANAGER, ScopeType.FARM, UUID.randomUUID())).isFalse();
        assertThat(guard.canManageScope(ScopeType.FARM, farmId)).isTrue();
        assertThat(guard.canManageScope(ScopeType.FARM, UUID.randomUUID())).isFalse();
        assertThat(guard.canManageScope(ScopeType.GLOBAL, null)).isFalse();
        assertThatThrownBy(() -> guard.require(Roles.HATCHERY_SUPERVISOR, ScopeType.HATCHERY, null))
                .isInstanceOf(ForbiddenScopeException.class);
    }

    @Test
    void unauthenticatedCallerIsRejected() {
        assertThatThrownBy(() -> guard.canRead(Roles.FARM_MANAGER)).isInstanceOf(ForbiddenScopeException.class);
        assertThatThrownBy(() -> guard.can("farm:site:read")).isInstanceOf(ForbiddenScopeException.class);
    }

    @Test
    void systemAdminHoldsEveryPermissionEverywhere() {
        authenticate(new RoleClaim(Roles.SYSTEM_ADMIN, ScopeType.GLOBAL, null));

        assertThat(guard.can("farm:lot:close")).isTrue();
        assertThat(guard.canAt("hatchery:incubator:write", "HATCHERY", UUID.randomUUID())).isTrue();
        assertThat(guard.canGlobally("farm:site:write")).isTrue();
        assertThat(guard.sites("farm:site:read", ScopeType.FARM)).isEqualTo(SiteFilter.ALL);
        assertThat(guard.hasModule("slaughterhouse")).isTrue();
    }

    @Test
    void managerReadsEveryModuleButWritesNothing() {
        authenticate(new RoleClaim(Roles.MANAGER, ScopeType.GLOBAL, null));

        assertThat(guard.canAt("farm:lot:read", ScopeType.FARM, farmId)).isTrue();
        assertThat(guard.can("admin:user:read")).isTrue();
        assertThat(guard.sites("farm:site:read", ScopeType.FARM).all()).isTrue();
        assertThat(guard.can("farm:lot:write")).isFalse();
        assertThat(guard.canAt("farm:lot:close", ScopeType.FARM, farmId)).isFalse();
        assertThat(guard.hasPerm("farm:lot:write", ScopeType.FARM, farmId)).isFalse();
        assertThat(guard.sites("farm:site:write", ScopeType.FARM).ids()).isEmpty();
    }

    @Test
    void siteGrantOnlyCoversItsOwnSite() {
        authenticateWithGrants(List.of(new RoleClaim(Roles.FARM_MANAGER, ScopeType.FARM, farmId)),
                new PermissionGrant(ScopeType.FARM, farmId, Set.of("farm:site:read", "farm:house:write")));
        UUID otherFarm = UUID.randomUUID();

        assertThat(guard.can("farm:house:write")).isTrue();
        assertThat(guard.canAt("farm:house:write", ScopeType.FARM, farmId)).isTrue();
        assertThat(guard.canAt("farm:house:write", "FARM", otherFarm)).isFalse();
        assertThat(guard.canAt("farm:house:write", ScopeType.HATCHERY, farmId)).isFalse();
        assertThat(guard.canAt("farm:lot:write", ScopeType.FARM, farmId)).isFalse();
        assertThat(guard.canGlobally("farm:site:read")).isFalse();
        assertThat(guard.canAny("hatchery:site:read", "farm:site:read")).isTrue();

        SiteFilter sites = guard.sites("farm:site:read", ScopeType.FARM);
        assertThat(sites.all()).isFalse();
        assertThat(sites.allows(farmId)).isTrue();
        assertThat(sites.allows(otherFarm)).isFalse();
        assertThat(guard.hasModule("farm")).isTrue();
        assertThat(guard.hasModule("hatchery")).isFalse();
        assertThatThrownBy(() -> guard.requireAt("farm:house:write", ScopeType.FARM, otherFarm))
                .isInstanceOf(ForbiddenScopeException.class);
    }

    @Test
    void globalGrantCoversEverySite() {
        authenticateWithGrants(List.of(new RoleClaim("SALES", ScopeType.GLOBAL, null)),
                new PermissionGrant(ScopeType.GLOBAL, null, Set.of("slaughterhouse:site:read", "slaughterhouse:customer:write")));

        assertThat(guard.canAt("slaughterhouse:site:read", ScopeType.SLAUGHTERHOUSE, UUID.randomUUID())).isTrue();
        assertThat(guard.canGlobally("slaughterhouse:customer:write")).isTrue();
        assertThat(guard.sites("slaughterhouse:site:read", ScopeType.SLAUGHTERHOUSE)).isEqualTo(SiteFilter.ALL);
        assertThat(guard.can("slaughterhouse:line:write")).isFalse();
    }

    private void authenticate(RoleClaim... roles) {
        authenticateWithGrants(List.of(roles));
    }

    private void authenticateWithGrants(List<RoleClaim> roles, PermissionGrant... grants) {
        Set<String> perms = new java.util.HashSet<>();
        for (PermissionGrant g : grants) {
            perms.addAll(g.perms());
        }
        UserPrincipal principal = new UserPrincipal(UUID.randomUUID(), "user", "User", roles, perms, List.of(grants), false, "ro");
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }
}
