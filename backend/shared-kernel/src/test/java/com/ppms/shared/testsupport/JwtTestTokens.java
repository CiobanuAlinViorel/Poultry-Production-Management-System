package com.ppms.shared.testsupport;

import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.security.PermissionGrant;
import com.ppms.shared.security.RoleClaim;
import io.jsonwebtoken.Jwts;

import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.NoSuchAlgorithmException;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Date;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

public final class JwtTestTokens {

    private static final KeyPair KEY_PAIR;

    static {
        try {
            KeyPairGenerator gen = KeyPairGenerator.getInstance("RSA");
            gen.initialize(2048);
            KEY_PAIR = gen.generateKeyPair();
        } catch (NoSuchAlgorithmException e) {
            throw new RuntimeException(e);
        }
    }

    private JwtTestTokens() {
    }

    public static String mint(UUID userId, String role, ScopeType scopeType, UUID scopeId) {
        return mint(userId, List.of(new RoleClaim(role, scopeType, scopeId)), List.of());
    }

    public static String mint(UUID userId, List<RoleClaim> roles, List<PermissionGrant> grants) {
        return Jwts.builder()
                .subject(userId.toString())
                .claim("username", "testuser")
                .claim("name", "Test User")
                .claim("locale", "ro")
                .claim("mcp", false)
                .claim("roles", roles)
                .claim("perms", grants.stream().flatMap(g -> g.perms().stream()).collect(Collectors.toSet()))
                .claim("grants", grants)
                .issuer("ppms-identity")
                .issuedAt(Date.from(Instant.now()))
                .expiration(Date.from(Instant.now().plus(15, ChronoUnit.MINUTES)))
                .signWith(KEY_PAIR.getPrivate())
                .compact();
    }

    public static RSAPublicKey publicKey() {
        return (RSAPublicKey) KEY_PAIR.getPublic();
    }

    public static RSAPrivateKey privateKey() {
        return (RSAPrivateKey) KEY_PAIR.getPrivate();
    }
}
