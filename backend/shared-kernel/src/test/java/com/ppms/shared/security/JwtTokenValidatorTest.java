package com.ppms.shared.security;

import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.testsupport.JwtTestTokens;
import org.junit.jupiter.api.Test;

import java.util.Base64;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

class JwtTokenValidatorTest {

    private final JwtTokenValidator validator = new JwtTokenValidator(keyProvider());

    @Test
    void parsesRolesAndScopedGrants() {
        UUID userId = UUID.randomUUID();
        UUID farmId = UUID.randomUUID();
        String token = JwtTestTokens.mint(userId,
                List.of(new RoleClaim("FARM_MANAGER", ScopeType.FARM, farmId)),
                List.of(new PermissionGrant(ScopeType.FARM, farmId, Set.of("farm:site:read", "farm:lot:close")),
                        new PermissionGrant(ScopeType.GLOBAL, null, Set.of("reporting:dashboard:read"))));

        UserPrincipal principal = validator.parse(token);

        assertThat(principal.getUserId()).isEqualTo(userId);
        assertThat(principal.getRoles()).containsExactly(new RoleClaim("FARM_MANAGER", ScopeType.FARM, farmId));
        assertThat(principal.getGrants()).containsExactlyInAnyOrder(
                new PermissionGrant(ScopeType.FARM, farmId, Set.of("farm:site:read", "farm:lot:close")),
                new PermissionGrant(ScopeType.GLOBAL, null, Set.of("reporting:dashboard:read")));
        assertThat(principal.getPerms()).contains("farm:lot:close", "reporting:dashboard:read");
    }

    @Test
    void tokensWithoutGrantsYieldNoGrants() {
        UserPrincipal principal = validator.parse(JwtTestTokens.mint(UUID.randomUUID(), Roles.SYSTEM_ADMIN, ScopeType.GLOBAL, null));

        assertThat(principal.getGrants()).isEmpty();
        assertThat(principal.getRoles()).extracting(RoleClaim::role).containsExactly(Roles.SYSTEM_ADMIN);
    }

    private static JwtKeyProvider keyProvider() {
        String pem = "-----BEGIN PUBLIC KEY-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes()).encodeToString(JwtTestTokens.publicKey().getEncoded())
                + "\n-----END PUBLIC KEY-----\n";
        JwtKeyProvider provider = new JwtKeyProvider("", pem, "", "");
        provider.init();
        return provider;
    }
}
