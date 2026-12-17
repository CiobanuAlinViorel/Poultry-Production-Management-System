package com.ppms.farm.services;

import com.ppms.farm.domain.Farm;
import com.ppms.farm.domain.Lot;
import com.ppms.farm.dtos.CoreDtos.FarmResponse;
import com.ppms.farm.repositories.DailySheetRepository;
import com.ppms.farm.repositories.FarmDeliveryRepository;
import com.ppms.farm.repositories.FarmRepository;
import com.ppms.farm.repositories.FarmTotal;
import com.ppms.farm.repositories.HouseRepository;
import com.ppms.farm.repositories.LotRepository;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.security.PermissionGrant;
import com.ppms.shared.security.RoleClaim;
import com.ppms.shared.security.Roles;
import com.ppms.shared.security.ScopeGuard;
import com.ppms.shared.security.UserPrincipal;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Sort;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class FarmServiceListTest {

    private final FarmRepository farms = mock(FarmRepository.class);
    private final HouseRepository houses = mock(HouseRepository.class);
    private final LotRepository lots = mock(LotRepository.class);
    private final DailySheetRepository sheets = mock(DailySheetRepository.class);
    private final FarmDeliveryRepository deliveries = mock(FarmDeliveryRepository.class);
    // listing never publishes, so no outbox is needed
    private final FarmService service = new FarmService(farms, houses, lots, sheets, deliveries, null, new ScopeGuard());

    private final Farm farmA = farm("F-A");
    private final Farm farmB = farm("F-B");

    @BeforeEach
    void farms() {
        when(farms.findAll(any(Sort.class))).thenReturn(List.of(farmA, farmB));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void farmManagerOnlySeesTheFarmOfHisAssignment() {
        signIn(new RoleClaim(Roles.FARM_MANAGER, ScopeType.FARM, farmA.getId()),
                new PermissionGrant(ScopeType.FARM, farmA.getId(), Set.of("farm:site:read", "farm:lot:write")));

        assertThat(service.list()).extracting(FarmResponse::code).containsExactly("F-A");
    }

    @Test
    void systemAdminAndManagerSeeEveryFarm() {
        signIn(new RoleClaim(Roles.SYSTEM_ADMIN, ScopeType.GLOBAL, null), new PermissionGrant(ScopeType.GLOBAL, null, Set.of(PermissionGrant.ALL)));
        assertThat(service.list()).extracting(FarmResponse::code).containsExactly("F-A", "F-B");

        signIn(new RoleClaim(Roles.MANAGER, ScopeType.GLOBAL, null));
        assertThat(service.list()).extracting(FarmResponse::code).containsExactly("F-A", "F-B");
    }

    @Test
    void siteRoleWithoutSiteReadSeesNoFarm() {
        signIn(new RoleClaim("FARM_HELPER", ScopeType.FARM, farmA.getId()),
                new PermissionGrant(ScopeType.FARM, farmA.getId(), Set.of("farm:daily-sheet:write")));

        assertThat(service.list()).isEmpty();
    }

    @Test
    void liveBirdsArePlacedMinusMortalityAndDeliveredBirds() {
        signIn(new RoleClaim(Roles.MANAGER, ScopeType.GLOBAL, null));
        when(houses.activeHouseStats()).thenReturn(List.of(houseStats(farmA.getId(), 2, 40_000, "1800.5")));
        when(lots.lotStats(Lot.Status.ACTIVE)).thenReturn(List.of(lotStats(farmA.getId(), 1, 20_000)));
        when(sheets.mortalityByFarm(Lot.Status.ACTIVE)).thenReturn(List.of(total(farmA.getId(), 150)));
        when(deliveries.deliveredByFarm(Lot.Status.ACTIVE)).thenReturn(List.of(total(farmA.getId(), 5_000)));

        List<FarmResponse> list = service.list();

        FarmResponse a = list.get(0);
        assertThat(a.houseCount()).isEqualTo(2);
        assertThat(a.totalCapacity()).isEqualTo(40_000);
        assertThat(a.totalAreaM2()).isEqualByComparingTo("1800.5");
        assertThat(a.activeLots()).isEqualTo(1);
        assertThat(a.birdsPlaced()).isEqualTo(20_000);
        assertThat(a.liveBirds()).isEqualTo(14_850);
        assertThat(list.get(1).houseCount()).isZero();
        assertThat(list.get(1).liveBirds()).isZero();
    }

    private static void signIn(RoleClaim role, PermissionGrant... grants) {
        UserPrincipal principal = new UserPrincipal(UUID.randomUUID(), "user", "User", List.of(role), Set.of(), List.of(grants), false, "ro");
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    private static Farm farm(String code) {
        Farm f = new Farm();
        f.setId(UUID.randomUUID());
        f.setCode(code);
        f.setName("Farm " + code);
        f.setActive(true);
        return f;
    }

    private static HouseRepository.HouseStats houseStats(UUID farmId, long count, long capacity, String area) {
        return new HouseRepository.HouseStats() {
            public UUID getFarmId() { return farmId; }
            public Long getHouses() { return count; }
            public Long getCapacity() { return capacity; }
            public BigDecimal getArea() { return new BigDecimal(area); }
        };
    }

    private static LotRepository.LotStats lotStats(UUID farmId, long count, long birds) {
        return new LotRepository.LotStats() {
            public UUID getFarmId() { return farmId; }
            public Long getLots() { return count; }
            public Long getBirds() { return birds; }
        };
    }

    private static FarmTotal total(UUID farmId, long value) {
        return new FarmTotal() {
            public UUID getFarmId() { return farmId; }
            public Long getTotal() { return value; }
        };
    }
}
