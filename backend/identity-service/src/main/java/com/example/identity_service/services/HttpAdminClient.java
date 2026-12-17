package com.example.identity_service.services;

import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.security.InternalCallSigner;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class HttpAdminClient implements AdminClient {

    private static final Logger log = LoggerFactory.getLogger(HttpAdminClient.class);

    private final RestClient restClient;
    private final String internalSecret;

    public HttpAdminClient(@Value("${ppms.admin-service.url:http://localhost:8085}") String adminUrl,
                           @Value("${ppms.internal-secret:${PPMS_INTERNAL_SECRET:}}") String internalSecret) {
        this.restClient = RestClient.builder().baseUrl(adminUrl).build();
        this.internalSecret = internalSecret;
        if (internalSecret == null || internalSecret.isBlank()) {
            log.warn("PPMS_INTERNAL_SECRET is not set; calls to admin-service internal endpoints will be rejected");
        }
    }

    @Override
    public EffectiveAccess getEffectiveAccess(UUID userId) {
        try {
            String timestamp = InternalCallSigner.currentTimestamp();
            return restClient.get()
                    .uri("/internal/users/{userId}/effective-access", userId)
                    .header(InternalCallSigner.TIMESTAMP_HEADER, timestamp)
                    .header(InternalCallSigner.TOKEN_HEADER, InternalCallSigner.sign(internalSecret, timestamp))
                    .retrieve()
                    .body(EffectiveAccess.class);
        } catch (Exception e) {
            log.error("Failed to fetch effective access for user {} from admin-service: {}", userId, e.getMessage());
            throw new RuntimeException("ADMIN_UNAVAILABLE", e);
        }
    }

    @Override
    public Set<UUID> findUserIds(String roleCode, ScopeType scopeType, UUID scopeId, String county) {
        try {
            String timestamp = InternalCallSigner.currentTimestamp();
            Set<UUID> ids = restClient.get()
                    .uri(b -> b.path("/internal/assignments/user-ids")
                            .queryParamIfPresent("roleCode", Optional.ofNullable(roleCode).filter(s -> !s.isBlank()))
                            .queryParamIfPresent("scopeType", Optional.ofNullable(scopeType))
                            .queryParamIfPresent("scopeId", Optional.ofNullable(scopeId))
                            .queryParamIfPresent("county", Optional.ofNullable(county).filter(s -> !s.isBlank()))
                            .build())
                    .header(InternalCallSigner.TIMESTAMP_HEADER, timestamp)
                    .header(InternalCallSigner.TOKEN_HEADER, InternalCallSigner.sign(internalSecret, timestamp))
                    .retrieve()
                    .body(new ParameterizedTypeReference<Set<UUID>>() {});
            return ids != null ? ids : Set.of();
        } catch (Exception e) {
            log.error("Failed to resolve user ids from admin-service: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Role filters are temporarily unavailable (admin-service)", e);
        }
    }
}
