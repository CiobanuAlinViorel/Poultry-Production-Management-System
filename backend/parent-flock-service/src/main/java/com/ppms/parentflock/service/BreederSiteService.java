package com.ppms.parentflock.service;

import com.ppms.parentflock.domain.BreederSite;
import com.ppms.parentflock.domain.Flock;
import com.ppms.parentflock.dtos.BreederSiteResponse;
import com.ppms.parentflock.dtos.CreateBreederSiteRequest;
import com.ppms.parentflock.repository.BreederSiteRepository;
import com.ppms.parentflock.repository.DailyProductionSheetRepository;
import com.ppms.parentflock.repository.FlockRepository;
import com.ppms.parentflock.repository.HouseRepository;
import com.ppms.parentflock.repository.SiteTotal;
import com.ppms.shared.domain.ScopeType;
import com.ppms.shared.events.DomainEvent;
import com.ppms.shared.events.OutboxPublisher;
import com.ppms.shared.events.SiteDirectoryPayload;
import com.ppms.shared.events.Topics;
import com.ppms.shared.exception.EntityNotFoundException;
import com.ppms.shared.security.Permissions;
import com.ppms.shared.security.ScopeGuard;
import com.ppms.shared.security.SiteFilter;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional
public class BreederSiteService {

    private final BreederSiteRepository breederSiteRepository;
    private final HouseRepository houseRepository;
    private final FlockRepository flockRepository;
    private final DailyProductionSheetRepository sheetRepository;
    private final OutboxPublisher outboxPublisher;
    private final ScopeGuard scope;

    public BreederSiteService(BreederSiteRepository breederSiteRepository, HouseRepository houseRepository,
                              FlockRepository flockRepository, DailyProductionSheetRepository sheetRepository,
                              OutboxPublisher outboxPublisher, ScopeGuard scope) {
        this.breederSiteRepository = breederSiteRepository;
        this.houseRepository = houseRepository;
        this.flockRepository = flockRepository;
        this.sheetRepository = sheetRepository;
        this.outboxPublisher = outboxPublisher;
        this.scope = scope;
    }

    public BreederSiteResponse create(CreateBreederSiteRequest request) {
        BreederSite site = new BreederSite();
        apply(site, request);
        site.setActive(request.active() == null || request.active());
        BreederSite saved = breederSiteRepository.save(site);
        publishDirectory(saved);
        return toResponse(saved, Stats.load(this));
    }

    @Transactional(readOnly = true)
    public BreederSiteResponse get(UUID id) {
        BreederSite site = breederSiteRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("BreederSite", id));
        return toResponse(site, Stats.load(this));
    }

    /** Breeder sites the caller may see (all for global roles, otherwise those of their BREEDER_SITE-scoped roles). */
    @Transactional(readOnly = true)
    public List<BreederSiteResponse> list() {
        SiteFilter visible = scope.sites(Permissions.PARENT_FLOCK_SITE_READ, ScopeType.BREEDER_SITE);
        Stats stats = Stats.load(this);
        return breederSiteRepository.findAll(Sort.by("name")).stream()
                .filter(s -> visible.allows(s.getId()))
                .map(s -> toResponse(s, stats))
                .toList();
    }

    public BreederSiteResponse update(UUID id, CreateBreederSiteRequest request) {
        BreederSite site = breederSiteRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("BreederSite", id));
        apply(site, request);
        if (request.active() != null) {
            site.setActive(request.active());
        }
        BreederSite saved = breederSiteRepository.save(site);
        publishDirectory(saved);
        return toResponse(saved, Stats.load(this));
    }

    private static void apply(BreederSite site, CreateBreederSiteRequest request) {
        site.setCode(request.code().trim());
        site.setName(request.name().trim());
        site.setAddress(blankToNull(request.address()));
        site.setCounty(blankToNull(request.county()));
        site.setCapacityHouses(request.capacityHouses());
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private void publishDirectory(BreederSite saved) {
        outboxPublisher.publish(Topics.SITE_DIRECTORY, new DomainEvent<>(UUID.randomUUID(), "site.directory.upserted", 1, "SiteDirectory", saved.getId(), saved.getId(), null,
                new SiteDirectoryPayload(saved.getId(), "BREEDER_SITE", saved.getCode(), saved.getName(), saved.getAddress(), saved.getCounty(), saved.isActive(), "parent-flock-service", Instant.now())));
    }

    private BreederSiteResponse toResponse(BreederSite site, Stats stats) {
        HouseRepository.HouseStats houses = stats.houses().get(site.getId());
        FlockRepository.FlockStats flocks = stats.flocks().get(site.getId());
        long placed = flocks != null && flocks.getBirds() != null ? flocks.getBirds() : 0;
        long dead = stats.mortality().getOrDefault(site.getId(), 0L);
        return new BreederSiteResponse(
                site.getId(),
                site.getCode(),
                site.getName(),
                site.getAddress(),
                site.getCounty(),
                site.isActive(),
                site.getCapacityHouses(),
                site.getCreatedAt(),
                site.getUpdatedAt(),
                houses != null && houses.getHouses() != null ? houses.getHouses().intValue() : 0,
                houses != null && houses.getCapacity() != null ? houses.getCapacity() : 0,
                flocks != null && flocks.getFlocks() != null ? flocks.getFlocks().intValue() : 0,
                placed,
                Math.max(0, placed - dead),
                stats.eggs().getOrDefault(site.getId(), 0L)
        );
    }

    private record Stats(Map<UUID, HouseRepository.HouseStats> houses, Map<UUID, FlockRepository.FlockStats> flocks,
                         Map<UUID, Long> mortality, Map<UUID, Long> eggs) {
        static Stats load(BreederSiteService s) {
            return new Stats(
                    s.houseRepository.activeHouseStats().stream()
                            .collect(Collectors.toMap(HouseRepository.HouseStats::getSiteId, Function.identity())),
                    s.flockRepository.flockStats(Flock.FlockStatus.ACTIVE).stream()
                            .collect(Collectors.toMap(FlockRepository.FlockStats::getSiteId, Function.identity())),
                    totals(s.sheetRepository.mortalityBySite(Flock.FlockStatus.ACTIVE)),
                    totals(s.sheetRepository.eggsBySiteSince(LocalDate.now().minusDays(6))));
        }

        private static Map<UUID, Long> totals(List<SiteTotal> rows) {
            return rows.stream().collect(Collectors.toMap(SiteTotal::getSiteId, t -> t.getTotal() != null ? t.getTotal() : 0L));
        }
    }
}
