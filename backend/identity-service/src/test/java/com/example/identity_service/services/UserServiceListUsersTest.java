package com.example.identity_service.services;

import com.example.identity_service.domain.User;
import com.example.identity_service.domain.UserStatus;
import com.example.identity_service.dtos.UserFilter;
import com.example.identity_service.dtos.UserResponse;
import com.example.identity_service.repositories.ActivationTokenRepository;
import com.example.identity_service.repositories.CredentialRepository;
import com.example.identity_service.repositories.RefreshTokenRepository;
import com.example.identity_service.repositories.UserRepository;
import com.ppms.shared.domain.ScopeType;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Root;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.RETURNS_DEEP_STUBS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class UserServiceListUsersTest {

    private final UserRepository users = mock(UserRepository.class);
    private final AdminClient adminClient = mock(AdminClient.class);
    // password policy, tokens and outbox are not involved in listing users
    private final UserService service = new UserService(users, mock(CredentialRepository.class), mock(RefreshTokenRepository.class),
            mock(ActivationTokenRepository.class), null, null, null, adminClient);
    private final Pageable page = PageRequest.of(0, 20);

    @Test
    void statusAndSearchAloneDoNotCallAdminService() {
        when(users.findAll(anySpec(), eq(page))).thenReturn(new PageImpl<>(List.of(user("ana@ppms.local")), page, 1));

        Page<UserResponse> result = service.listUsers(new UserFilter(UserStatus.ACTIVE, "ana", null, null, null, null, false), page);

        assertThat(result.getContent()).extracting(UserResponse::email).containsExactly("ana@ppms.local");
        verifyNoInteractions(adminClient);
    }

    @Test
    void roleScopeSiteAndCountyAreResolvedToUserIdsByAdminService() {
        UUID farmId = UUID.randomUUID();
        Set<UUID> matching = Set.of(UUID.randomUUID());
        when(adminClient.findUserIds("FARM_MANAGER", ScopeType.FARM, farmId, "Iași")).thenReturn(matching);
        ArgumentCaptor<Specification<User>> spec = specCaptor();
        when(users.findAll(spec.capture(), eq(page))).thenReturn(Page.empty(page));

        service.listUsers(new UserFilter(null, null, "FARM_MANAGER", ScopeType.FARM, farmId, "Iași", false), page);

        Root<User> root = applied(spec.getValue());
        verify(root.get("id")).in(matching);
    }

    @Test
    void noMatchingAssignmentReturnsAnEmptyPageWithoutQueryingUsers() {
        when(adminClient.findUserIds("SALES", null, null, null)).thenReturn(Set.of());

        Page<UserResponse> result = service.listUsers(new UserFilter(null, null, "SALES", null, null, null, false), page);

        assertThat(result.getTotalElements()).isZero();
        verify(users, never()).findAll(anySpec(), any(Pageable.class));
    }

    @Test
    void withoutRolesExcludesEveryUserHoldingAnAssignment() {
        Set<UUID> assigned = Set.of(UUID.randomUUID(), UUID.randomUUID());
        when(adminClient.findUserIds(null, null, null, null)).thenReturn(assigned);
        ArgumentCaptor<Specification<User>> spec = specCaptor();
        when(users.findAll(spec.capture(), eq(page))).thenReturn(Page.empty(page));

        service.listUsers(new UserFilter(null, null, null, null, null, null, true), page);

        Root<User> root = applied(spec.getValue());
        verify(root.get("id")).in(assigned);
    }

    /** Runs the specification against deep-stubbed criteria objects so the predicates it builds can be verified. */
    @SuppressWarnings("unchecked")
    private static Root<User> applied(Specification<User> spec) {
        Root<User> root = mock(Root.class, RETURNS_DEEP_STUBS);
        spec.toPredicate(root, mock(CriteriaQuery.class), mock(CriteriaBuilder.class, RETURNS_DEEP_STUBS));
        return root;
    }

    @SuppressWarnings("unchecked")
    private static ArgumentCaptor<Specification<User>> specCaptor() {
        return ArgumentCaptor.forClass(Specification.class);
    }

    private static Specification<User> anySpec() {
        return any();
    }

    private static User user(String email) {
        User u = new User();
        u.setId(UUID.randomUUID());
        u.setEmail(email);
        u.setStatus(UserStatus.ACTIVE);
        u.setCreatedAt(Instant.now());
        return u;
    }
}
